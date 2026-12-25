import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildContentDisposition,
  isPrivateOrBlockedIp,
  sanitizeFilename,
  validateExternalUrlSyntax,
} from './security';
import {
  extractSampleId,
  parseMediaCandidatesFromHtml,
  synthesizeSampleWavBuffer,
  SAMPLE_TRACKS,
} from './mediaService';

test('blocks private, loopback, link-local, and IPv6 local addresses', () => {
  assert.equal(isPrivateOrBlockedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrBlockedIp('10.20.30.40'), true);
  assert.equal(isPrivateOrBlockedIp('172.16.5.1'), true);
  assert.equal(isPrivateOrBlockedIp('172.31.255.254'), true);
  assert.equal(isPrivateOrBlockedIp('192.168.1.10'), true);
  assert.equal(isPrivateOrBlockedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrBlockedIp('::1'), true);
  assert.equal(isPrivateOrBlockedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrBlockedIp('fe80::1'), true);
  assert.equal(isPrivateOrBlockedIp('fc00::1'), true);

  assert.equal(isPrivateOrBlockedIp('93.184.216.34'), false);
  assert.equal(isPrivateOrBlockedIp('1.1.1.1'), false);
  assert.equal(isPrivateOrBlockedIp('172.32.0.1'), false);
});

test('validates external URL syntax and rejects unsafe schemes or local hosts', () => {
  assert.equal(validateExternalUrlSyntax('').ok, false);
  assert.equal(validateExternalUrlSyntax('ftp://example.com/file.mp3').ok, false);
  assert.equal(validateExternalUrlSyntax('javascript:alert(1)').ok, false);
  assert.equal(validateExternalUrlSyntax('http://localhost:3000/api/secret').ok, false);
  assert.equal(validateExternalUrlSyntax('http://127.0.0.1/file.mp4').ok, false);
  assert.equal(validateExternalUrlSyntax('https://user:pass@example.com/a.mp3').ok, false);
  assert.equal(validateExternalUrlSyntax('http://service.internal/media.mp4').ok, false);

  const valid = validateExternalUrlSyntax('https://example.com/media/song.mp3');
  assert.equal(valid.ok, true);
  assert.equal(valid.url?.hostname, 'example.com');
});

test('sanitizes filenames and builds safe Content-Disposition header', () => {
  assert.equal(sanitizeFilename('../../etc/passwd'), 'etc-passwd');
  assert.equal(sanitizeFilename('hello\r\n"world".mp3'), 'hello -world-.mp3');
  const header = buildContentDisposition('akşam şarkısı.mp3');
  assert.match(header, /^attachment; filename=".*"; filename\*=UTF-8''/);
  assert.ok(!header.includes('\r'));
  assert.ok(!header.includes('\n'));
});

test('extracts embedded video and audio candidates from HTML pages', () => {
  const html = `
    <html>
      <head>
        <title>Örnek Medya Sayfası</title>
        <meta property="og:video" content="https://cdn.example.com/video/clip.mp4" />
      </head>
      <body>
        <audio controls src="/audio/track.mp3"></audio>
        <a href="javascript:alert(1)">Kötü</a>
        <a href="https://cdn.example.com/files/podcast.wav">İndir</a>
      </body>
    </html>
  `;
  const result = parseMediaCandidatesFromHtml(html, 'https://example.com/page');
  assert.equal(result.pageTitle, 'Örnek Medya Sayfası');
  assert.equal(result.candidates.length, 3);
  assert.equal(result.candidates[0].url, 'https://cdn.example.com/video/clip.mp4');
  assert.equal(result.candidates[1].url, 'https://example.com/audio/track.mp3');
  assert.equal(result.candidates[2].url, 'https://cdn.example.com/files/podcast.wav');
});

test('synthesizes valid RIFF/WAVE sample buffer with expected byte length', () => {
  assert.equal(extractSampleId('/api/sample/lofi-piano'), 'lofi-piano');
  assert.equal(extractSampleId('/api/sample/unknown-id'), null);

  const track = SAMPLE_TRACKS['acoustics-clip'];
  const buf = synthesizeSampleWavBuffer(track);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(buf.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.equal(buf.length, 44 + Math.floor(44100 * track.durationSec) * 4);
});
