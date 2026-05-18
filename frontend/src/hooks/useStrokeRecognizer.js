/**
 * AirScript — useStrokeRecognizer
 *
 * Renders stroke to a HIGH QUALITY image with:
 *  - Large canvas (400x400) for better LLaVA accuracy
 *  - Direction arrow at stroke end so LLaVA knows orientation
 *  - Start dot marker so LLaVA knows where drawing began
 *  - Numbered waypoints for long strokes
 *  - Sends detailed stroke DESCRIPTION as text alongside image
 */

import { useRef, useCallback, useEffect } from 'react';

const API_URL     = '/api/recognize-stroke';
const CANVAS_SIZE = 400;
const PADDING     = 40;

// ── Smooth points ────────────────────────────────────────────────────────────
function smooth(pts, w = 3) {
  return pts.map((_, i) => {
    const s = Math.max(0, i - w), e = Math.min(pts.length - 1, i + w);
    let sx = 0, sy = 0, c = 0;
    for (let j = s; j <= e; j++) { sx += pts[j].x; sy += pts[j].y; c++; }
    return { x: sx / c, y: sy / c };
  });
}

// ── Compute stroke description for text prompt ────────────────────────────────
function describeStroke(pts) {
  if (pts.length < 2) return 'very short stroke';

  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const mnX = Math.min(...xs), mxX = Math.max(...xs);
  const mnY = Math.min(...ys), mxY = Math.max(...ys);
  const w = mxX - mnX, h = mxY - mnY;
  const ar = h > 0.001 ? w / h : 99;

  // Start/end in normalized space
  const s = pts[0], e = pts[pts.length - 1];
  const closed = Math.hypot(e.x - s.x, e.y - s.y) < 0.15;

  // Direction changes
  let xRevs = 0, yRevs = 0, xDir = 0, yDir = 0;
  const DEAD = 0.02;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i-1].x, dy = pts[i].y - pts[i-1].y;
    if (Math.abs(dx) > DEAD) { const nd = dx > 0 ? 1 : -1; if (xDir && nd !== xDir) xRevs++; xDir = nd; }
    if (Math.abs(dy) > DEAD) { const nd = dy > 0 ? 1 : -1; if (yDir && nd !== yDir) yRevs++; yDir = nd; }
  }

  // Overall direction
  const netX = e.x - s.x, netY = e.y - s.y;
  const startDesc = `(${s.x < 0.4 ? 'left' : s.x > 0.6 ? 'right' : 'center'}-${s.y < 0.4 ? 'top' : s.y > 0.6 ? 'bottom' : 'middle'})`;
  const endDesc   = `(${e.x < 0.4 ? 'left' : e.x > 0.6 ? 'right' : 'center'}-${e.y < 0.4 ? 'top' : e.y > 0.6 ? 'bottom' : 'middle'})`;

  const shapeDesc = ar > 1.5 ? 'wide/flat' : ar < 0.6 ? 'tall/narrow' : 'roughly square';
  const closedDesc = closed ? 'The stroke ends near where it started (closed/loop).' : 'The stroke is open (start and end are far apart).';

  return [
    `Shape: ${shapeDesc} (width/height ratio ≈ ${ar.toFixed(1)}).`,
    `Starts at: ${startDesc}, ends at: ${endDesc}.`,
    `Direction changes: ${xRevs} horizontal reversal(s), ${yRevs} vertical reversal(s).`,
    closedDesc,
    `Net movement: ${netX > 0.1 ? 'rightward' : netX < -0.1 ? 'leftward' : 'roughly vertical'}, ${netY > 0.1 ? 'downward' : netY < -0.1 ? 'upward' : 'roughly horizontal'}.`,
  ].join(' ');
}

