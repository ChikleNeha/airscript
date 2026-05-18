/**
 * AirScript — Feature-Based Letter Classifier
 *
 * Instead of template matching ($1), this extracts geometric features
 * from the stroke and uses rule-based classification.
 *
 * Features extracted:
 *  - Aspect ratio (width/height)
 *  - Start/end quadrant (which corner stroke starts/ends)
 *  - Direction sequence (8 compass directions, quantized)
 *  - Number of direction reversals (x and y independently)
 *  - Whether stroke is open or closed (start near end)
 *  - Dominant direction (overall left→right, top→bottom, etc.)
 */

// ── Utilities ─────────────────────────────────────────────────────────────────

function bbox(pts) {
  let mnX = Infinity, mxX = -Infinity, mnY = Infinity, mxY = -Infinity;
  for (const p of pts) {
    if (p.x < mnX) mnX = p.x; if (p.x > mxX) mxX = p.x;
    if (p.y < mnY) mnY = p.y; if (p.y > mxY) mxY = p.y;
  }
  return { mnX, mxX, mnY, mxY, w: mxX - mnX, h: mxY - mnY };
}

function normalize(pts) {
  const b = bbox(pts);
  const scale = Math.max(b.w, b.h) || 1;
  return pts.map(p => ({ x: (p.x - b.mnX) / scale, y: (p.y - b.mnY) / scale }));
}

// Resample to exactly N evenly-spaced points
function resample(pts, n = 64) {
  if (pts.length < 2) return pts;
  const totalLen = pts.reduce((s, p, i) => {
    if (i === 0) return 0;
    return s + Math.hypot(p.x - pts[i-1].x, p.y - pts[i-1].y);
  }, 0);
  const step = totalLen / (n - 1);
  const result = [pts[0]];
  let d = 0, i = 0;
  while (result.length < n && i < pts.length - 1) {
    const seg = Math.hypot(pts[i+1].x - pts[i].x, pts[i+1].y - pts[i].y);
    if (d + seg >= step) {
      const t = (step - d) / seg;
      result.push({ x: pts[i].x + t*(pts[i+1].x-pts[i].x), y: pts[i].y + t*(pts[i+1].y-pts[i].y) });
      d = 0;
    } else { d += seg; i++; }
  }
  while (result.length < n) result.push(pts[pts.length-1]);
  return result;
}

// Smooth with moving average
function smooth(pts, w = 3) {
  return pts.map((p, i) => {
    const s = Math.max(0, i - w), e = Math.min(pts.length - 1, i + w);
    let sx = 0, sy = 0, c = 0;
    for (let j = s; j <= e; j++) { sx += pts[j].x; sy += pts[j].y; c++; }
    return { x: sx/c, y: sy/c };
  });
}

// Count direction reversals along an axis
function reversals(vals) {
  let count = 0, dir = 0;
  for (let i = 1; i < vals.length; i++) {
    const d = vals[i] - vals[i-1];
    if (Math.abs(d) < 0.01) continue;
    const nd = d > 0 ? 1 : -1;
    if (dir !== 0 && nd !== dir) count++;
    dir = nd;
  }
  return count;
}

// Quadrant: 0=TL,1=TR,2=BL,3=BR  (normalized 0-1 space)
function quadrant(p) {
  return (p.x > 0.5 ? 1 : 0) + (p.y > 0.5 ? 2 : 0);
}

// Direction chain: split into N segments, get dominant direction of each
function dirChain(pts, segments = 8) {
  const chain = [];
  const seg = Math.floor(pts.length / segments);
  for (let i = 0; i < segments; i++) {
    const s = pts[i * seg], e = pts[Math.min((i+1)*seg, pts.length-1)];
    const dx = e.x - s.x, dy = e.y - s.y;
    // 8 directions: 0=R,1=DR,2=D,3=DL,4=L,5=UL,6=U,7=UR
    const angle = Math.atan2(dy, dx);
    const dir = Math.round(angle / (Math.PI/4) + 8) % 8;
    chain.push(dir);
  }
  return chain;
}

// Is the stroke closed? (start and end are close together)
function isClosed(pts, threshold = 0.25) {
  const s = pts[0], e = pts[pts.length-1];
  return Math.hypot(e.x - s.x, e.y - s.y) < threshold;
}

// Vertical thirds: what fraction of time spent in top/mid/bottom
function verticalProfile(pts) {
  let top = 0, mid = 0, bot = 0;
  for (const p of pts) {
    if (p.y < 0.33) top++;
    else if (p.y < 0.67) mid++;
    else bot++;
  }
  const n = pts.length;
  return { top: top/n, mid: mid/n, bot: bot/n };
}

