/**
 * AirScript — useInkTrail (Canvas2D)
 * Fixes:
 *  - Dead-zone filtering (jitter suppression)
 *  - Stroke smoothing before recognition
 *  - Hard stop when gesture leaves 'writing'
 */

import { useEffect, useRef, useCallback } from 'react';

const INK_FADE_MS   = 2000;
const JITTER_PX     = 8;    // ignore movements smaller than this (in pixels)
const INK_COLOR     = 'rgba(155, 127, 212, ';
const DOT_COLOR     = '#c4b0f0';

export function useInkTrail({ canvasRef, width, height }) {
  const ctxRef      = useRef(null);
  const strokesRef  = useRef([]);
  const frameRef    = useRef(null);
  const activeRef   = useRef([]);   // current live stroke (pixel coords)
  const isDrawingRef = useRef(false);

  // ── Setup canvas ────────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width  = width;
    canvas.height = height;
    canvas.style.position = 'absolute';
    canvas.style.top  = '0';
    canvas.style.left = '0';
    canvas.style.width  = width  + 'px';
    canvas.style.height = height + 'px';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '5';

    const ctx = canvas.getContext('2d');
    ctxRef.current = ctx;

    const draw = () => {
      frameRef.current = requestAnimationFrame(draw);
      ctx.clearRect(0, 0, width, height);
      const now = Date.now();
      strokesRef.current = strokesRef.current.filter(s => now - s.startTime < INK_FADE_MS);

      for (const stroke of strokesRef.current) {
        const age     = now - stroke.startTime;
        const opacity = Math.max(0, 1 - age / INK_FADE_MS);
        if (stroke.points.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length; i++) {
          // Smooth with midpoints
          const mx = (stroke.points[i - 1].x + stroke.points[i].x) / 2;
          const my = (stroke.points[i - 1].y + stroke.points[i].y) / 2;
          ctx.quadraticCurveTo(stroke.points[i - 1].x, stroke.points[i - 1].y, mx, my);
        }
        ctx.strokeStyle = INK_COLOR + opacity + ')';
        ctx.lineWidth   = 5;
        ctx.lineCap     = 'round';
        ctx.lineJoin    = 'round';
        ctx.shadowColor = '#9b7fd4';
        ctx.shadowBlur  = 16 * opacity;
        ctx.stroke();
        ctx.shadowBlur  = 0;
      }

      // Fingertip dot (only while actively drawing)
      if (isDrawingRef.current && activeRef.current.length > 0) {
        const p = activeRef.current[activeRef.current.length - 1];
        ctx.beginPath();
        ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
        ctx.fillStyle = DOT_COLOR;
        ctx.shadowColor = '#b8a9e8';
        ctx.shadowBlur  = 22;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    };

    frameRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frameRef.current);
  }, [canvasRef, width, height]);

  // ── addPoint — with jitter filter ───────────────────────────────────────
  const addPoint = useCallback((normX, normY) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const px = normX * canvas.width;
    const py = normY * canvas.height;

    // Dead-zone: skip if too close to last point
    if (activeRef.current.length > 0) {
      const last = activeRef.current[activeRef.current.length - 1];
      const d = Math.hypot(px - last.x, py - last.y);
      if (d < JITTER_PX) return;
    }

    const pt = { x: px, y: py, t: Date.now() };
    activeRef.current.push(pt);
    isDrawingRef.current = true;

    if (
      strokesRef.current.length === 0 ||
      strokesRef.current[strokesRef.current.length - 1].done
    ) {
      strokesRef.current.push({ points: [pt], startTime: Date.now(), done: false });
    } else {
      const cur = strokesRef.current[strokesRef.current.length - 1];
      cur.points.push(pt);
      cur.startTime = Date.now(); // reset fade timer while actively drawing
    }
  }, [canvasRef]);

  // ── endStroke — called on palm or auto-submit ────────────────────────────
  const endStroke = useCallback(() => {
    if (strokesRef.current.length > 0) {
      strokesRef.current[strokesRef.current.length - 1].done = true;
      strokesRef.current[strokesRef.current.length - 1].startTime = Date.now();
    }
    isDrawingRef.current = false;
    activeRef.current = [];
  }, []);

  // ── abortStroke — called when gesture switches mid-stroke (no recognition) ──
  const abortStroke = useCallback(() => {
    if (strokesRef.current.length > 0) {
      // Remove the in-progress stroke entirely so it doesn't get recognized
      const last = strokesRef.current[strokesRef.current.length - 1];
      if (!last.done) strokesRef.current.pop();
    }
    isDrawingRef.current = false;
    activeRef.current = [];
  }, []);

  const clearErrorRings = useCallback(() => {}, []);
  const addErrorRing    = useCallback(() => {}, []);

  const clearInk = useCallback(() => {
    strokesRef.current = [];
    activeRef.current  = [];
    isDrawingRef.current = false;
    const ctx = ctxRef.current;
    const canvas = canvasRef.current;
    if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, [canvasRef]);

  return { addPoint, endStroke, abortStroke, clearErrorRings, addErrorRing, clearInk };
}