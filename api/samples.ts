import type { IncomingMessage, ServerResponse } from 'node:http';
import { SAMPLE_TRACKS } from '../server/mediaService';

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: false, error: 'Yalnızca GET yöntemi desteklenir.' }));
    return;
  }

  const items = Object.values(SAMPLE_TRACKS).map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    durationSec: t.durationSec,
    url: `/api/sample/${t.id}`,
    fileName: t.fileName,
  }));

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ ok: true, items }));
}