// Horizontal thirds
function horizontalProfile(pts) {
  let left = 0, mid = 0, right = 0;
  for (const p of pts) {
    if (p.x < 0.33) left++;
    else if (p.x < 0.67) mid++;
    else right++;
  }
  const n = pts.length;
  return { left: left/n, mid: mid/n, right: right/n };
}

// How far right does the stroke go relative to its start?
function netHorizontal(pts) { return pts[pts.length-1].x - pts[0].x; }
function netVertical(pts)   { return pts[pts.length-1].y - pts[0].y; }

// ── Feature extractor ─────────────────────────────────────────────────────────

export function extractFeatures(rawPts) {
  if (rawPts.length < 6) return null;

  // Preprocess
  let pts = rawPts.map(p => ({ x: p.x, y: p.y }));
  pts = smooth(pts, 2);
  pts = resample(pts, 64);
  const norm = normalize(pts);

  const b    = bbox(pts);
  const ar   = b.h > 0 ? b.w / b.h : 1;   // aspect ratio width/height
  const rxs  = reversals(norm.map(p => p.x));
  const rys  = reversals(norm.map(p => p.y));
  const closed = isClosed(norm);
  const startQ = quadrant(norm[0]);
  const endQ   = quadrant(norm[norm.length-1]);
  const chain  = dirChain(norm, 8);
  const vp     = verticalProfile(norm);
  const hp     = horizontalProfile(norm);
  const netH   = netHorizontal(norm);
  const netV   = netVertical(norm);

  // Curvature: average angle change per step
  let totalAngleChange = 0;
  for (let i = 1; i < norm.length - 1; i++) {
    const a1 = Math.atan2(norm[i].y - norm[i-1].y, norm[i].x - norm[i-1].x);
    const a2 = Math.atan2(norm[i+1].y - norm[i].y, norm[i+1].x - norm[i].x);
    let da = Math.abs(a2 - a1);
    if (da > Math.PI) da = 2*Math.PI - da;
    totalAngleChange += da;
  }
  const avgCurvature = totalAngleChange / norm.length;

  return { ar, rxs, rys, closed, startQ, endQ, chain, vp, hp, netH, netV, avgCurvature, norm };
}

// ── Classifier ────────────────────────────────────────────────────────────────

