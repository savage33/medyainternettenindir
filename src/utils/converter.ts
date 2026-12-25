import { Mp3Encoder } from '@breezystack/lamejs';
import type {
  AudioBitrate,
  OutputFormat,
  ProbeResult,
  TransferProgress,
} from '../types/media';
import {
  computeOverallPercent,
  deriveOutputFilename,
  encodePcmChannelsToWavArrayBuffer,
  float32ToInt16,
} from './formatters';

export interface ConvertAndDownloadOptions {
  media: ProbeResult;
  outputFormat: OutputFormat;
  bitrateKbps: AudioBitrate;
  signal: AbortSignal;
  onProgress: (progress: TransferProgress) => void;
}

export interface ConvertAndDownloadOutput {
  blob: Blob;
  fileName: string;
  mimeType: string;
  mediaKind: 'audio' | 'video';
  converted: boolean;
  elapsedSec: number;
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext || win.webkitAudioContext || null;
}

function buildDownloadEndpoint(media: ProbeResult): string {
  if (media.isSample) {
    return media.resolvedUrl;
  }
  return `/api/download?url=${encodeURIComponent(media.resolvedUrl)}`;
}

async function decodeToAudioBuffer(bytes: ArrayBuffer): Promise<AudioBuffer> {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) {
    throw new Error('Tarayıcınız ses dönüştürme arayüzünü (Web Audio API) desteklemiyor.');
  }
  const ctx = new AudioCtx();
  try {
    // Pass a copy because decodeAudioData detaches the input buffer
    const copy = bytes.slice(0);
    return await ctx.decodeAudioData(copy);
  } catch {
    throw new Error(
      'Bu dosyanın ses izi tarayıcı içinde çözümlenemedi. Lütfen "Orijinal" formatta indirerek deneyin.'
    );
  } finally {
    await ctx.close().catch(() => {});
  }
}

