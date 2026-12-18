// Service séparé de finalisation des vidéos AfriSOS.
// Reçoit du serveur principal l'ordre « optimise cette vidéo », la télécharge depuis R2, la ré-encode en
// H.264 de bonne qualité, et ne remplace l'original que si le résultat est nettement plus léger.
// Il n'accepte AUCUNE adresse web : seulement une clé de fichier R2, dans des dossiers vidéo précis.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { S3Client, GetObjectCommand, PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';

const PORT = Number(process.env.PORT || 10000);
const SECRET = process.env.WORKER_SECRET || '';
const BUCKET = process.env.R2_BUCKET || '';
const ACCOUNT = process.env.R2_ACCOUNT_ID || '';
const MAX_INPUT_BYTES = 120 * 1024 * 1024;
const MAX_QUEUE = 20;
const FFMPEG_TIMEOUT_MS = 6 * 60 * 1000;
const MIN_SAVING = 0.15; // on ne remplace que si le fichier est au moins 15 % plus léger
const KEY_RE = /^(reports|publications|announcements)\/videos\/[A-Za-z0-9._-]+\.mp4$/;

const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${ACCOUNT}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID || '', secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '' },
});

const queue = [];
let running = false;
const seen = new Map(); // clé -> date : jamais deux fois la même vidéo

function log(...a) { console.log('[media-worker]', ...a); }

function verify(body, ts, sig) {
  if (!SECRET || !ts || !sig) return false;
  if (Math.abs(Date.now() - Number(ts)) > 5 * 60 * 1000) return false;
  const expected = crypto.createHmac('sha256', SECRET).update(`${ts}.${body}`).digest('hex');
  const a = Buffer.from(expected); const b = Buffer.from(String(sig));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function run(cmd, args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; let err = '';
    const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new Error('délai dépassé')); }, timeoutMs);
    p.stdout.on('data', d => { out += d; });
    p.stderr.on('data', d => { err = (err + d).slice(-2000); });
    p.on('error', e => { clearTimeout(timer); reject(e); });
    p.on('close', code => { clearTimeout(timer); code === 0 ? resolve(out) : reject(new Error(`${cmd} code ${code}: ${err.slice(-400)}`)); });
  });
}

async function optimize(key) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vid-'));
  const inFile = path.join(dir, 'in.mp4');
  const outFile = path.join(dir, 'out.mp4');
  try {
    const head = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    const size = Number(head.ContentLength || 0);
    if (!size || size > MAX_INPUT_BYTES) { log('ignoré (taille)', key, size); return; }
    const obj = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    await pipeline(obj.Body, fs.createWriteStream(inFile));

    const probe = JSON.parse(await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', inFile], 30000));
    const dur = Number(probe?.format?.duration || 0);
    if (!dur || dur > 65) { log('ignoré (durée)', key, dur); return; }

    // Bonne qualité conservée : H.264 High, CRF 23, 1080p maximum, plafond de débit de sécurité.
    await run('ffmpeg', [
      '-y', '-i', inFile,
      '-vf', "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
      '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'fast', '-crf', '23',
      '-maxrate', '6M', '-bufsize', '12M', '-threads', '2', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '96k',
      '-map_metadata', '-1', '-map_chapters', '-1', '-movflags', '+faststart',
      outFile,
    ], FFMPEG_TIMEOUT_MS);

    const outSize = fs.statSync(outFile).size;
    if (outSize < 4096 || outSize > size * (1 - MIN_SAVING)) { log('original conservé', key, size, '→', outSize); return; }
    const outDur = Number(JSON.parse(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', outFile], 30000))?.format?.duration || 0);
    if (!outDur || Math.abs(outDur - dur) > 1.5) { log('durée différente, original conservé', key, dur, outDur); return; }

    // L'original n'a pas été remplacé entre-temps ?
    const again = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    if (again.ETag !== head.ETag) { log('fichier modifié entre-temps, abandon', key); return; }

    await s3.send(new PutObjectCommand({
      Bucket: BUCKET, Key: key, Body: fs.createReadStream(outFile), ContentLength: outSize,
      ContentType: 'video/mp4', CacheControl: 'public, max-age=31536000, immutable',
    }));
    log('optimisée', key, `${(size / 1048576).toFixed(1)} Mo → ${(outSize / 1048576).toFixed(1)} Mo`);
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* sans gravité */ }
  }
}

async function pump() {
  if (running) return;
  running = true;
  while (queue.length) {
    const key = queue.shift();
    try { await optimize(key); } catch (e) { log('échec (original conservé)', key, e?.message || e); }
  }
  running = false;
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/healthz') { res.writeHead(200); res.end('ok'); return; }
  if (req.method !== 'POST' || req.url !== '/jobs') { res.writeHead(404); res.end(); return; }
  let body = '';
  req.on('data', d => { body += d; if (body.length > 4096) req.destroy(); });
  req.on('end', () => {
    if (!verify(body, req.headers['x-ts'], req.headers['x-signature'])) { res.writeHead(401); res.end(); return; }
    let key = '';
    try { key = String(JSON.parse(body).key || ''); } catch { /* invalide */ }
    if (!BUCKET || !KEY_RE.test(key) || key.includes('..')) { res.writeHead(400); res.end(); return; }
    if (seen.has(key)) { res.writeHead(200); res.end('deja'); return; }
    if (queue.length >= MAX_QUEUE) { res.writeHead(429); res.end(); return; }
    seen.set(key, Date.now());
    if (seen.size > 5000) { for (const k of seen.keys()) { seen.delete(k); if (seen.size <= 2500) break; } }
    queue.push(key);
    res.writeHead(202); res.end('ok');
    pump();
  });
});
server.listen(PORT, () => log('prêt sur le port', PORT));