export function classifyStroke(rawPts) {
  const f = extractFeatures(rawPts);
  if (!f) return null;

  const { ar, rxs, rys, closed, startQ, endQ, chain, vp, hp, netH, netV, avgCurvature, norm } = f;

  // Helpers
  const tallNarrow = ar < 0.6;
  const wideFlat   = ar > 1.4;
  const square     = ar >= 0.6 && ar <= 1.4;
  const startsTop  = norm[0].y < 0.35;
  const startsBot  = norm[0].y > 0.65;
  const startsLeft = norm[0].x < 0.35;
  const startsRight= norm[0].x > 0.65;
  const endsBot    = norm[norm.length-1].y > 0.65;
  const endsTop    = norm[norm.length-1].y < 0.35;
  const endsRight  = norm[norm.length-1].x > 0.65;
  const endsLeft   = norm[norm.length-1].x < 0.35;
  const goesDown   = netV > 0.3;
  const goesUp     = netV < -0.3;
  const goesRight  = netH > 0.2;
  const goesLeft   = netH < -0.2;

  // ── Closed loops (circle-like) ────────────────────────────────────────────
  if (closed && avgCurvature > 0.08) {
    if (square || tallNarrow) return 'o';
  }

  // ── Simple verticals ──────────────────────────────────────────────────────
  if (tallNarrow && rxs === 0 && rys <= 1 && !closed) {
    if (startsTop && endsBot) return 'l';
    if (startsTop && endsBot) return 'i';
  }

  // ── V / W / M shapes (based on y-reversals) ───────────────────────────────
  if (rys === 1 && rxs === 0 && !closed) {
    if (wideFlat || square) return 'v';
  }
  if (rys === 2 && rxs === 0 && !closed && wideFlat) return 'w';
  if (rys === 1 && rxs === 0 && !closed && goesDown && vp.bot > 0.4) return 'u';

  // ── Z shape ───────────────────────────────────────────────────────────────
  if (rxs >= 1 && rys === 0 && wideFlat && startsLeft && endsRight) return 'z';
  if (startsLeft && startsTop && endsRight && endsBot && rys <= 1) return 'z';

  // ── N shape ───────────────────────────────────────────────────────────────
  if (tallNarrow && rxs === 0 && rys === 1 && !closed && startsLeft && startsTop) return 'n';

  // ── M shape (tall, 2 bumps) ───────────────────────────────────────────────
  if (tallNarrow && rys >= 2 && !closed) return 'm';

  // ── Diagonals ─────────────────────────────────────────────────────────────
  if (rxs === 0 && rys === 0 && !closed) {
    // Single stroke with no reversals
    if (startsTop && endsBot && goesRight) return '/'; // actually backslash for code
    if (startsTop && endsBot && goesLeft)  return '/';
    if (startsLeft && startsTop && endsRight && endsBot) return '/';
    if (Math.abs(netH) < 0.15 && goesDown) return 'i'; // near-vertical
    if (Math.abs(netV) < 0.15 && goesRight) return '-'; // near-horizontal
  }

  // ── C / G arc ────────────────────────────────────────────────────────────
  if (!closed && startsRight && startsTop && endsRight && endsBot && avgCurvature > 0.06) {
    if (rys <= 1 && rxs <= 1) return 'c';
  }
  if (!closed && startsTop && endsBot && rxs === 1 && rys <= 1 && hp.left > 0.3 && avgCurvature > 0.05) {
    return 'c';
  }

  // ── S curve ───────────────────────────────────────────────────────────────
  if (rxs >= 1 && rys === 0 && !closed && avgCurvature > 0.07 && tallNarrow) return 's';
  if (rxs >= 1 && rys === 0 && !closed && startsRight && endsLeft && avgCurvature > 0.06) return 's';

  // ── X shape (two crossing diagonals) ─────────────────────────────────────
  if (rxs >= 1 && rys >= 1 && !closed && square) return 'x';

  // ── K shape ───────────────────────────────────────────────────────────────
  if (tallNarrow && rxs === 1 && rys === 1 && startsLeft && !closed) return 'k';

  // ── Y shape ───────────────────────────────────────────────────────────────
  if (rys === 1 && rxs === 0 && !closed && endsBot && vp.bot > 0.35 && !wideFlat) return 'y';

  // ── T / F / E (horizontal strokes with verticals) ─────────────────────────
  if (rxs >= 1 && rys >= 1) {
    if (square && vp.top > 0.3 && vp.bot > 0.3) return 'e';
    if (tallNarrow && vp.top > 0.2) return 'f';
    if (wideFlat || square) return 't';
  }

  // ── J / hook shapes ───────────────────────────────────────────────────────
  if (tallNarrow && rys === 0 && rxs === 1 && endsLeft && startsTop) return 'j';

  // ── R ────────────────────────────────────────────────────────────────────
  if (tallNarrow && rxs === 1 && rys === 0 && startsTop && startsLeft) return 'r';

  // ── P ────────────────────────────────────────────────────────────────────
  if (tallNarrow && rxs === 1 && rys === 0 && vp.top > 0.4 && !endsBot) return 'p';

  // ── B (tall + two bumps on right) ────────────────────────────────────────
  if (tallNarrow && rxs === 1 && rys === 1 && startsLeft && startsTop) return 'b';

  // ── D ────────────────────────────────────────────────────────────────────
  if (tallNarrow && closed && startsLeft) return 'd';
  if (!closed && tallNarrow && rxs === 1 && rys === 0 && endsTop && startsTop) return 'd';

  // ── A ────────────────────────────────────────────────────────────────────
  if (rys === 1 && rxs <= 1 && !closed && vp.top > 0.25 && startsLeft) return 'a';
  if (rys === 1 && rxs === 1 && !closed && vp.top > 0.2) return 'a';

  // ── H ────────────────────────────────────────────────────────────────────
  if (tallNarrow && rxs === 1 && rys === 0 && vp.mid > 0.3 && startsLeft) return 'h';

  // ── Q ────────────────────────────────────────────────────────────────────
  if (closed && endsBot && rys >= 1) return 'q';

  // ── G ────────────────────────────────────────────────────────────────────
  if (!closed && rxs >= 1 && rys <= 1 && avgCurvature > 0.05 && hp.mid > 0.3) return 'g';

  // ── W ────────────────────────────────────────────────────────────────────
  if (rys >= 2 && wideFlat) return 'w';

  // ── Fallback: use best $1 match ───────────────────────────────────────────
  return null;
}