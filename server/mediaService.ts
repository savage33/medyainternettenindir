import { buildContentDisposition, sanitizeFilename, validateExternalUrlWithDns } from './security';

export const MAX_DOWNLOAD_BYTES = 150 * 1024 * 1024; // 150 MB safety cap
const MAX_REDIRECTS = 5;
const MAX_HTML_INSPECT_BYTES = 2 * 1024 * 1024; // 2 MB

const USER_AGENT =
  'Mozilla/5.0 (compatible; MedyaAl/1.0; +https://vercel.app)';

export interface SampleTrack {
  id: string;
  title: string;
  description: string;
  durationSec: number;
  bpm: number;
  chordRoots: number[];
  waveform: 'warm' | 'pulse' | 'pluck';
  contentType: string;
  fileName: string;
}

export const SAMPLE_TRACKS: Record<string, SampleTrack> = {
  'lofi-piano': {
    id: 'lofi-piano',
    title: 'Akşam Piyano Eskizi',
    description: 'Sıcak akor yürüyüşü · 44.1 kHz stereo WAV',
    durationSec: 8,
    bpm: 84,
    chordRoots: [220, 174.61, 196, 164.81],
    waveform: 'warm',
    contentType: 'audio/wav',
    fileName: 'aksam-piyano-eskizi.wav',
  },
  'synth-beat': {
    id: 'synth-beat',
    title: 'Gece Ritmi Demo',
    description: 'Bas ve arpej döngüsü · 44.1 kHz stereo WAV',
    durationSec: 10,
    bpm: 112,
    chordRoots: [146.83, 174.61, 196, 130.81],
    waveform: 'pulse',
    contentType: 'audio/wav',
    fileName: 'gece-ritmi-demo.wav',
  },
  'acoustics-clip': {
    id: 'acoustics-clip',
    title: 'Akustik Tını Örneği',
    description: 'Kısa enstrümantal kayıt · 44.1 kHz stereo WAV',
    durationSec: 6,
    bpm: 96,
    chordRoots: [261.63, 220, 196, 174.61],
    waveform: 'pluck',
    contentType: 'audio/wav',
    fileName: 'akustik-tini-ornegi.wav',
  },
};

export interface ExtractedMediaCandidate {
  url: string;
  title: string;
  mimeType: string;
  kind: 'audio' | 'video';
}

export interface ProbeResponsePayload {
  ok: true;
  sourceUrl: string;
  resolvedUrl: string;
  title: string;
  fileName: string;
  extension: string;
  contentType: string;
  kind: 'audio' | 'video' | 'unknown';
  sizeBytes: number | null;
  acceptRanges: boolean;
  isSample: boolean;
  durationSec?: number;
  candidates?: ExtractedMediaCandidate[];
  resolverNote?: string;
}

const KNOWN_PROTECTED_HOSTS = [
  'youtube.com',
  'youtu.be',
  'music.youtube.com',
  'spotify.com',
  'open.spotify.com',
  'netflix.com',
  'disneyplus.com',
  'twitch.tv',
  'tiktok.com',
  'instagram.com',
  'soundcloud.com',
  'twitter.com',
  'x.com',
];

export function isKnownPlatformHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return KNOWN_PROTECTED_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

const EXTENSION_MIME_MAP: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/opus',
  flac: 'audio/flac',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  m4v: 'video/mp4',
  mkv: 'video/x-matroska',
  ogv: 'video/ogg',
};

export function inferExtensionFromUrlOrType(urlStr: string, contentType: string): string {
  const normalizedMime = contentType.split(';')[0].trim().toLowerCase();
  const pathPart = urlStr.split('?')[0].split('#')[0];
  const lastSeg = pathPart.split('/').pop() || '';
  const match = lastSeg.match(/\.([a-zA-Z0-9]{2,5})$/);
  if (match) {
    const ext = match[1].toLowerCase();
    if (ext in EXTENSION_MIME_MAP) return ext;
  }

  for (const [ext, mime] of Object.entries(EXTENSION_MIME_MAP)) {
    if (mime === normalizedMime) return ext;
  }

  if (normalizedMime === 'audio/x-wav') return 'wav';
  if (normalizedMime === 'audio/x-m4a') return 'm4a';
  if (normalizedMime.startsWith('audio/')) return 'mp3';
  if (normalizedMime.startsWith('video/')) return 'mp4';
  return 'bin';
}

