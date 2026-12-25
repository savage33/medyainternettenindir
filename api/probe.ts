import type { IncomingMessage, ServerResponse } from 'node:http';
import { probeMediaUrl } from '../server/mediaService';

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const anyReq = req as IncomingMessage & { body?: unknown };
  if (anyReq.body && typeof anyReq.body === 'object') {
    return anyReq.body as Record<string, unknown>;
  }
  if (typeof anyReq.body === 'string') {
    return JSON.parse(anyReq.body) as Record<string, unknown>;
  }

  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 16_384) {
      throw new Error('İstek gövdesi çok büyük.');
    }
    chunks.push(buf);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Yalnızca POST yöntemi desteklenir.' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const url = typeof body.url === 'string' ? body.url : '';
    if (!url.trim()) {
      sendJson(res, 400, { ok: false, error: 'Lütfen incelenecek bir internet adresi girin.' });
      return;
    }

    const result = await probeMediaUrl(url);
    sendJson(res, 200, result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Adres incelenirken beklenmeyen bir hata oluştu.';
    sendJson(res, 400, { ok: false, error: message });
  }
}
