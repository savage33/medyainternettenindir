export type MediaKind = 'audio' | 'video' | 'unknown';

export type OutputFormat = 'mp3' | 'wav' | 'original';

export type AudioBitrate = 128 | 192 | 320;

export type AppView = 'downloader' | 'history' | 'guide';

export interface MediaCandidate {
  url: string;
  title: string;
  mimeType: string;
  kind: 'audio' | 'video';
}

export interface SampleMediaItem {
  id: string;
  title: string;
  description: string;
  durationSec: number;
  url: string;
  fileName: string;
}

export interface ProbeResult {
  ok: true;
  sourceUrl: string;
  resolvedUrl: string;
  title: string;
  fileName: string;
  extension: string;
  contentType: string;
  kind: MediaKind;
  sizeBytes: number | null;
  acceptRanges: boolean;
  isSample: boolean;
  durationSec?: number;
  candidates?: MediaCandidate[];
  resolverNote?: string;
}

export interface FormatOption {
  id: OutputFormat;
  label: string;
  extensionLabel: string;
  summary: string;
  category: 'audio' | 'original';
  supportsBitrate?: boolean;
}

export type TransferPhase =
  | 'idle'
  | 'downloading'
  | 'converting'
  | 'completed'
  | 'cancelled'
  | 'error';

export interface TransferProgress {
  phase: TransferPhase;
  downloadPercent: number;
  convertPercent: number;
  overallPercent: number;
  loadedBytes: number;
  totalBytes: number | null;
  speedBps: number;
  etaSeconds: number | null;
  statusText: string;
}

export interface DownloadHistoryItem {
  id: string;
  title: string;
  sourceUrl: string;
  sourceFormat: string;
  outputFormat: string;
  outputFileName: string;
  mediaKind: 'audio' | 'video';
  sizeBytes: number;
  bitrateKbps?: AudioBitrate;
  createdAt: string;
  status: 'completed' | 'failed';
  converted: boolean;
}

export interface CompletedDownload {
  blobUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sourceFormat: string;
  outputFormat: string;
  mediaKind: 'audio' | 'video';
  historyId: string;
  elapsedSec: number;
}
