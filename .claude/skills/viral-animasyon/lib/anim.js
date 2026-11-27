/*
 * anim.js — kodla animasyon motoru (yapay zekâ video modeli yok, kredi yok).
 *
 * Sözleşme: sahne sayfası Anim.run({...}) çağırır. Bu, window.DURATION,
 * window.SCENES ve window.seek(t) tanımlar. seek(t), t saniyesindeki kareyi
 * SAF olarak çizer (önceki karelere bağlı değildir), böylece render.js her
 * kareyi tek tek, deterministik biçimde yakalayabilir.
 *
 * Tarayıcıda doğrudan açılırsa önizleme modunda oynar
 * (tıkla: durdur/oynat, ← →: 0,5 sn sar).
 */
(function () {
  const A = (window.Anim = {});
  const W = (A.W = 1080);
  const H = (A.H = 1920);

  // ---------- Renkler ----------
  const C = (A.C = {
    bg: '#0b0a0c',
    card: '#17151a',
    cardLine: '#2a262e',
    text: '#f4efe9',
    mute: '#77717a',
    accent: '#e07a5f',
    glow: '194,83,47',
    yellow: '#f2c94c',
    purple: '#7c5cff',
    green: '#4cd97b',
    red: '#ff5a5a',
    serifBg: '#4a2a22',
    serifFg: '#f6e7d8',
  });

  A.FONT = 'Inter, "Inter Display", system-ui, sans-serif';
  A.SERIF = '"Liberation Serif", "DejaVu Serif", Georgia, serif';
  A.MONO = '"DejaVu Sans Mono", ui-monospace, monospace';

  // ---------- Matematik ----------
  A.clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  A.lerp = (a, b, p) => a + (b - a) * p;
  /** t, [s, s+d] aralığında 0→1 ilerleme */
  A.p = (t, s, d) => A.clamp((t - s) / d);
  A.ease = {
    lin: (p) => p,
    out: (p) => 1 - Math.pow(1 - p, 3),
    in: (p) => p * p * p,
    inOut: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    back: (p) => {
      const c1 = 1.70158, c3 = c1 + 1;
      return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
    },
    elastic: (p) =>
      p === 0 || p === 1 ? p : Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1,
  };
  /** Tohumlu rastgele sayı (her render'da aynı sonuç) */
  A.rng = function (seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let r = Math.imul(s ^ (s >>> 15), 1 | s);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  };

  // ---------- Çizim yardımcıları ----------
  A.rrect = function (ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  A.card = function (ctx, x, y, w, h, o = {}) {
    ctx.save();
    ctx.globalAlpha *= o.alpha ?? 1;
    if (o.shadow !== false) {
      ctx.shadowColor = 'rgba(0,0,0,.55)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 16;
    }
    A.rrect(ctx, x, y, w, h, o.r ?? 28);
    ctx.fillStyle = o.fill ?? C.card;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = o.lw ?? 2;
    ctx.strokeStyle = o.stroke ?? C.cardLine;
    ctx.stroke();
    ctx.restore();
  };

  A.text = function (ctx, str, x, y, o = {}) {
    ctx.save();
    ctx.globalAlpha *= o.alpha ?? 1;
    ctx.font = `${o.style ?? ''} ${o.weight ?? 700} ${o.size ?? 48}px ${o.font ?? A.FONT}`;
    ctx.fillStyle = o.color ?? C.text;
    ctx.textAlign = o.align ?? 'center';
    ctx.textBaseline = o.baseline ?? 'middle';
    if (o.spacing) ctx.letterSpacing = o.spacing + 'px';
    ctx.fillText(str, x, y);
    ctx.restore();
  };

  /** Ölçekli/döndürülmüş blok çizmek için: A.at(ctx, x, y, s, rot, () => {...}) */
  A.at = function (ctx, x, y, s, rot, fn) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    if (s !== 1) ctx.scale(s, s);
    fn();
    ctx.restore();
  };

  /** Koyu arka plan + üstte sıcak ışık (videodaki "turuncu parıltı") */
  A.bg = function (ctx, t, o = {}) {
    ctx.fillStyle = o.color ?? C.bg;
    ctx.fillRect(0, 0, W, H);
    const warm = o.warm ?? 1;
    const g = ctx.createRadialGradient(W / 2, -120, 40, W / 2, -120, 1150);
    const a = 0.38 * warm * (0.92 + 0.08 * Math.sin(t * 1.4));
    g.addColorStop(0, `rgba(${C.glow},${a})`);
    g.addColorStop(1, `rgba(${C.glow},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const g2 = ctx.createRadialGradient(W / 2, H + 200, 40, W / 2, H + 200, 1000);
    g2.addColorStop(0, 'rgba(70,50,140,.22)');
    g2.addColorStop(1, 'rgba(70,50,140,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);
  };

  /** Sağ üst köşede kanal adı (filigran) */
  A.watermark = function (ctx, handle) {
    if (!handle) return;
    A.text(ctx, handle.toUpperCase(), W - 60, 300, {
      size: 26, weight: 800, align: 'right', color: 'rgba(255,255,255,.85)', spacing: 1,
    });
  };

  /**
   * Çöp adam karakteri.
   * o: { x, y (kalça), s, rot, arms:[sol,sağ], legs:[sol,sağ] (radyan, aşağı=0, dışa=+),
   *      eyes:'open'|'closed'|'wide', mouth:'flat'|'smile'|'worry'|'o', color, alpha }
   */
  A.stick = function (ctx, o) {
    const s = o.s ?? 1;
    ctx.save();
    ctx.globalAlpha *= o.alpha ?? 1;
    ctx.translate(o.x, o.y);
    ctx.rotate(o.rot ?? 0);
    ctx.scale(s, s);
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = o.color ?? C.text;
    const limb = (ox, oy, a, len, side) => {
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.sin(a) * len * side, oy + Math.cos(a) * len);
      ctx.stroke();
    };
    const [aL, aR] = o.arms ?? [0.35, 0.35];
    const [lL, lR] = o.legs ?? [0.25, 0.25];
    limb(0, 0, lL, 115, -1);
    limb(0, 0, lR, 115, 1);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -125);
    ctx.stroke();
    limb(0, -108, aL, 90, -1);
    limb(0, -108, aR, 90, 1);
    // kafa
    ctx.beginPath();
    ctx.arc(0, -175, 48, 0, Math.PI * 2);
    ctx.fillStyle = o.headFill ?? C.bg;
    ctx.fill();
    ctx.stroke();
    // yüz (karakterin yüzü kafa dönse de dik kalsın diye ayrı dönüş yok)
    ctx.lineWidth = 7;
    const eyes = o.eyes ?? 'open';
    ctx.fillStyle = o.color ?? C.text;
    for (const ex of [-16, 16]) {
      if (eyes === 'closed') {
        ctx.beginPath();
        ctx.moveTo(ex - 8, -182);
        ctx.lineTo(ex + 8, -182);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(ex, -184, eyes === 'wide' ? 8 : 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const m = o.mouth ?? 'flat';
    ctx.beginPath();
    if (m === 'smile') ctx.arc(0, -168, 16, 0.2 * Math.PI, 0.8 * Math.PI);
    else if (m === 'worry') ctx.arc(0, -148, 14, 1.2 * Math.PI, 1.8 * Math.PI);
    else if (m === 'o') ctx.arc(0, -155, 7, 0, Math.PI * 2);
    else { ctx.moveTo(-12, -155); ctx.lineTo(12, -155); }
    ctx.stroke();
    ctx.restore();
  };

  // ---------- Kelime kelime altyazı ----------
  /**
   * lines: [{ s, e, text }]. text içinde *vurgu* (çok kelimeli olabilir) serif kutuda gösterilir.
   */
  A.captions = function (lines) {
    return lines.map((l) => {
      const tokens = l.text.match(/\*[^*]+\*[.,!?…:]*|\S+/g) || [];
      const words = tokens.map((w) => ({ w: w.replace(/\*/g, ''), v: w.startsWith('*') }));
      return { ...l, words };
    });
  };

  A.drawCaptions = function (ctx, t, lines, o = {}) {
    const l = lines.find((l) => t >= l.s && t < l.e);
    if (!l) return;
    const size = o.size ?? 66;
    const y0 = o.y ?? 1600;
    const maxW = o.maxW ?? 900;
    const fN = `800 ${size}px ${A.FONT}`;
    const fV = `italic 400 ${size * 1.12}px ${A.SERIF}`;
    const gap = size * 0.3;
    const padV = 22; // vurgu kutusu yatay boşluğu
    // ölç
    const items = l.words.map((wd) => {
      ctx.font = wd.v ? fV : fN;
      return { ...wd, width: ctx.measureText(wd.w).width + (wd.v ? padV * 2 : 0) };
    });
    // satırlara böl
    const rows = [[]];
    let rw = 0;
    for (const it of items) {
      if (rw + it.width > maxW && rows[rows.length - 1].length) { rows.push([]); rw = 0; }
      rows[rows.length - 1].push(it);
      rw += it.width + gap;
    }
    const lh = size * 1.45;
    const n = items.length;
    const span = (l.e - l.s) * 0.72;
    const out = A.p(t, l.e - 0.14, 0.14);
    let idx = 0;
    rows.forEach((row, ri) => {
      const total = row.reduce((a, it) => a + it.width, 0) + gap * (row.length - 1);
      let x = W / 2 - total / 2;
      const y = y0 + (ri - (rows.length - 1) / 2) * lh;
      for (const it of row) {
        const ti = l.s + (idx * span) / n;
        const p = A.p(t, ti, 0.2);
        const e = A.ease.back(p);
        const alpha = (p <= 0 ? 0.22 : A.lerp(0.22, 1, p)) * (1 - out);
        const blur = (1 - p) * 7;
        const cx = x + it.width / 2;
        ctx.save();
        ctx.globalAlpha = alpha;
        if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(1)}px)`;
        ctx.translate(cx, y);
        const sc = p <= 0 ? 0.94 : A.lerp(0.94, 1, e);
        ctx.scale(sc, sc);
        if (it.v && p > 0) {
          const bw = it.width, bh = size * 1.25;
          ctx.fillStyle = C.serifBg;
          ctx.strokeStyle = 'rgba(246,231,216,.55)';
          ctx.lineWidth = 2;
          ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
          ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
          ctx.fillStyle = '#fff';
          for (const [hx, hy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.fillRect((hx * bw) / 2 - 5, (hy * bh) / 2 - 5, 10, 10);
        }
        ctx.font = it.v ? fV : fN;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = it.v && p > 0 ? C.serifFg : C.text;
        ctx.fillText(it.w, 0, it.v ? 4 : 0);
        ctx.restore();
        x += it.width + gap;
        idx++;
      }
    });
  };

  // ---------- Çalıştırıcı ----------
  /**
   * cfg: { duration, scenes:[{ad, s, e}], captions:[...], handle, draw(ctx, t) }
   */
  A.run = function (cfg) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    document.body.style.cssText = 'margin:0;background:#000;display:flex;justify-content:center';
    const render = /[?&]render\b/.test(location.search);
    canvas.style.cssText = render ? 'display:block' : 'height:100vh;width:auto;display:block';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const caps = cfg.captions ? A.captions(cfg.captions) : null;

    window.DURATION = cfg.duration;
    window.SCENES = cfg.scenes || [];
    window.seek = (t) => {
      ctx.save();
      cfg.draw(ctx, t);
      ctx.restore();
      if (caps) A.drawCaptions(ctx, t, caps, cfg.captionStyle);
      A.watermark(ctx, cfg.handle);
    };

    if (render) { window.seek(0); return; }
    // önizleme
    let t0 = performance.now(), paused = false, at = 0;
    canvas.onclick = () => { paused = !paused; t0 = performance.now() - at * 1000; };
    addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') at = Math.min(cfg.duration, at + 0.5);
      if (e.key === 'ArrowLeft') at = Math.max(0, at - 0.5);
      t0 = performance.now() - at * 1000;
      window.seek(at);
    });
    const loop = () => {
      if (!paused) { at = ((performance.now() - t0) / 1000) % cfg.duration; window.seek(at); }
      requestAnimationFrame(loop);
    };
    document.fonts.ready.then(loop);
  };
})();
