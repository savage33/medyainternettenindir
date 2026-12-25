import dotenv from 'dotenv';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import probeHandler from './api/probe';
import downloadHandler from './api/download';
import {
  getSampleResponseHeaders,
  SAMPLE_TRACKS,
  synthesizeSampleWavBuffer,
} from './server/mediaService';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.post('/api/probe', (req, res) => {
    void probeHandler(req, res);
  });

  app.get('/api/download', (req, res) => {
    void downloadHandler(req, res);
  });

  app.get('/api/samples', (_req, res) => {
    const items = Object.values(SAMPLE_TRACKS).map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      durationSec: t.durationSec,
      url: `/api/sample/${t.id}`,
      fileName: t.fileName,
    }));
    res.json({ ok: true, items });
  });

  app.get('/api/sample/:id', (req, res) => {
    const id = req.params.id;
    if (!id || !(id in SAMPLE_TRACKS)) {
      res.status(404).json({ ok: false, error: 'Örnek medya bulunamadı.' });
      return;
    }
    const track = SAMPLE_TRACKS[id];
    const wavBuffer = synthesizeSampleWavBuffer(track);
    const headers = getSampleResponseHeaders(track, wavBuffer.length);
    for (const [key, val] of Object.entries(headers)) {
      res.setHeader(key, val);
    }

    // Stream in 32 KB chunks so real byte progress renders smoothly
    const chunkSize = 32 * 1024;
    let offset = 0;
    const writeNext = () => {
      if (res.writableEnded || res.destroyed) return;
      if (offset >= wavBuffer.length) {
        res.end();
        return;
      }
      const end = Math.min(offset + chunkSize, wavBuffer.length);
      const slice = wavBuffer.subarray(offset, end);
      offset = end;
      res.write(slice, () => {
        setTimeout(writeNext, 12);
      });
    };
    writeNext();
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MedyaAl sunucusu http://localhost:${PORT} adresinde hazır`);
  });
}

startServer().catch((err) => {
  console.error('Sunucu başlatılamadı:', err);
  process.exit(1);
});