// ── Render stroke to image ───────────────────────────────────────────────────
function strokeToImage(rawPts) {
  const pts = smooth(rawPts.map(p => ({ x: p.x, y: p.y })), 3);
  if (pts.length < 2) return null;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CANVAS_SIZE;
  const ctx = canvas.getContext('2d');

  // Dark background
  ctx.fillStyle = '#111111';
  ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  // Bounding box → scale to fill with padding
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const mnX = Math.min(...xs), mxX = Math.max(...xs);
  const mnY = Math.min(...ys), mxY = Math.max(...ys);
  const sw = mxX - mnX || 0.01, sh = mxY - mnY || 0.01;
  const drawW = CANVAS_SIZE - PADDING * 2, drawH = CANVAS_SIZE - PADDING * 2;
  const scale = Math.min(drawW / sw, drawH / sh);
  const offX = PADDING + (drawW - sw * scale) / 2;
  const offY = PADDING + (drawH - sh * scale) / 2;
  const tc = p => ({ x: offX + (p.x - mnX) * scale, y: offY + (p.y - mnY) * scale });

  // ── Draw the stroke with gradient color (blue→white) so direction is visible
  for (let i = 1; i < pts.length; i++) {
    const t = i / (pts.length - 1);
    const r = Math.round(80 + t * 175);
    const g = Math.round(80 + t * 175);
    const b = Math.round(255 - t * 55);
    ctx.strokeStyle = `rgb(${r},${g},${b})`;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = `rgb(${r},${g},${b})`;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    const a = tc(pts[i - 1]), b2 = tc(pts[i]);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  // ── Green circle at START
  const start = tc(pts[0]);
  ctx.beginPath();
  ctx.arc(start.x, start.y, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#00ff88';
  ctx.fill();
  ctx.fillStyle = '#000';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('S', start.x, start.y);

  // ── Red arrow at END
  const end = tc(pts[pts.length - 1]);
  const prev = tc(pts[Math.max(0, pts.length - 4)]);
  const angle = Math.atan2(end.y - prev.y, end.x - prev.x);
  ctx.save();
  ctx.translate(end.x, end.y);
  ctx.rotate(angle);
  ctx.fillStyle = '#ff4444';
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-8, 8);
  ctx.lineTo(-8, -8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // ── Label: "START →" at top
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('Green=start  Red=end  Blue→White=direction', 8, 6);

  return canvas.toDataURL('image/png').split(',')[1];
}

// ── Hook ──────────────────────────────────────────────────────────────────────
export function useStrokeRecognizer() {
  const customTemplatesRef = useRef({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem('airscript-custom-chars');
      if (saved) customTemplatesRef.current = JSON.parse(saved);
    } catch (e) {}
  }, []);

  const recognize = useCallback(async (strokePoints, contextHint = '') => {
    if (!strokePoints || strokePoints.length < 6) return null;

    const xs = strokePoints.map(p => p.x), ys = strokePoints.map(p => p.y);
    if (Math.max(...xs) - Math.min(...xs) < 0.03 &&
        Math.max(...ys) - Math.min(...ys) < 0.03) return null;

    const imageB64   = strokeToImage(strokePoints);
    const strokeDesc = describeStroke(strokePoints);
    if (!imageB64) return null;

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_base64: imageB64,
          stroke_description: strokeDesc,
          context: contextHint,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.char && data.char.length === 1) {
        const score = data.confidence === 'high' ? 0.9 : data.confidence === 'medium' ? 0.7 : 0.5;
        return { char: data.char, score };
      }
    } catch (e) {
      console.warn('[AirScript] Recognition error:', e.message);
    }
    return null;
  }, []);

  const addCustomTemplate = useCallback((char, pts) => {
    const existing = customTemplatesRef.current[char] || [];
    customTemplatesRef.current[char] = [...existing, pts];
    try { localStorage.setItem('airscript-custom-chars', JSON.stringify(customTemplatesRef.current)); } catch (e) {}
  }, []);

  const resetCustomTemplate = useCallback((char) => {
    delete customTemplatesRef.current[char];
    try { localStorage.setItem('airscript-custom-chars', JSON.stringify(customTemplatesRef.current)); } catch (e) {}
  }, []);

  return { recognize, addCustomTemplate, resetCustomTemplate };
}