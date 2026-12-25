import type { DownloadHistoryItem } from '../types/media';

export const HISTORY_STORAGE_KEY = 'medyaal_download_history_v1';
const MAX_HISTORY_ITEMS = 100;

export type HistoryFilter = 'all' | 'mp3' | 'wav' | 'video';

export function loadHistory(): DownloadHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is DownloadHistoryItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as DownloadHistoryItem).id === 'string' &&
        typeof (item as DownloadHistoryItem).outputFileName === 'string'
    );
  } catch {
    return [];
  }
}

export function saveHistory(items: DownloadHistoryItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS))
    );
  } catch {
    // Ignore quota errors gracefully
  }
}

export function addHistoryEntry(
  current: DownloadHistoryItem[],
  entry: DownloadHistoryItem
): DownloadHistoryItem[] {
  return [entry, ...current].slice(0, MAX_HISTORY_ITEMS);
}

export function removeHistoryEntry(
  current: DownloadHistoryItem[],
  id: string
): DownloadHistoryItem[] {
  return current.filter((item) => item.id !== id);
}

export function filterHistoryItems(
  items: DownloadHistoryItem[],
  query: string,
  filter: HistoryFilter
): DownloadHistoryItem[] {
  const normalizedQuery = query.trim().toLocaleLowerCase('tr-TR');

  return items.filter((item) => {
    if (filter === 'mp3' && item.outputFormat.toLowerCase() !== 'mp3') return false;
    if (filter === 'wav' && item.outputFormat.toLowerCase() !== 'wav') return false;
    if (filter === 'video' && item.mediaKind !== 'video') return false;

    if (!normalizedQuery) return true;
    const haystack = [
      item.title,
      item.outputFileName,
      item.sourceUrl,
      item.sourceFormat,
      item.outputFormat,
    ]
      .join(' ')
      .toLocaleLowerCase('tr-TR');
    return haystack.includes(normalizedQuery);
  });
}

export function summarizeHistory(items: DownloadHistoryItem[]): {
  totalCount: number;
  totalBytes: number;
  convertedCount: number;
} {
  let totalBytes = 0;
  let convertedCount = 0;
  for (const item of items) {
    if (item.status === 'completed') {
      totalBytes += Math.max(0, item.sizeBytes || 0);
      if (item.converted) convertedCount++;
    }
  }
  return {
    totalCount: items.length,
    totalBytes,
    convertedCount,
  };
}
