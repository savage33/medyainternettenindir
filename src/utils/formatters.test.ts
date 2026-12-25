import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOverallPercent,
  deriveOutputFilename,
  encodePcmChannelsToWavArrayBuffer,
  float32ToInt16,
  formatBytes,
  formatDuration,
  formatEta,
  getAvailableFormats,
} from './formatters';
import {
  addHistoryEntry,
  filterHistoryItems,
  removeHistoryEntry,
  summarizeHistory,
} from './historyStore';
import type { DownloadHistoryItem } from '../types/media';

test('formats bytes, duration, and ETA cleanly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1024), '1.00 KB');
  assert.equal(formatBytes(1024 * 1024 * 2.5), '2.50 MB');
  assert.equal(formatBytes(null), 'Bilinmiyor');

  assert.equal(formatDuration(65), '01:05');
  assert.equal(formatDuration(3661), '1:01:01');
  assert.equal(formatEta(0.4), '1 sn altı');
  assert.equal(formatEta(75), '1 dk 15 sn');
});

test('derives output filenames and format options accurately', () => {
  assert.equal(deriveOutputFilename('belgesel.mp4', 'mp4', 'mp3'), 'belgesel.mp3');
  assert.equal(deriveOutputFilename('kayit.webm', 'webm', 'wav'), 'kayit.wav');
  assert.equal(deriveOutputFilename('arsiv.m4a', 'm4a', 'original'), 'arsiv.m4a');

  const videoFormats = getAvailableFormats('video', 'mp4');
  assert.equal(videoFormats.length, 3);
  assert.equal(videoFormats[0].id, 'mp3');
  assert.equal(videoFormats[0].label, 'MP3 olarak çıkar');
  assert.equal(videoFormats[2].extensionLabel, 'MP4');

  const wavFormats = getAvailableFormats('audio', 'wav');
  assert.equal(wavFormats.length, 2);
  assert.equal(wavFormats[0].id, 'mp3');
  assert.equal(wavFormats[1].id, 'original');
});

test('computes weighted overall progress and converts PCM samples safely', () => {
  assert.equal(computeOverallPercent('downloading', 50, 0, true), 30);
  assert.equal(computeOverallPercent('converting', 100, 50, true), 80);
  assert.equal(computeOverallPercent('downloading', 73, 0, false), 73);
  assert.equal(computeOverallPercent('completed', 100, 100, true), 100);

  const int16 = float32ToInt16(new Float32Array([-2, -1, 0, 1, 2]));
  assert.equal(int16[0], -32768);
  assert.equal(int16[2], 0);
  assert.equal(int16[4], 32767);

  const wavBuf = encodePcmChannelsToWavArrayBuffer(
    [new Float32Array(100), new Float32Array(100)],
    44100
  );
  assert.equal(wavBuf.byteLength, 44 + 100 * 4);
});

test('history store adds, filters, summarizes, and removes entries', () => {
  const mp3Item: DownloadHistoryItem = {
    id: '1',
    title: 'Akşam Piyano',
    sourceUrl: '/api/sample/lofi-piano',
    sourceFormat: 'wav',
    outputFormat: 'mp3',
    outputFileName: 'aksam-piyano.mp3',
    mediaKind: 'audio',
    sizeBytes: 250000,
    bitrateKbps: 192,
    createdAt: '2026-12-25T10:00:00.000Z',
    status: 'completed',
    converted: true,
  };
  const videoItem: DownloadHistoryItem = {
    id: '2',
    title: 'Tanıtım Filmi',
    sourceUrl: 'https://example.com/intro.mp4',
    sourceFormat: 'mp4',
    outputFormat: 'mp4',
    outputFileName: 'tanitim-filmi.mp4',
    mediaKind: 'video',
    sizeBytes: 5000000,
    createdAt: '2026-12-25T11:00:00.000Z',
    status: 'completed',
    converted: false,
  };

  let list = addHistoryEntry([], mp3Item);
  list = addHistoryEntry(list, videoItem);
  assert.equal(list[0].id, '2');

  const summary = summarizeHistory(list);
  assert.equal(summary.totalCount, 2);
  assert.equal(summary.totalBytes, 5250000);
  assert.equal(summary.convertedCount, 1);

  assert.equal(filterHistoryItems(list, '', 'mp3').length, 1);
  assert.equal(filterHistoryItems(list, '', 'video').length, 1);
  assert.equal(filterHistoryItems(list, 'piyano', 'all').length, 1);

  list = removeHistoryEntry(list, '1');
  assert.equal(list.length, 1);
  assert.equal(list[0].id, '2');
});
