/**
 * AirScript — Stroke Templates for $1 Unistroke Recognizer
 *
 * Key improvements over v1:
 *  - Multiple templates per letter (captures style variation)
 *  - Paths match natural single-stroke handwriting (how people actually air-write)
 *  - Letters designed for large air-writing (exaggerated, clear shapes)
 *  - Simpler strokes preferred (fewer direction changes = more reliable)
 *
 * All coords in 0–250 space (SquareSize = 250).
 * Each letter has 2–3 natural variants.
 */

// ─── Embedded $1 Unistroke Recognizer ────────────────────────────────────────

const NumPoints  = 64;
const SquareSize = 250.0;
const Origin     = { x: 0, y: 0 };
const Diagonal      = Math.sqrt(SquareSize * SquareSize + SquareSize * SquareSize);
const HalfDiagonal  = 0.5 * Diagonal;
const AngleRange    = Math.PI * 0.25;
const AnglePrecision = Math.PI / 90;
const Phi = 0.5 * (-1.0 + Math.sqrt(5.0));

function Resample(points, n) {
  let I = PathLength(points) / (n - 1), D = 0.0;
  let newpoints = [{ x: points[0].x, y: points[0].y }];
  for (let i = 1; i < points.length; i++) {
    let d = Distance(points[i - 1], points[i]);
    if (D + d >= I) {
      let qx = points[i-1].x + ((I-D)/d)*(points[i].x-points[i-1].x);
      let qy = points[i-1].y + ((I-D)/d)*(points[i].y-points[i-1].y);
      let q = { x: qx, y: qy };
      newpoints.push(q);
      points.splice(i, 0, q);
      D = 0.0;
    } else D += d;
  }
  if (newpoints.length === n - 1)
    newpoints.push({ x: points[points.length-1].x, y: points[points.length-1].y });
  return newpoints;
}
function IndicativeAngle(pts) {
  let c = Centroid(pts);
  return Math.atan2(c.y - pts[0].y, c.x - pts[0].x);
}
function RotateBy(pts, r) {
  let c = Centroid(pts), cos = Math.cos(r), sin = Math.sin(r);
  return pts.map(p => ({
    x: (p.x-c.x)*cos - (p.y-c.y)*sin + c.x,
    y: (p.x-c.x)*sin + (p.y-c.y)*cos + c.y,
  }));
}
function ScaleTo(pts, size) {
  let B = BoundingBox(pts), s = Math.max(B.width, B.height);
  return pts.map(p => ({ x: p.x*(size/s), y: p.y*(size/s) }));
}
function TranslateTo(pts, pt) {
  let c = Centroid(pts);
  return pts.map(p => ({ x: p.x+pt.x-c.x, y: p.y+pt.y-c.y }));
}
function Vectorize(pts) {
  let sum = 0, v = [];
  for (let p of pts) { v.push(p.x); v.push(p.y); sum += p.x*p.x + p.y*p.y; }
  let m = Math.sqrt(sum);
  return v.map(x => x/m);
}
function OptimalCosineDistance(v1, v2) {
  let a = 0, b = 0;
  for (let i = 0; i < v1.length; i += 2) {
    a += v1[i]*v2[i] + v1[i+1]*v2[i+1];
    b += v1[i]*v2[i+1] - v1[i+1]*v2[i];
  }
  let angle = Math.atan(b/a);
  return Math.acos(a*Math.cos(angle) + b*Math.sin(angle));
}
function DistanceAtBestAngle(pts, T, a, b, th) {
  let x1 = Phi*a+(1-Phi)*b, f1 = DistanceAtAngle(pts,T,x1);
  let x2 = (1-Phi)*a+Phi*b, f2 = DistanceAtAngle(pts,T,x2);
  while (Math.abs(b-a) > th) {
    if (f1<f2){b=x2;x2=x1;f2=f1;x1=Phi*a+(1-Phi)*b;f1=DistanceAtAngle(pts,T,x1);}
    else{a=x1;x1=x2;f1=f2;x2=(1-Phi)*a+Phi*b;f2=DistanceAtAngle(pts,T,x2);}
  }
  return Math.min(f1,f2);
}
function DistanceAtAngle(pts,T,r){return PathDistance(RotateBy(pts,r),T.points);}
function Centroid(pts){let x=0,y=0;for(let p of pts){x+=p.x;y+=p.y;}return{x:x/pts.length,y:y/pts.length};}
function BoundingBox(pts){
  let mnX=Infinity,mxX=-Infinity,mnY=Infinity,mxY=-Infinity;
  for(let p of pts){mnX=Math.min(mnX,p.x);mxX=Math.max(mxX,p.x);mnY=Math.min(mnY,p.y);mxY=Math.max(mxY,p.y);}
  return{x:mnX,y:mnY,width:mxX-mnX,height:mxY-mnY};
}
function PathDistance(p1,p2){let d=0;for(let i=0;i<p1.length;i++)d+=Distance(p1[i],p2[i]);return d/p1.length;}
function PathLength(pts){let d=0;for(let i=1;i<pts.length;i++)d+=Distance(pts[i-1],pts[i]);return d;}
function Distance(a,b){return Math.sqrt((b.x-a.x)**2+(b.y-a.y)**2);}