export function detectKind(mimeType: string, extension: string): 'audio' | 'video' | 'unknown' {
  const mime = mimeType.split(';')[0].trim().toLowerCase();
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  if (['mp3', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'flac'].includes(extension)) return 'audio';
  if (['mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv'].includes(extension)) return 'video';
  return 'unknown';
}

export function extractFilenameFromHeadersAndUrl(
  contentDisposition: string | null,
  urlStr: string,
  fallbackExt: string
): string {
  if (contentDisposition) {
    const utfMatch = contentDisposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
    if (utfMatch?.[1]) {
      try {
        return sanitizeFilename(decodeURIComponent(utfMatch[1]));
      } catch {
        // Ignore malformed encoding and fall through
      }
    }
    const basicMatch = contentDisposition.match(/filename\s*=\s*"?([^";]+)"?/i);
    if (basicMatch?.[1]) {
      return sanitizeFilename(basicMatch[1]);
    }
  }

  try {
    const parsed = new URL(urlStr, 'http://local.placeholder');
    const last = decodeURIComponent(parsed.pathname.split('/').pop() || '');
    if (last && last.length > 1) {
      const cleaned = sanitizeFilename(last);
      if (/\.[a-zA-Z0-9]{2,5}$/.test(cleaned)) return cleaned;
      return fallbackExt && fallbackExt !== 'bin' ? `${cleaned}.${fallbackExt}` : cleaned;
    }
  } catch {
    // Fall back below
  }

  return fallbackExt && fallbackExt !== 'bin' ? `medya-dosyasi.${fallbackExt}` : 'medya-dosyasi';
}

export function parseMediaCandidatesFromHtml(html: string, baseUrl: string): {
  pageTitle: string;
  candidates: ExtractedMediaCandidate[];
} {
  const titleMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const pageTitle = titleMatch?.[1]?.replace(/\s+/g, ' ').trim() || 'Web Sayfası Medyası';

  const seen = new Set<string>();
  const candidates: ExtractedMediaCandidate[] = [];

  const pushCandidate = (rawSrc: string, explicitType?: string, label?: string) => {
    const cleaned = rawSrc.trim().replace(/&amp;/g, '&');
    if (!cleaned || cleaned.startsWith('data:') || cleaned.startsWith('blob:') || cleaned.startsWith('javascript:')) {
      return;
    }
    let abs: string;
    try {
      const resolved = new URL(cleaned, baseUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return;
      abs = resolved.toString();
    } catch {
      return;
    }
    if (seen.has(abs)) return;
    const ext = inferExtensionFromUrlOrType(abs, explicitType || '');
    const kind = detectKind(explicitType || '', ext);
    if (kind === 'unknown' && !/\.(mp4|webm|mov|mp3|wav|ogg|m4a|flac)(\?|#|$)/i.test(abs)) {
      return;
    }
    seen.add(abs);
    const fileName = extractFilenameFromHeadersAndUrl(null, abs, ext);
    candidates.push({
      url: abs,
      title: label || fileName.replace(/\.[a-zA-Z0-9]{2,5}$/, ''),
      mimeType: explicitType || EXTENSION_MIME_MAP[ext] || (kind === 'audio' ? 'audio/mpeg' : 'video/mp4'),
      kind: kind === 'unknown' ? 'video' : kind,
    });
  };

  // og:video / og:audio / twitter:player:stream
  const metaRegex = /<meta[^>]+(?:property|name)=["'](og:video(?::url|:secure_url)?|og:audio(?::url|:secure_url)?|twitter:player:stream)["'][^>]+content=["']([^"']+)["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = metaRegex.exec(html)) !== null) {
    pushCandidate(m[2], m[1].includes('audio') ? 'audio/mpeg' : 'video/mp4', pageTitle);
  }

  // <video src> / <audio src> / <source src>
  const mediaTagRegex = /<(video|audio|source)\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;
  while ((m = mediaTagRegex.exec(html)) !== null) {
    const tag = m[0];
    const tagName = m[1].toLowerCase();
    const typeMatch = tag.match(/\btype=["']([^"']+)["']/i);
    const fallbackType = typeMatch?.[1] || (tagName === 'audio' ? 'audio/mpeg' : undefined);
    pushCandidate(m[2], fallbackType);
  }

  // Direct media links in <a href="...mp3|mp4|...">
  const anchorRegex = /<a\b[^>]*\bhref=["']([^"']+\.(?:mp3|wav|m4a|ogg|flac|mp4|webm|mov)(?:\?[^"']*)?)["'][^>]*>/gi;
  while ((m = anchorRegex.exec(html)) !== null) {
    pushCandidate(m[1]);
  }

  // JSON-LD contentUrl
  const jsonLdRegex = /"contentUrl"\s*:\s*"(https?:\/\/[^"]+)"/gi;
  while ((m = jsonLdRegex.exec(html)) !== null) {
    pushCandidate(m[1].replace(/\\\//g, '/'));
  }

  return { pageTitle, candidates: candidates.slice(0, 12) };
}

export async function safeFetchFollowingRedirects(
  initialUrl: string,
  options: { method?: 'GET' | 'HEAD'; headers?: Record<string, string>; timeoutMs?: number } = {}
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const check = await validateExternalUrlWithDns(currentUrl);
    if (!check.ok || !check.url) {
      throw new Error(check.error || 'Güvenlik doğrulaması başarısız oldu.');
    }

    const response = await fetch(check.url.toString(), {
      method: options.method || 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: '*/*',
        ...(options.headers || {}),
      },
      signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return { response, finalUrl: check.url.toString() };
      }
      currentUrl = new URL(location, check.url).toString();
      continue;
    }

    return { response, finalUrl: check.url.toString() };
  }

  throw new Error('Çok fazla yönlendirme algılandı. İstek durduruldu.');
}

