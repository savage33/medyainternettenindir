import type { FormatOption, MediaKind, OutputFormat } from '../types/media';

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return 'Bilinmiyor';
  }
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let val = bytes / 1024;
  let unitIdx = 0;
  while (val >= 1024 && unitIdx < units.length - 1) {
    val /= 1024;
    unitIdx++;
  }
  const decimals = val >= 100 ? 0 : val >= 10 ? 1 : 2;
  return `${val.toFixed(decimals)} ${units[unitIdx]}`;
}

export function formatSpeed(bps: number): string {
  if (!Number.isFinite(bps) || bps <= 0) return '—';
  return `${formatBytes(bps)}/sn`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return '—';
  }
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

export function formatEta(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return '—';
  }
  if (seconds < 1) return '1 sn altı';
  if (seconds < 60) return `${Math.ceil(seconds)} sn`;
  const m = Math.floor(seconds / 60);
  const s = Math.ceil(seconds % 60);
  return `${m} dk ${s} sn`;
}

export function formatTurkishDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getAvailableFormats(kind: MediaKind, sourceExt: string): FormatOption[] {
  const normalizedExt = (sourceExt || '').toLowerCase();
  const upperSource = (sourceExt || 'DOSYA').toUpperCase();
  const options: FormatOption[] = [
    {
      id: 'mp3',
      label:
        kind === 'video'
          ? 'MP3 olarak çıkar'
          : normalizedExt === 'mp3'
            ? 'MP3 bit hızını değiştir'
            : 'MP3 ses dosyası',
      extensionLabel: 'MP3',
      summary:
        kind === 'video'
          ? 'Videodan ses izini ayırıp evrensel MP3 formatına dönüştürür.'
          : normalizedExt === 'mp3'
            ? 'Dosyayı seçtiğiniz bit hızında yeniden kodlayıp indirir.'
            : 'Seçtiğiniz bit hızında sıkıştırılmış, her cihazda çalan MP3 üretir.',
      category: 'audio',
      supportsBitrate: true,
    },
  ];

  if (normalizedExt !== 'wav') {
    options.push({
      id: 'wav',
      label: kind === 'video' ? 'WAV olarak çıkar' : 'WAV kayıpsız ses',
      extensionLabel: 'WAV',
      summary: 'Düzenleme ve yüksek kaliteli arşiv için sıkıştırmasız 16-bit PCM.',
      category: 'audio',
    });
  }

  options.push({
    id: 'original',
    label: `Orijinal (${upperSource})`,
    extensionLabel: upperSource,
    summary: 'Dönüştürme yapmadan doğrudan kaynak dosyayı olduğu gibi indirir.',
    category: 'original',
  });

  return options;
}

export function deriveOutputFilename(
  originalFileName: string,
  sourceExt: string,
  outputFormat: OutputFormat
): string {
  const trimmed = originalFileName.trim() || 'medya-dosyasi';
  const baseName = trimmed
    .replace(/\.[a-zA-Z0-9]{2,5}$/, '')
    .replace(/[<>:"/\\|?*\r\n]+/g, '-')
    .trim() || 'medya-dosyasi';

  if (outputFormat === 'mp3') return `${baseName}.mp3`;
  if (outputFormat === 'wav') return `${baseName}.wav`;

  const ext = (sourceExt || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (/\.[a-zA-Z0-9]{2,5}$/.test(trimmed)) return trimmed;
  return ext && ext !== 'bin' ? `${baseName}.${ext}` : baseName;
}

export function encodePcmChannelsToWavArrayBuffer(
  channels: Float32Array[],
  sampleRate: number
): ArrayBuffer {
  const numChannels = Math.max(1, Math.min(2, channels.length));
  const length = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return buffer;
}

export function float32ToInt16(input: Float32Array): Int16Array {
  const output = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    output[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return output;
}

export function computeOverallPercent(
  phase: 'downloading' | 'converting' | 'completed',
  downloadPercent: number,
  convertPercent: number,
  needsConversion: boolean
): number {
  if (phase === 'completed') return 100;
  if (!needsConversion) {
    return Math.min(100, Math.max(0, Math.round(downloadPercent)));
  }
  const weighted = downloadPercent * 0.6 + convertPercent * 0.4;
  return Math.min(99, Math.max(0, Math.round(weighted)));
}