function processPoints(raw) {
  let pts = Resample(raw.map(p=>({x:p.x,y:p.y})), NumPoints);
  let r = IndicativeAngle(pts);
  pts = RotateBy(pts,-r);
  pts = ScaleTo(pts, SquareSize);
  pts = TranslateTo(pts, Origin);
  return { points: pts, vector: Vectorize(pts) };
}

export class DollarRecognizer {
  constructor() { this.templates = []; }
  addTemplate(name, raw) {
    const p = processPoints(raw);
    this.templates.push({ name, ...p });
    return this.templates.length - 1;
  }
  recognize(raw, useProtractor = true) {
    if (raw.length < 5) return { name:'', score:0 };
    let pts = processPoints(raw), b = Infinity, u = -1;
    for (let i = 0; i < this.templates.length; i++) {
      let d = useProtractor
        ? OptimalCosineDistance(this.templates[i].vector, pts.vector)
        : DistanceAtBestAngle(pts.points, this.templates[i], -AngleRange, AngleRange, AnglePrecision);
      if (d < b) { b = d; u = i; }
    }
    if (u === -1) return { name:'', score:0 };
    return {
      name: this.templates[u].name,
      score: useProtractor ? 1-b : 1-b/HalfDiagonal
    };
  }
}

// ─── Helper: flat array [x,y,x,y,...] → [{x,y}] ────────────────────────────
function p(arr) {
  const r = [];
  for (let i = 0; i < arr.length; i += 2) r.push({ x: arr[i], y: arr[i+1] });
  return r;
}

// ─── Helper: interpolate N points along a polyline ──────────────────────────
function interp(coords, n = 24) {
  const pts = p(coords);
  const result = [];
  const total = PathLength(pts);
  const step = total / (n - 1);
  let d = 0, i = 0;
  result.push({ ...pts[0] });
  while (result.length < n && i < pts.length - 1) {
    const seg = Distance(pts[i], pts[i+1]);
    if (d + seg >= step) {
      const t = (step - d) / seg;
      const np = { x: pts[i].x + t*(pts[i+1].x-pts[i].x), y: pts[i].y + t*(pts[i+1].y-pts[i].y) };
      result.push(np);
      pts.splice(i+1, 0, np);
      d = 0;
    } else { d += seg; i++; }
  }
  if (result.length < n) result.push({ ...pts[pts.length-1] });
  return result;
}

// ─── Letter Templates ────────────────────────────────────────────────────────
// Strategy: model each letter as how you'd write it in ONE continuous stroke
// in the air with a large, deliberate motion. Multiple variants per letter
// to capture natural style variation.