export async function tryCobaltResolve(targetUrl: string): Promise<string | null> {
  const base = process.env.COBALT_API_URL?.trim();
  if (!base) return null;

  const validatedBase = await validateExternalUrlWithDns(base);
  if (!validatedBase.ok || !validatedBase.url) return null;

  try {
    const res = await fetch(validatedBase.url.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ url: targetUrl }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { url?: string; status?: string };
    if (data && typeof data.url === 'string' && data.url.startsWith('http')) {
      return data.url;
    }
    return null;
  } catch {
    return null;
  }
}

export function extractSampleId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  const match = trimmed.match(/^\/api\/sample\/([a-z0-9-]+)$/);
  if (match && match[1] in SAMPLE_TRACKS) return match[1];

  try {
    const parsed = new URL(trimmed);
    const pathMatch = parsed.pathname.match(/^\/api\/sample\/([a-z0-9-]+)$/);
    if (pathMatch && pathMatch[1] in SAMPLE_TRACKS) {
      return pathMatch[1];
    }
  } catch {
    // Ignore non-URL
  }
  return null;
}

export function synthesizeSampleWavBuffer(track: SampleTrack): Buffer {
  const sampleRate = 44100;
  const numChannels = 2;
  const bitsPerSample = 16;
  const totalSamples = Math.floor(sampleRate * track.durationSec);
  const dataSize = totalSamples * numChannels * (bitsPerSample / 8);
  const buf = Buffer.alloc(44 + dataSize);

  // RIFF header
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buf.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  const chordDuration = track.durationSec / track.chordRoots.length;
  const beatDur = 60 / track.bpm;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.min(track.chordRoots.length - 1, Math.floor(t / chordDuration));
    const chordT = t - chordIdx * chordDuration;
    const root = track.chordRoots[chordIdx];

    // Minor/major triad ratios depending on track
    const thirdRatio = chordIdx % 2 === 0 ? 1.1892 : 1.2599;
    const fifthRatio = 1.4983;

    let left = 0;
    let right = 0;

    if (track.waveform === 'warm') {
      const env = Math.min(1, chordT * 10) * Math.exp(-chordT * 0.65);
      const v1 = Math.sin(2 * Math.PI * root * t) * 0.34;
      const v2 = Math.sin(2 * Math.PI * root * thirdRatio * t) * 0.24;
      const v3 = Math.sin(2 * Math.PI * root * fifthRatio * t) * 0.20;
      const v4 = Math.sin(2 * Math.PI * root * 2 * t) * 0.10;
      const shimmer = 1 + 0.08 * Math.sin(2 * Math.PI * 3.5 * t);
      left = (v1 + v2 * 1.05 + v3 * 0.85 + v4) * env * shimmer;
      right = (v1 + v2 * 0.85 + v3 * 1.05 + v4 * 0.9) * env * shimmer;
    } else if (track.waveform === 'pulse') {
      const beatPos = (t % beatDur) / beatDur;
      const kickEnv = Math.exp(-beatPos * 14);
      const kickFreq = 52 + 80 * Math.exp(-beatPos * 28);
      const kick = Math.sin(2 * Math.PI * kickFreq * (t % beatDur)) * kickEnv * 0.42;

      const stepIdx = Math.floor(t / (beatDur / 2)) % 4;
      const arpNotes = [root, root * thirdRatio, root * fifthRatio, root * 2];
      const arpFreq = arpNotes[stepIdx] * 2;
      const stepT = t % (beatDur / 2);
      const arpEnv = Math.min(1, stepT * 80) * Math.exp(-stepT * 8);
      const arp = (Math.sin(2 * Math.PI * arpFreq * t) + 0.3 * Math.sin(4 * Math.PI * arpFreq * t)) * arpEnv * 0.22;

      const bass = Math.sin(2 * Math.PI * (root / 2) * t) * 0.22;
      left = kick + bass + arp * 1.1;
      right = kick + bass + arp * 0.85;
    } else {
      const stepDur = beatDur / 2;
      const stepIdx = Math.floor(t / stepDur) % 4;
      const arpNotes = [root, root * fifthRatio, root * 2, root * thirdRatio * 2];
      const freq = arpNotes[stepIdx];
      const localT = t % stepDur;
      const env = Math.min(1, localT * 100) * Math.exp(-localT * 5.2);
      const tone =
        Math.sin(2 * Math.PI * freq * t) * 0.36 +
        Math.sin(4 * Math.PI * freq * t) * 0.14 +
        Math.sin(6 * Math.PI * freq * t) * 0.05;
      const pad = Math.sin(2 * Math.PI * (root / 2) * t) * 0.14;
      left = tone * env * (stepIdx % 2 === 0 ? 1 : 0.72) + pad;
      right = tone * env * (stepIdx % 2 === 0 ? 0.72 : 1) + pad;
    }

    // Master fade-in & fade-out to avoid clicks
    const fadeIn = Math.min(1, t * 20);
    const fadeOut = Math.min(1, (track.durationSec - t) * 8);
    const gain = 0.78 * fadeIn * Math.max(0, fadeOut);

    const lSample = Math.max(-1, Math.min(1, left * gain));
    const rSample = Math.max(-1, Math.min(1, right * gain));
    const offset = 44 + i * 4;
    buf.writeInt16LE(Math.round(lSample * 32767), offset);
    buf.writeInt16LE(Math.round(rSample * 32767), offset + 2);
  }

  return buf;
}