async function encodeAudioBufferToMp3(
  audioBuffer: AudioBuffer,
  bitrateKbps: AudioBitrate,
  signal: AbortSignal,
  onPercent: (pct: number) => void
): Promise<Blob> {
  const channels = Math.min(2, audioBuffer.numberOfChannels);
  const sampleRate = audioBuffer.sampleRate;
  const encoder = new Mp3Encoder(channels, sampleRate, bitrateKbps);

  const leftFloat = audioBuffer.getChannelData(0);
  const rightFloat = channels > 1 ? audioBuffer.getChannelData(1) : undefined;
  const leftInt16 = float32ToInt16(leftFloat);
  const rightInt16 = rightFloat ? float32ToInt16(rightFloat) : undefined;

  const blockSize = 1152;
  const totalSamples = leftInt16.length;
  const chunks: Uint8Array[] = [];
  const yieldEveryBlocks = 24;

  let blockCounter = 0;
  for (let i = 0; i < totalSamples; i += blockSize) {
    if (signal.aborted) {
      throw new DOMException('İşlem iptal edildi', 'AbortError');
    }

    const leftChunk = leftInt16.subarray(i, i + blockSize);
    const encoded =
      channels > 1 && rightInt16
        ? encoder.encodeBuffer(leftChunk, rightInt16.subarray(i, i + blockSize))
        : encoder.encodeBuffer(leftChunk);

    if (encoded.length > 0) {
      chunks.push(new Uint8Array(encoded));
    }

    blockCounter++;
    if (blockCounter % yieldEveryBlocks === 0 || i + blockSize >= totalSamples) {
      const pct = Math.min(99, Math.round(((i + blockSize) / totalSamples) * 100));
      onPercent(pct);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  const flushed = encoder.flush();
  if (flushed.length > 0) {
    chunks.push(new Uint8Array(flushed));
  }
  onPercent(100);

  return new Blob(chunks as BlobPart[], { type: 'audio/mpeg' });
}

export async function downloadAndConvertMedia({
  media,
  outputFormat,
  bitrateKbps,
  signal,
  onProgress,
}: ConvertAndDownloadOptions): Promise<ConvertAndDownloadOutput> {
  const startedAt = performance.now();
  const needsConversion =
    outputFormat !== 'original' &&
    !(outputFormat === 'wav' && media.extension === 'wav');

  onProgress({
    phase: 'downloading',
    downloadPercent: 0,
    convertPercent: 0,
    overallPercent: 0,
    loadedBytes: 0,
    totalBytes: media.sizeBytes,
    speedBps: 0,
    etaSeconds: null,
    statusText: 'Bağlantı kuruluyor…',
  });

  const response = await fetch(buildDownloadEndpoint(media), { signal });
  if (!response.ok) {
    let errorMsg = `İndirme başlatılamadı (HTTP ${response.status}).`;
    try {
      const errData = (await response.json()) as { error?: string };
      if (errData?.error) errorMsg = errData.error;
    } catch {
      // Keep default Turkish message
    }
    throw new Error(errorMsg);
  }

  const headerLength = response.headers.get('content-length');
  const totalBytes =
    headerLength && /^\d+$/.test(headerLength) ? Number(headerLength) : media.sizeBytes;

  const reader = response.body?.getReader();
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;
  let lastSpeedCheck = performance.now();
  let lastLoadedBytes = 0;
  let smoothedSpeed = 0;

  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loadedBytes += value.byteLength;

        const now = performance.now();
        const dtSec = (now - lastSpeedCheck) / 1000;
        if (dtSec >= 0.12) {
          const instantSpeed = (loadedBytes - lastLoadedBytes) / dtSec;
          smoothedSpeed = smoothedSpeed === 0 ? instantSpeed : smoothedSpeed * 0.65 + instantSpeed * 0.35;
          lastSpeedCheck = now;
          lastLoadedBytes = loadedBytes;
        }

        const downloadPercent =
          totalBytes && totalBytes > 0
            ? Math.min(100, (loadedBytes / totalBytes) * 100)
            : Math.min(92, (loadedBytes / (loadedBytes + 262_144)) * 100);

        const etaSeconds =
          totalBytes && smoothedSpeed > 0
            ? Math.max(0, (totalBytes - loadedBytes) / smoothedSpeed)
            : null;

        onProgress({
          phase: 'downloading',
          downloadPercent: Math.round(downloadPercent),
          convertPercent: 0,
          overallPercent: computeOverallPercent('downloading', downloadPercent, 0, needsConversion),
          loadedBytes,
          totalBytes,
          speedBps: smoothedSpeed,
          etaSeconds,
          statusText: 'Medya dosyası indiriliyor…',
        });
      }
    }
  } else {
    const arr = new Uint8Array(await response.arrayBuffer());
    chunks.push(arr);
    loadedBytes = arr.byteLength;
  }

  const merged = new Uint8Array(loadedBytes);
  let writeOffset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, writeOffset);
    writeOffset += chunk.byteLength;
  }

  const outputFileName = deriveOutputFilename(media.fileName, media.extension, outputFormat);

  if (outputFormat === 'original' || (outputFormat === 'wav' && media.extension === 'wav')) {
    const elapsedSec = (performance.now() - startedAt) / 1000;
    onProgress({
      phase: 'completed',
      downloadPercent: 100,
      convertPercent: 100,
      overallPercent: 100,
      loadedBytes,
      totalBytes: loadedBytes,
      speedBps: elapsedSec > 0 ? loadedBytes / elapsedSec : 0,
      etaSeconds: 0,
      statusText: 'İndirme tamamlandı.',
    });
    return {
      blob: new Blob([merged.buffer], { type: media.contentType || 'application/octet-stream' }),
      fileName: outputFileName,
      mimeType: media.contentType || 'application/octet-stream',
      mediaKind: media.kind === 'video' ? 'video' : 'audio',
      converted: false,
      elapsedSec,
    };
  }

  // Real client-side format conversion phase
  onProgress({
    phase: 'converting',
    downloadPercent: 100,
    convertPercent: 6,
    overallPercent: computeOverallPercent('converting', 100, 6, true),
    loadedBytes,
    totalBytes: loadedBytes,
    speedBps: 0,
    etaSeconds: null,
    statusText:
      outputFormat === 'mp3'
        ? `Ses izi çözümleniyor ve MP3 (${bitrateKbps} kbps) formatına dönüştürülüyor…`
        : 'Ses izi çözümleniyor ve WAV formatına dönüştürülüyor…',
  });

  const audioBuffer = await decodeToAudioBuffer(merged.buffer);

  if (outputFormat === 'mp3') {
    const mp3Blob = await encodeAudioBufferToMp3(audioBuffer, bitrateKbps, signal, (pct) => {
      onProgress({
        phase: 'converting',
        downloadPercent: 100,
        convertPercent: pct,
        overallPercent: computeOverallPercent('converting', 100, pct, true),
        loadedBytes,
        totalBytes: loadedBytes,
        speedBps: 0,
        etaSeconds: null,
        statusText: `MP3 kodlanıyor (${bitrateKbps} kbps) · %${pct}`,
      });
    });

    const elapsedSec = (performance.now() - startedAt) / 1000;
    onProgress({
      phase: 'completed',
      downloadPercent: 100,
      convertPercent: 100,
      overallPercent: 100,
      loadedBytes,
      totalBytes: loadedBytes,
      speedBps: 0,
      etaSeconds: 0,
      statusText: 'Dönüştürme ve indirme tamamlandı.',
    });

    return {
      blob: mp3Blob,
      fileName: outputFileName,
      mimeType: 'audio/mpeg',
      mediaKind: 'audio',
      converted: true,
      elapsedSec,
    };
  }

  // WAV conversion
  onProgress({
    phase: 'converting',
    downloadPercent: 100,
    convertPercent: 65,
    overallPercent: computeOverallPercent('converting', 100, 65, true),
    loadedBytes,
    totalBytes: loadedBytes,
    speedBps: 0,
    etaSeconds: null,
    statusText: 'WAV dosyası oluşturuluyor…',
  });

  const channelData: Float32Array[] = [];
  const count = Math.min(2, audioBuffer.numberOfChannels);
  for (let c = 0; c < count; c++) {
    channelData.push(audioBuffer.getChannelData(c));
  }
  const wavArrayBuffer = encodePcmChannelsToWavArrayBuffer(channelData, audioBuffer.sampleRate);
  const wavBlob = new Blob([wavArrayBuffer], { type: 'audio/wav' });
  const elapsedSec = (performance.now() - startedAt) / 1000;

  onProgress({
    phase: 'completed',
    downloadPercent: 100,
    convertPercent: 100,
    overallPercent: 100,
    loadedBytes,
    totalBytes: loadedBytes,
    speedBps: 0,
    etaSeconds: 0,
    statusText: 'Dönüştürme ve indirme tamamlandı.',
  });

  return {
    blob: wavBlob,
    fileName: outputFileName,
    mimeType: 'audio/wav',
    mediaKind: 'audio',
    converted: true,
    elapsedSec,
  };
}

export function triggerBrowserSave(blobUrl: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
}
