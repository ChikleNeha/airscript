/**
 * AirScript — GestureStatus
 * Shows current gesture + countdown ring + recognition spinner.
 */

import React, { useEffect, useRef, useState } from 'react';
import { GESTURE_LABELS } from '../utils/gestureClassifier';

const DEBOUNCE_MS = 400;

export default function GestureStatus({ currentGesture, isReady, debugInfo, isRecognizing }) {
  const [progress, setProgress] = useState(0);
  const startRef = useRef(null);
  const rafRef = useRef(null);
  const prevGestureRef = useRef('none');

  useEffect(() => {
    if (currentGesture !== prevGestureRef.current) {
      prevGestureRef.current = currentGesture;
      startRef.current = currentGesture !== 'none' ? Date.now() : null;
    }
    const tick = () => {
      if (!startRef.current || currentGesture === 'none') { setProgress(0); return; }
      const p = Math.min((Date.now() - startRef.current) / DEBOUNCE_MS, 1);
      setProgress(p);
      if (p < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [currentGesture]);

  const info = GESTURE_LABELS[currentGesture] || GESTURE_LABELS.none;
  const isActive = currentGesture !== 'none';

  return (
    <div className="glass-panel p-3" style={{ minWidth: 210 }}>
      <div className="flex items-center gap-3">
        {/* Ring or spinner */}
        <div className="relative w-12 h-12 flex-shrink-0">
          {isRecognizing ? (
            // Spinner while LLaVA is processing
            <svg viewBox="0 0 36 36" className="w-full h-full animate-spin">
              <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(184,169,232,0.15)" strokeWidth="2.5" />
              <circle cx="18" cy="18" r="15" fill="none" stroke="#ffd4a8" strokeWidth="2.5"
                strokeLinecap="round" strokeDasharray="94.2" strokeDashoffset="70"
                style={{ filter: 'drop-shadow(0 0 4px #ffd4a8)' }} />
            </svg>
          ) : (
            <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
              <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(184,169,232,0.15)" strokeWidth="2.5" />
              <circle cx="18" cy="18" r="15" fill="none"
                stroke={isActive ? '#9b7fd4' : 'rgba(184,169,232,0.3)'}
                strokeWidth="2.5" strokeLinecap="round"
                strokeDasharray="94.2" strokeDashoffset={94.2 * (1 - progress)}
                style={{ transition: 'stroke-dashoffset 0.05s linear', filter: isActive ? 'drop-shadow(0 0 4px #9b7fd4)' : 'none' }} />
            </svg>
          )}
          <span className="absolute inset-0 flex items-center justify-center text-lg">
            {isRecognizing ? '🔍' : info.emoji}
          </span>
        </div>

        <div className="min-w-0">
          <div className="text-xs font-medium tracking-wide uppercase truncate"
            style={{ color: isRecognizing ? '#ffd4a8' : isActive ? '#b8a9e8' : 'rgba(184,169,232,0.4)', fontFamily: 'Space Grotesk, sans-serif' }}>
            {isRecognizing ? 'Recognizing...' : info.label}
          </div>
          <div className="text-xs mt-0.5 truncate"
            style={{ color: isReady ? 'rgba(168,230,207,0.5)' : 'rgba(255,212,168,0.6)', fontFamily: 'Space Grotesk, sans-serif' }}>
            {debugInfo || (isReady ? '● Tracking' : 'Starting...')}
          </div>
        </div>
      </div>
    </div>
  );
}