export async function probeMediaUrl(rawUrl: string): Promise<ProbeResponsePayload> {
  const sampleId = extractSampleId(rawUrl);
  if (sampleId) {
    const track = SAMPLE_TRACKS[sampleId];
    const wavSize = 44 + Math.floor(44100 * track.durationSec) * 4;
    return {
      ok: true,
      sourceUrl: rawUrl.trim(),
      resolvedUrl: `/api/sample/${track.id}`,
      title: track.title,
      fileName: track.fileName,
      extension: 'wav',
      contentType: track.contentType,
      kind: 'audio',
      sizeBytes: wavSize,
      acceptRanges: true,
      isSample: true,
      durationSec: track.durationSec,
    };
  }

  const check = await validateExternalUrlWithDns(rawUrl);
  if (!check.ok || !check.url) {
    throw new Error(check.error || 'Geçersiz adres.');
  }

  // Optional Cobalt extractor if user configured COBALT_API_URL on Vercel
  let targetUrl = check.url.toString();
  let resolverNote: string | undefined;

  if (isKnownPlatformHost(check.url.hostname)) {
    const cobaltResolved = await tryCobaltResolve(targetUrl);
    if (cobaltResolved) {
      targetUrl = cobaltResolved;
      resolverNote = 'Bağlantı yapılandırılmış harici medya çözücü üzerinden alındı.';
    } else {
      throw new Error(
        'Bu platform doğrudan bağlantılara izin vermiyor. Doğrudan bir medya dosyası (.mp4, .mp3, .wav, .webm vb.) adresi, içinde gömülü medya bulunan bir web sayfası adresi yapıştırın veya Vercel ortam değişkenlerine kendi COBALT_API_URL servisinizi ekleyin.'
      );
    }
  }

  // Try HEAD first, fall back to ranged GET if HEAD fails or returns 405
  let response: Response;
  let finalUrl = targetUrl;

  try {
    const headAttempt = await safeFetchFollowingRedirects(targetUrl, {
      method: 'HEAD',
      timeoutMs: 12_000,
    });
    if (headAttempt.response.ok) {
      response = headAttempt.response;
      finalUrl = headAttempt.finalUrl;
    } else {
      const getAttempt = await safeFetchFollowingRedirects(targetUrl, {
        method: 'GET',
        headers: { Range: 'bytes=0-1' },
        timeoutMs: 15_000,
      });
      response = getAttempt.response;
      finalUrl = getAttempt.finalUrl;
    }
  } catch (err) {
    const getAttempt = await safeFetchFollowingRedirects(targetUrl, {
      method: 'GET',
      headers: { Range: 'bytes=0-1' },
      timeoutMs: 15_000,
    });
    if (!getAttempt.response.ok && getAttempt.response.status !== 206) {
      throw err instanceof Error ? err : new Error('Uzak sunucudan yanıt alınamadı.');
    }
    response = getAttempt.response;
    finalUrl = getAttempt.finalUrl;
  }

  if (!response.ok && response.status !== 206) {
    throw new Error(`Uzak sunucu ${response.status} durum kodu döndürdü. Adresin herkese açık olduğundan emin olun.`);
  }

  const contentType = response.headers.get('content-type') || 'application/octet-stream';
  const normalizedMime = contentType.split(';')[0].trim().toLowerCase();

  // If HTML page, inspect body to extract embedded <video>/<audio>/og:video links
  if (normalizedMime === 'text/html' || normalizedMime === 'application/xhtml+xml') {
    const fullPage = await safeFetchFollowingRedirects(finalUrl, {
      method: 'GET',
      timeoutMs: 15_000,
    });
    const reader = fullPage.response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let readBytes = 0;
    if (reader) {
      while (readBytes < MAX_HTML_INSPECT_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          readBytes += value.byteLength;
        }
      }
      await reader.cancel().catch(() => {});
    }
    const html = Buffer.concat(chunks).toString('utf8');
    const { pageTitle, candidates } = parseMediaCandidatesFromHtml(html, fullPage.finalUrl);

    if (!candidates.length) {
      throw new Error(
        'Bu web sayfasında doğrudan indirilebilir bir video veya ses dosyası bulunamadı. Doğrudan medya bağlantısı (.mp4, .webm, .mp3, .wav, .m4a vb.) girmeyi deneyin.'
      );
    }

    const first = candidates[0];
    const ext = inferExtensionFromUrlOrType(first.url, first.mimeType);
    return {
      ok: true,
      sourceUrl: rawUrl.trim(),
      resolvedUrl: first.url,
      title: pageTitle,
      fileName: extractFilenameFromHeadersAndUrl(null, first.url, ext),
      extension: ext,
      contentType: first.mimeType,
      kind: first.kind,
      sizeBytes: null,
      acceptRanges: false,
      isSample: false,
      candidates,
      resolverNote: `Sayfa içinde ${candidates.length} medya bağlantısı bulundu.`,
    };
  }

  let sizeBytes: number | null = null;
  const contentRange = response.headers.get('content-range');
  if (contentRange) {
    const match = contentRange.match(/\/(\d+)$/);
    if (match) sizeBytes = Number(match[1]);
  }
  if (sizeBytes === null) {
    const len = response.headers.get('content-length');
    if (len && /^\d+$/.test(len)) {
      const parsedLen = Number(len);
      // Avoid reporting 2 bytes if server returned 206 partial without Content-Range
      if (response.status !== 206 || parsedLen > 2) {
        sizeBytes = parsedLen;
      }
    }
  }

  const ext = inferExtensionFromUrlOrType(finalUrl, contentType);
  const fileName = extractFilenameFromHeadersAndUrl(
    response.headers.get('content-disposition'),
    finalUrl,
    ext
  );
  const title = fileName.replace(/\.[a-zA-Z0-9]{2,5}$/, '');
  const kind = detectKind(contentType, ext);

  if (kind === 'unknown' && ext === 'bin') {
    throw new Error('Bu adres desteklenen bir video veya ses dosyasına işaret etmiyor.');
  }

  // Cancel any open body stream from ranged GET probe
  await response.body?.cancel().catch(() => {});

  return {
    ok: true,
    sourceUrl: rawUrl.trim(),
    resolvedUrl: finalUrl,
    title,
    fileName,
    extension: ext,
    contentType: normalizedMime === 'application/octet-stream' ? EXTENSION_MIME_MAP[ext] || contentType : contentType,
    kind,
    sizeBytes,
    acceptRanges: (response.headers.get('accept-ranges') || '').toLowerCase() === 'bytes',
    isSample: false,
    resolverNote,
  };
}

export function getSampleResponseHeaders(track: SampleTrack, bufferLength: number): Record<string, string> {
  return {
    'Content-Type': track.contentType,
    'Content-Length': String(bufferLength),
    'Content-Disposition': buildContentDisposition(track.fileName),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=3600',
  };
}
