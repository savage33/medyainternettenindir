import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  extractFilenameFromHeadersAndUrl,
  extractSampleId,
  getSampleResponseHeaders,
  inferExtensionFromUrlOrType,
  MAX_DOWNLOAD_BYTES,
  safeFetchFollowingRedirects,
  SAMPLE_TRACKS,
  synthesizeSampleWavBuffer,
} from '../server/mediaService';
import { buildContentDisposition, validateExternalUrlWithDns } from '../server/security';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: false, error: 'Yalnızca GET yöntemi desteklenir.' }));
    return;
  }

  try {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const rawTarget = reqUrl.searchParams.get('url') || '';

    if (!rawTarget.trim()) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: false, error: 'İndirilecek adres parametresi eksik.' }));
      return;
    }

    const sampleId = extractSampleId(rawTarget);
    if (sampleId) {
      const track = SAMPLE_TRACKS[sampleId];
      const wavBuffer = synthesizeSampleWavBuffer(track);
      const headers = getSampleResponseHeaders(track, wavBuffer.length);
      res.statusCode = 200;
      for (const [key, val] of Object.entries(headers)) {
        res.setHeader(key, val);
      }
      res.end(wavBuffer);
      return;
    }

    const check = await validateExternalUrlWithDns(rawTarget);
    if (!check.ok || !check.url) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: false, error: check.error || 'Geçersiz indirme adresi.' }));
      return;
    }

    const { response, finalUrl } = await safeFetchFollowingRedirects(check.url.toString(), {
      method: 'GET',
      timeoutMs: 45_000,
    });

    if (!response.ok) {
      res.statusCode = response.status >= 400 && response.status < 600 ? response.status : 502;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          ok: false,
          error: `Kaynak sunucu dosyayı döndürmedi (HTTP ${response.status}).`,
        })
      );
      return;
    }

    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader && /^\d+$/.test(contentLengthHeader)) {
      const announced = Number(contentLengthHeader);
      if (announced > MAX_DOWNLOAD_BYTES) {
        await response.body?.cancel().catch(() => {});
        res.statusCode = 413;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            ok: false,
            error: 'Dosya boyutu güvenlik sınırını (150 MB) aşıyor.',
          })
        );
        return;
      }
    }

    const contentType = response.headers.get('content-type') || 'application/octet-stream';
    const ext = inferExtensionFromUrlOrType(finalUrl, contentType);
    const filename = extractFilenameFromHeadersAndUrl(
      response.headers.get('content-disposition'),
      finalUrl,
      ext
    );

    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', buildContentDisposition(filename));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    if (contentLengthHeader && /^\d+$/.test(contentLengthHeader)) {
      res.setHeader('Content-Length', contentLengthHeader);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      res.end();
      return;
    }

    let transferred = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        transferred += value.byteLength;
        if (transferred > MAX_DOWNLOAD_BYTES) {
          await reader.cancel().catch(() => {});
          res.destroy(new Error('Boyut sınırı aşıldı.'));
          return;
        }
        const ok = res.write(Buffer.from(value));
        if (!ok) {
          await new Promise<void>((resolve) => res.once('drain', resolve));
        }
      }
    }
    res.end();
  } catch (err) {
    if (!res.headersSent) {
      const message = err instanceof Error ? err.message : 'Dosya indirilirken hata oluştu.';
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: false, error: message }));
    } else {
      res.end();
    }
  }
}
