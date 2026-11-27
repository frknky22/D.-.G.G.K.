#!/usr/bin/env node
/*
 * render.js — HTML sahneyi kare kare yakalayıp MP4'e çevirir ve 3 kuralı denetler.
 *
 * Kullanım:
 *   node render.js <sahne.html> <cikti.mp4> [--fps 30] [--audio ses.mp3] [--kontrol]
 *
 *   --kontrol   video üretmeden yalnızca kural raporunu verir (hızlı)
 *
 * Gereksinim: Playwright (Chromium) ve ffmpeg.
 */
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

function args() {
  const a = process.argv.slice(2);
  const o = { fps: 30, audio: null, kontrol: false, pos: [] };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--fps') o.fps = Number(a[++i]);
    else if (a[i] === '--audio') o.audio = a[++i];
    else if (a[i] === '--kontrol') o.kontrol = true;
    else o.pos.push(a[i]);
  }
  if (!o.pos[0] || (!o.kontrol && !o.pos[1])) {
    console.error('Kullanım: node render.js <sahne.html> <cikti.mp4> [--fps 30] [--audio ses.mp3] [--kontrol]');
    process.exit(2);
  }
  return o;
}

function rules({ hashes, fps, scenes, duration }) {
  const res = [];
  // KURAL 01 — ilk 0,5 saniyede hareket
  const k = Math.min(hashes.length - 1, Math.round(0.5 * fps));
  let firstMove = -1;
  for (let i = 1; i <= k; i++) if (hashes[i] !== hashes[0]) { firstMove = i; break; }
  res.push({
    kural: '01 · İlk 0,5 sn içinde hareket',
    ok: firstMove !== -1,
    detay: firstMove !== -1 ? `ilk hareket ${(firstMove / fps).toFixed(2)} sn'de` : 'ilk 0,5 sn tamamen durağan',
  });
  // KURAL 02 — 4 sn'den uzun durağan sahne yok
  const longScenes = scenes.filter((s) => s.e - s.s > 4.0001);
  let run = 1, maxRun = 1, runEnd = 0;
  for (let i = 1; i < hashes.length; i++) {
    run = hashes[i] === hashes[i - 1] ? run + 1 : 1;
    if (run > maxRun) { maxRun = run; runEnd = i; }
  }
  const frozen = maxRun / fps;
  const ok2 = longScenes.length === 0 && frozen <= 4;
  let d2 = `en uzun sahne ${Math.max(0, ...scenes.map((s) => s.e - s.s)).toFixed(1)} sn, en uzun donuk an ${frozen.toFixed(1)} sn`;
  if (longScenes.length) d2 += ` — UZUN: ${longScenes.map((s) => `${s.ad} (${(s.e - s.s).toFixed(1)} sn)`).join(', ')}`;
  if (frozen > 4) d2 += ` — ${((runEnd - maxRun + 1) / fps).toFixed(1)} sn civarı donuk`;
  res.push({ kural: "02 · 4 sn'den uzun durağan sahne yok", ok: ok2, detay: d2 });
  // KURAL 03 — kalıp kur & boz: sahnelerde işaretlenmiş mi?
  const kirilma = scenes.filter((s) => s.kalip);
  res.push({
    kural: '03 · Kalıbı iki kez kur, üçüncüde boz',
    ok: kirilma.length > 0,
    detay: kirilma.length ? `kırılma sahnesi: ${kirilma.map((s) => s.ad).join(', ')}` : 'hiçbir sahnede kalip:true işareti yok',
  });
  // Sahneler tüm süreyi kapsıyor mu?
  const sorted = [...scenes].sort((a, b) => a.s - b.s);
  let gap = null;
  let cur = 0;
  for (const s of sorted) { if (s.s - cur > 0.05) gap = `${cur.toFixed(1)}–${s.s.toFixed(1)} sn`; cur = Math.max(cur, s.e); }
  if (duration - cur > 0.05) gap = `${cur.toFixed(1)}–${duration.toFixed(1)} sn`;
  if (gap) res.push({ kural: 'Sahne listesi süreyi kapsıyor', ok: false, detay: `boşluk: ${gap}` });
  return res;
}

(async () => {
  const o = args();
  const html = path.resolve(o.pos[0]);
  const out = o.pos[1] ? path.resolve(o.pos[1]) : null;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + html + '?render=1');
  await page.evaluate(() => document.fonts.ready);
  if (errors.length) { console.error('Sahne hatası:', errors.join('\n')); process.exit(1); }
  const { duration, scenes } = await page.evaluate(() => ({ duration: window.DURATION, scenes: window.SCENES || [] }));
  if (!duration || (await page.evaluate(() => typeof window.seek)) !== 'function') {
    console.error('Sahne Anim.run({...}) çağırmalı (window.DURATION ve window.seek yok).');
    process.exit(1);
  }
  const total = Math.round(duration * o.fps);
  const step = o.kontrol ? Math.max(1, Math.round(o.fps / 10)) : 1; // kontrol modunda 10 kare/sn
  const fpsEff = o.fps / step;

  let ff = null;
  if (!o.kontrol) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const ffArgs = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(o.fps), '-i', '-'];
    if (o.audio) ffArgs.push('-i', path.resolve(o.audio), '-c:a', 'aac', '-b:a', '192k', '-shortest');
    ffArgs.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out);
    ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
  }

  const hashes = [];
  const t0 = Date.now();
  for (let i = 0; i < total; i += step) {
    const t = i / o.fps;
    await page.evaluate((t) => window.seek(t), t);
    const buf = await page.screenshot({ type: 'jpeg', quality: 93 });
    hashes.push(crypto.createHash('md5').update(buf).digest('hex'));
    if (ff && !ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % (o.fps * 5) < step) process.stdout.write(`\r  kare ${i}/${total}`);
  }
  process.stdout.write(`\r  kare ${total}/${total} (${((Date.now() - t0) / 1000).toFixed(1)} sn)\n`);
  await browser.close();
  if (ff) {
    ff.stdin.end();
    const code = await new Promise((r) => ff.on('close', r));
    if (code !== 0) { console.error('ffmpeg hata kodu', code); process.exit(1); }
    console.log(`✔ Video: ${out}  (${duration} sn, ${o.fps} fps, ${total} kare)`);
  }

  console.log('\nKURAL RAPORU');
  const rep = rules({ hashes, fps: fpsEff, scenes, duration });
  for (const r of rep) console.log(`  ${r.ok ? '✔' : '✘'} ${r.kural} — ${r.detay}`);
  if (rep.some((r) => !r.ok)) process.exitCode = 3;
})();
