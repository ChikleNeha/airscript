/**
 * AirScript — CalibrationScreen
 * Allows user to re-train specific characters by drawing them.
 */

import React, { useRef, useState, useCallback, useEffect } from 'react';

const CHARS_TO_TRAIN = 'abcdefghijklmnopqrstuvwxyz0123456789:()[]{}=+-*/.,_#<>'.split('');

export default function CalibrationScreen({ onClose, addCustomTemplate, resetCustomTemplate }) {
  const [selectedChar, setSelectedChar] = useState('a');
  const [isDrawing, setIsDrawing] = useState(false);
  const [strokePoints, setStrokePoints] = useState([]);
  const [savedCount, setSavedCount] = useState(0);
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    ctxRef.current = ctx;
    ctx.fillStyle = '#0f0c1c';
    ctx.fillRect(0, 0, 300, 300);
  }, []);

  const clearCanvas = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    ctx.fillStyle = '#0f0c1c';
    ctx.fillRect(0, 0, 300, 300);
    setStrokePoints([]);
  }, []);

  const startDraw = useCallback((e) => {
    e.preventDefault();
    setIsDrawing(true);
    setStrokePoints([]);
    clearCanvas();
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX ?? e.touches?.[0]?.clientX) - rect.left;
    const y = (e.clientY ?? e.touches?.[0]?.clientY) - rect.top;
    const ctx = ctxRef.current;
    ctx.beginPath();
    ctx.moveTo(x, y);
    setStrokePoints([{ x: x / 300, y: y / 300, t: Date.now() }]);
  }, [clearCanvas]);

  const draw = useCallback((e) => {
    if (!isDrawing) return;
    e.preventDefault();
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX ?? e.touches?.[0]?.clientX) - rect.left;
    const y = (e.clientY ?? e.touches?.[0]?.clientY) - rect.top;
    const ctx = ctxRef.current;
    ctx.strokeStyle = '#9b7fd4';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineTo(x, y);
    ctx.stroke();
    setStrokePoints(pts => [...pts, { x: x / 300, y: y / 300, t: Date.now() }]);
  }, [isDrawing]);

  const endDraw = useCallback(() => {
    setIsDrawing(false);
  }, []);

  const saveTemplate = useCallback(() => {
    if (strokePoints.length < 5) return;
    addCustomTemplate(selectedChar, strokePoints);
    setSavedCount(c => c + 1);
    clearCanvas();
  }, [strokePoints, selectedChar, addCustomTemplate, clearCanvas]);

  const reset = useCallback(() => {
    resetCustomTemplate(selectedChar);
    setSavedCount(0);
    clearCanvas();
  }, [selectedChar, resetCustomTemplate, clearCanvas]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6"
      style={{ background: 'rgba(10,8,18,0.95)', backdropFilter: 'blur(12px)' }}
    >
      <div
        className="glass-panel w-full max-w-2xl"
        style={{ border: '1px solid rgba(155,127,212,0.3)' }}
      >
        {/* Header */}
        <div
          className="px-6 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'rgba(184,169,232,0.1)' }}
        >
          <h2
            className="text-base font-semibold"
            style={{ color: '#b8a9e8', fontFamily: 'Space Grotesk, sans-serif' }}
          >
            ✍️ Calibrate Characters
          </h2>
          <button
            onClick={onClose}
            className="text-xs px-3 py-1.5 rounded"
            style={{ color: 'rgba(184,169,232,0.6)', background: 'rgba(184,169,232,0.08)' }}
          >
            ✕ Close
          </button>
        </div>

        <div className="p-6 flex gap-6">
          {/* Character grid */}
          <div>
            <p
              className="text-xs mb-3"
              style={{ color: 'rgba(184,169,232,0.5)', fontFamily: 'Space Grotesk, sans-serif' }}
            >
              Select a character:
            </p>
            <div className="grid gap-1" style={{ gridTemplateColumns: 'repeat(10, 2rem)' }}>
              {CHARS_TO_TRAIN.map(ch => (
                <button
                  key={ch}
                  onClick={() => { setSelectedChar(ch); clearCanvas(); setSavedCount(0); }}
                  className="w-8 h-8 rounded text-xs font-mono flex items-center justify-center transition-all"
                  style={{
                    background: selectedChar === ch ? 'rgba(155,127,212,0.3)' : 'rgba(255,255,255,0.04)',
                    color: selectedChar === ch ? '#b8a9e8' : 'rgba(184,169,232,0.5)',
                    border: `1px solid ${selectedChar === ch ? 'rgba(155,127,212,0.5)' : 'transparent'}`,
                  }}
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>

          {/* Drawing canvas + instructions */}
          <div className="flex-1">
            <p
              className="text-xs mb-2"
              style={{ color: 'rgba(184,169,232,0.5)', fontFamily: 'Space Grotesk, sans-serif' }}
            >
              Draw <strong style={{ color: '#b8a9e8' }}>{selectedChar}</strong> here:
              {savedCount > 0 && <span style={{ color: '#a8e6cf' }}> ({savedCount} saved)</span>}
            </p>
            <canvas
              ref={canvasRef}
              width={300}
              height={300}
              className="rounded cursor-crosshair"
              style={{ border: '1px solid rgba(155,127,212,0.3)', touchAction: 'none', display: 'block' }}
              onMouseDown={startDraw}
              onMouseMove={draw}
              onMouseUp={endDraw}
              onMouseLeave={endDraw}
              onTouchStart={startDraw}
              onTouchMove={draw}
              onTouchEnd={endDraw}
            />
            <div className="flex gap-2 mt-3">
              <button
                onClick={saveTemplate}
                disabled={strokePoints.length < 5}
                className="flex-1 py-2 rounded text-xs font-semibold"
                style={{
                  background: 'rgba(168,230,207,0.2)',
                  color: '#a8e6cf',
                  border: '1px solid rgba(168,230,207,0.3)',
                  fontFamily: 'Space Grotesk, sans-serif',
                  cursor: strokePoints.length < 5 ? 'not-allowed' : 'pointer',
                  opacity: strokePoints.length < 5 ? 0.5 : 1,
                }}
              >
                Save Template
              </button>
              <button
                onClick={reset}
                className="py-2 px-3 rounded text-xs"
                style={{
                  background: 'rgba(255,71,87,0.1)',
                  color: 'rgba(255,71,87,0.7)',
                  border: '1px solid rgba(255,71,87,0.2)',
                }}
              >
                Reset
              </button>
            </div>
            <p
              className="text-xs mt-3"
              style={{ color: 'rgba(184,169,232,0.35)', fontFamily: 'Space Grotesk, sans-serif' }}
            >
              Draw the character, click Save. Draw it 3+ times for best results.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