export const STROKE_TEMPLATES = [

  // ── a ── small circle then down-right
  { name:'a', points: p([160,80, 130,60, 100,65, 80,90, 80,130, 100,155, 135,158, 160,140, 160,80, 160,158]) },
  { name:'a', points: p([155,85, 120,65, 90,70, 75,100, 78,135, 100,158, 135,160, 158,142, 158,85, 158,162]) },

  // ── b ── down stroke, then bump out to the right
  { name:'b', points: p([80,40, 80,200, 80,120, 85,105, 110,95, 145,100, 165,125, 162,155, 140,170, 105,170, 80,155]) },
  { name:'b', points: p([75,35, 75,205, 75,118, 80,102, 112,93, 148,100, 168,128, 165,158, 142,172, 106,172, 75,156]) },

  // ── c ── arc from top-right sweeping left and down
  { name:'c', points: p([168,85, 148,65, 118,58, 88,65, 70,90, 68,130, 80,158, 108,172, 140,168, 165,150]) },
  { name:'c', points: p([165,90, 142,68, 110,60, 82,68, 65,95, 64,132, 78,160, 108,174, 142,170, 164,152]) },

  // ── d ── circle then tall stroke up-right
  { name:'d', points: p([165,90, 138,65, 105,62, 80,80, 72,115, 80,148, 108,165, 140,162, 162,140, 162,90, 162,35]) },
  { name:'d', points: p([162,88, 135,63, 102,60, 78,78, 70,115, 78,148, 106,166, 140,163, 163,140, 163,88, 163,33]) },

  // ── e ── horizontal stroke right, arc around and back
  { name:'e', points: p([75,118, 168,118, 160,88, 135,65, 102,65, 78,90, 76,128, 90,158, 120,170, 152,165, 168,148]) },
  { name:'e', points: p([78,120, 165,120, 158,90, 132,67, 100,67, 76,92, 74,130, 88,160, 120,172, 152,167, 167,148]) },

  // ── f ── top hook then down, crossbar
  { name:'f', points: p([162,65, 145,50, 128,48, 115,58, 110,80, 110,200, 80,125, 148,125]) },
  { name:'f', points: p([160,68, 142,52, 126,50, 112,60, 108,82, 108,202, 78,128, 146,128]) },

  // ── g ── circle then tail drops below baseline
  { name:'g', points: p([165,90, 138,65, 105,62, 80,82, 72,115, 80,148, 108,165, 140,162, 162,140, 162,90, 162,185, 148,205, 120,210, 98,202]) },
  { name:'g', points: p([163,92, 136,67, 103,64, 78,84, 70,116, 78,150, 106,167, 140,164, 162,142, 162,92, 162,187, 147,207, 118,212, 96,203]) },

  // ── h ── down stroke, lift up to mid, arch over right
  { name:'h', points: p([78,38, 78,205, 78,118, 88,102, 115,95, 148,100, 165,122, 165,205]) },
  { name:'h', points: p([75,40, 75,208, 75,120, 86,103, 116,96, 150,102, 167,125, 167,208]) },

  // ── i ── vertical line (dot ignored for single-stroke)
  { name:'i', points: p([125,78, 125,195]) },
  { name:'i', points: p([122,75, 122,198]) },

  // ── j ── down past baseline, hook left; dot ignored
  { name:'j', points: p([140,78, 140,192, 128,208, 110,208, 100,198]) },
  { name:'j', points: p([138,76, 138,194, 126,210, 108,210, 98,200]) },

  // ── k ── down stroke, then angle in and angle out
  { name:'k', points: p([78,38, 78,205, 78,135, 165,78, 78,135, 165,205]) },
  { name:'k', points: p([75,40, 75,208, 75,138, 162,80, 75,138, 162,208]) },

  // ── l ── simple vertical down
  { name:'l', points: p([125,40, 125,205]) },
  { name:'l', points: p([122,38, 122,208]) },

  // ── m ── down, arch, arch (3 humps)
  { name:'m', points: p([72,95, 72,198, 72,125, 92,105, 118,105, 130,125, 130,198, 130,125, 150,105, 176,105, 188,125, 188,198]) },
  { name:'m', points: p([70,98, 70,200, 70,128, 90,108, 116,108, 128,128, 128,200, 128,128, 148,108, 174,108, 186,128, 186,200]) },

  // ── n ── down, arch right
  { name:'n', points: p([78,95, 78,200, 78,125, 98,105, 128,100, 158,108, 168,130, 168,200]) },
  { name:'n', points: p([75,98, 75,202, 75,128, 96,107, 126,102, 156,110, 166,132, 166,202]) },

  // ── o ── full oval clockwise from top
  { name:'o', points: p([125,62, 155,72, 175,100, 175,138, 158,162, 128,172, 98,162, 78,138, 78,100, 98,72, 125,62]) },
  { name:'o', points: p([125,65, 158,75, 178,105, 178,140, 160,165, 128,175, 96,165, 76,140, 76,105, 96,75, 125,65]) },

  // ── p ── down past baseline, bump right from mid
  { name:'p', points: p([78,95, 78,235, 78,125, 105,105, 145,105, 165,128, 162,158, 138,172, 105,172, 78,155]) },
  { name:'p', points: p([75,98, 75,238, 75,128, 103,107, 143,107, 163,130, 160,160, 136,174, 103,174, 75,157]) },

  // ── q ── circle then tail drops right-down
  { name:'q', points: p([162,90, 138,65, 105,62, 80,82, 72,115, 80,148, 108,165, 140,162, 162,140, 162,90, 162,235]) },
  { name:'q', points: p([160,92, 136,67, 103,64, 78,84, 70,116, 78,150, 106,167, 140,164, 160,142, 160,92, 160,237]) },

  // ── r ── down then short leg to the right
  { name:'r', points: p([78,95, 78,200, 78,122, 95,105, 125,98, 152,102, 165,115]) },
  { name:'r', points: p([75,98, 75,202, 75,124, 93,107, 123,100, 150,104, 163,118]) },

  // ── s ── S-curve top to bottom
  { name:'s', points: p([165,82, 148,65, 118,62, 92,70, 78,92, 95,118, 128,128, 158,138, 170,162, 155,178, 128,185, 98,180, 80,165]) },
  { name:'s', points: p([163,85, 145,67, 115,64, 90,72, 76,94, 93,120, 126,130, 156,140, 168,164, 153,180, 126,187, 96,182, 78,167]) },

  // ── t ── vertical down through crossbar, then crossbar sweep
  { name:'t', points: p([125,48, 125,205, 78,105, 172,105]) },
  { name:'t', points: p([122,46, 122,208, 75,108, 170,108]) },
  // variant: crossbar first, then down
  { name:'t', points: p([75,105, 170,105, 122,48, 122,208]) },

  // ── u ── down, curve at bottom, back up
  { name:'u', points: p([80,90, 80,168, 95,188, 125,195, 155,188, 170,168, 170,90]) },
  { name:'u', points: p([78,92, 78,170, 94,190, 125,197, 156,190, 172,170, 172,92]) },

  // ── v ── diagonal down-right then up-right
  { name:'v', points: p([75,90, 125,198, 175,90]) },
  { name:'v', points: p([78,88, 126,200, 174,88]) },

  // ── w ── four diagonal strokes
  { name:'w', points: p([72,90, 98,198, 125,140, 152,198, 178,90]) },
  { name:'w', points: p([70,92, 96,200, 124,142, 151,200, 177,92]) },

  // ── x ── diagonal down-right, then diagonal down-left crossing
  { name:'x', points: p([78,88, 172,198, 125,143, 78,198, 172,88]) },
  { name:'x', points: p([80,90, 170,200, 125,145, 80,200, 170,90]) },

  // ── y ── V shape then tail below baseline to left
  { name:'y', points: p([78,90, 125,158, 172,90, 125,158, 100,218]) },
  { name:'y', points: p([76,92, 124,160, 170,92, 124,160, 98,220]) },

  // ── z ── top horizontal, diagonal down-left, bottom horizontal
  { name:'z', points: p([78,88, 172,88, 78,198, 172,198]) },
  { name:'z', points: p([76,90, 170,90, 76,200, 170,200]) },

  // ─── Digits ──────────────────────────────────────────────────────────────

  { name:'0', points: p([125,58, 92,70, 74,102, 74,148, 92,180, 125,195, 158,180, 176,148, 176,102, 158,70, 125,58]) },
  { name:'0', points: p([125,55, 90,68, 72,100, 72,150, 90,182, 125,197, 160,182, 178,150, 178,100, 160,68, 125,55]) },

  { name:'1', points: p([100,72, 125,58, 125,205]) },
  { name:'1', points: p([98,70, 122,56, 122,208]) },

  { name:'2', points: p([85,80, 105,62, 145,60, 165,80, 162,105, 85,188, 170,188]) },
  { name:'2', points: p([82,82, 103,64, 143,62, 163,82, 160,107, 82,190, 168,190]) },

  { name:'3', points: p([85,65, 165,65, 120,128, 165,155, 152,185, 118,198, 85,188]) },
  { name:'3', points: p([82,68, 163,68, 118,130, 163,157, 150,187, 116,200, 82,190]) },

  { name:'4', points: p([158,58, 75,158, 178,158, 158,58, 158,205]) },
  { name:'4', points: p([155,56, 72,160, 175,160, 155,56, 155,208]) },

  { name:'5', points: p([168,62, 85,62, 80,122, 112,108, 162,115, 172,152, 158,185, 115,198, 82,182]) },
  { name:'5', points: p([165,65, 82,65, 78,124, 110,110, 160,117, 170,154, 156,187, 113,200, 80,184]) },

  { name:'6', points: p([158,68, 118,58, 88,82, 76,128, 80,165, 105,188, 145,188, 165,165, 162,138, 140,118, 105,118, 80,135]) },
  { name:'6', points: p([155,70, 115,60, 85,84, 74,130, 78,167, 103,190, 143,190, 163,167, 160,140, 138,120, 103,120, 78,137]) },

  { name:'7', points: p([78,62, 172,62, 108,205]) },
  { name:'7', points: p([75,65, 170,65, 106,208]) },

  { name:'8', points: p([125,58, 92,68, 78,92, 95,122, 125,132, 155,122, 172,92, 155,68, 125,58, 92,142, 78,168, 95,192, 125,202, 155,192, 172,168, 155,142, 125,132]) },

  { name:'9', points: p([168,102, 148,72, 115,62, 85,80, 78,115, 98,148, 132,158, 165,148, 168,102, 168,192, 148,208, 118,208]) },
  { name:'9', points: p([165,105, 145,75, 112,65, 82,82, 75,117, 96,150, 130,160, 163,150, 165,105, 165,194, 145,210, 115,210]) },

  // ─── Python symbols ───────────────────────────────────────────────────────

  { name:':', points: p([125,88, 125,95, 125,152, 125,160]) },
  { name:'(', points: p([148,55, 122,82, 110,125, 122,170, 148,198]) },
  { name:')', points: p([102,55, 128,82, 140,125, 128,170, 102,198]) },
  { name:'[', points: p([148,55, 108,55, 108,198, 148,198]) },
  { name:']', points: p([102,55, 142,55, 142,198, 102,198]) },
  { name:'=', points: p([72,105, 178,105, 72,148, 178,148]) },
  { name:'+', points: p([125,68, 125,182, 68,125, 182,125]) },
  { name:'-', points: p([72,125, 178,125]) },
  { name:'*', points: p([125,68, 125,182, 68,98, 182,152, 68,152, 182,98]) },
  { name:'/', points: p([162,58, 88,202]) },
  { name:'.', points: p([118,185, 132,185, 132,198, 118,198, 118,185]) },
  { name:',', points: p([125,168, 125,185, 112,208]) },
  { name:'_', points: p([72,198, 178,198]) },
  { name:'#', points: p([100,68, 100,182, 150,68, 150,182, 72,108, 178,108, 72,152, 178,152]) },
  { name:'<', points: p([168,68, 82,128, 168,185]) },
  { name:'>', points: p([82,68, 168,128, 82,185]) },
];

/**
 * Build a pre-loaded DollarRecognizer with all default templates.
 */
export function buildDefaultRecognizer() {
  const r = new DollarRecognizer();
  for (const t of STROKE_TEMPLATES) {
    r.addTemplate(t.name, t.points);
  }
  return r;
}