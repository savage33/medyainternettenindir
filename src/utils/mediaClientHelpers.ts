export function inferExtensionClient(urlStr: string, mimeType: string): string {
  const cleanPath = urlStr.split('?')[0].split('#')[0];
  const lastSeg = cleanPath.split('/').pop() || '';
  const match = lastSeg.match(/\.([a-zA-Z0-9]{2,5})$/);
  if (match) return match[1].toLowerCase();

  const mime = mimeType.split(';')[0].trim().toLowerCase();
  if (mime === 'audio/mpeg') return 'mp3';
  if (mime === 'audio/wav' || mime === 'audio/x-wav') return 'wav';
  if (mime === 'audio/ogg') return 'ogg';
  if (mime === 'audio/mp4' || mime === 'audio/x-m4a') return 'm4a';
  if (mime === 'audio/flac') return 'flac';
  if (mime === 'video/webm') return 'webm';
  if (mime === 'video/quicktime') return 'mov';
  if (mime.startsWith('video/')) return 'mp4';
  return 'mp3';
}
