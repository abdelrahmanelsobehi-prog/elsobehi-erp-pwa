import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { inspectMp4FaststartBytes } from '../public/js/modules/ingestion-engine.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

export function createErpServer() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');

      if (url.pathname === '/api/health' && req.method === 'GET') {
        let ffmpegReady = false;
        try {
          await execFileAsync('ffmpeg', ['-version'], { timeout: 4000 });
          ffmpegReady = true;
        } catch {}
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            ok: true,
            service: 'elsobehi-mini-erp-pwa-v2',
            version: '2.2.2',
            ffmpegAvailable: ffmpegReady,
            defaultTenant: 'proj_bac_2027',
          })
        );
        return;
      }

      // Local non-destructive FFmpeg faststart normalizer (writes to isolated temp derivative, never touches source)
      if (url.pathname === '/api/ffmpeg-faststart' && req.method === 'POST') {
        const chunks = [];
        for await (const ch of req) chunks.push(ch);
        const inputBuf = Buffer.concat(chunks);
        if (inputBuf.length === 0) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'Empty media buffer' }));
          return;
        }

        const before = inspectMp4FaststartBytes(new Uint8Array(inputBuf));
        const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'erp-ffmpeg-'));
        const inPath = path.join(tmpDir, 'source.mp4');
        const outPath = path.join(tmpDir, 'source.norm.mp4');
        try {
          await fs.writeFile(inPath, inputBuf);
          await execFileAsync('ffmpeg', ['-hide_banner', '-y', '-i', inPath, '-c', 'copy', '-movflags', '+faststart', outPath], {
            timeout: 60000,
          });
          const outBuf = await fs.readFile(outPath);
          const after = inspectMp4FaststartBytes(new Uint8Array(outBuf));
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(
            JSON.stringify({
              ok: true,
              originalSize: inputBuf.length,
              normalizedSize: outBuf.length,
              beforeFaststart: before.faststartOk,
              afterFaststart: after.faststartOk,
            })
          );
        } finally {
          await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
        }
        return;
      }

      const relPath = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
      const targetPath = path.resolve(PUBLIC_DIR, relPath);
      if (!targetPath.startsWith(PUBLIC_DIR)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      const stat = await fs.stat(targetPath).catch(() => null);
      if (!stat || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }

      const ext = path.extname(targetPath).toLowerCase();
      const content = await fs.readFile(targetPath);
      res.writeHead(200, {
        'Content-Type': MIME_MAP[ext] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(content);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 8788);
  const srv = createErpServer();
  srv.listen(port, '127.0.0.1', () => {
    console.log(`Elsobehi Mini-ERP PWA v2 listening on http://127.0.0.1:${port}`);
  });
}
