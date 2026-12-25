import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  getSampleResponseHeaders,
  SAMPLE_TRACKS,
  synthesizeSampleWavBuffer,
} from '../../server/mediaService';

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const match = reqUrl.pathname.match(/\/api\/sample\/([a-z0-9-]+)$/);
  const id = match?.[1] || '';

  if (!id || !(id in SAMPLE_TRACKS)) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: false, error: 'Örnek medya bulunamadı.' }));
    return;
  }

  const track = SAMPLE_TRACKS[id];
  const wavBuffer = synthesizeSampleWavBuffer(track);
  const headers = getSampleResponseHeaders(track, wavBuffer.length);
  res.statusCode = 200;
  for (const [k, v] of Object.entries(headers)) {
    res.setHeader(k, v);
  }
  res.end(wavBuffer);
}
