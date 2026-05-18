/**
 * AirScript — useMediaPipe Hook
 * Self-contained: acquires webcam stream, feeds frames to MediaPipe Hands,
 * classifies gestures with debounce, and reports fingertip position.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { classifyGesture } from '../utils/gestureClassifier';

const GESTURE_DEBOUNCE_MS = 400;

export function useMediaPipe({ videoRef, onGesture, onFingertip, enabled = true }) {
  const [currentGesture, setCurrentGesture] = useState('none');
  const [isReady, setIsReady] = useState(false);
  const [debugInfo, setDebugInfo] = useState('Initializing...');

  const handsRef = useRef(null);
  const streamRef = useRef(null);
  const loopActiveRef = useRef(false);
  const pendingGestureRef = useRef('none');
  const pendingStartRef = useRef(null);
  const lastFiredGestureRef = useRef('none');

  // Keep latest callbacks in refs so the loop closure never goes stale
  const onGestureRef = useRef(onGesture);
  const onFingertipRef = useRef(onFingertip);
  useEffect(() => { onGestureRef.current = onGesture; }, [onGesture]);
  useEffect(() => { onFingertipRef.current = onFingertip; }, [onFingertip]);

  const onResults = useCallback((results) => {
    if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
      // Hand lost — reset
      if (lastFiredGestureRef.current !== 'none') {
        lastFiredGestureRef.current = 'none';
        pendingGestureRef.current = 'none';
        setCurrentGesture('none');
      }
      onFingertipRef.current?.(null);
      return;
    }

    const lm = results.multiHandLandmarks[0];

    // Fingertip (landmark 8) — raw coords (not mirrored here; App handles mirror)
    const fingertip = lm[8];
    onFingertipRef.current?.({ x: fingertip.x, y: fingertip.y });

    const gesture = classifyGesture(lm);

    // Always update the displayed gesture immediately (no debounce for display)
    setCurrentGesture(gesture);

    // Debounce before firing action
    if (gesture !== pendingGestureRef.current) {
      pendingGestureRef.current = gesture;
      pendingStartRef.current = Date.now();
    } else if (
      gesture !== 'none' &&
      Date.now() - pendingStartRef.current >= GESTURE_DEBOUNCE_MS &&
      gesture !== lastFiredGestureRef.current
    ) {
      lastFiredGestureRef.current = gesture;
      onGestureRef.current?.(gesture);
      // Reset so the same gesture can fire again after it changes and comes back
      pendingStartRef.current = Date.now() + 1000; // 1s cooldown before re-fire
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    const init = async () => {
      setDebugInfo('Requesting webcam...');

      // 1. Get webcam stream
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        });
      } catch (err) {
        setDebugInfo(`Webcam error: ${err.message}`);
        console.error('[AirScript] Webcam error:', err);
        return;
      }

      if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }

      streamRef.current = stream;

      // 2. Attach stream to video element
      const video = videoRef.current;
      if (!video) { setDebugInfo('No video element'); return; }

      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;

      await new Promise((resolve) => {
        video.onloadedmetadata = () => { video.play().then(resolve).catch(resolve); };
        video.onloadeddata = resolve;
        // Fallback timeout
        setTimeout(resolve, 3000);
      });

      if (cancelled) return;
      setDebugInfo('Webcam ready. Loading MediaPipe...');

      // 3. Wait for MediaPipe Hands global to be available
      let attempts = 0;
      while (typeof window.Hands === 'undefined' && attempts < 50) {
        await new Promise(r => setTimeout(r, 200));
        attempts++;
      }

      if (typeof window.Hands === 'undefined') {
        setDebugInfo('MediaPipe failed to load. Check internet connection.');
        console.error('[AirScript] MediaPipe Hands not available');
        return;
      }

      if (cancelled) return;
      setDebugInfo('Setting up hand detection...');

      // 4. Initialize MediaPipe Hands
      const hands = new window.Hands({
        locateFile: (file) =>
          `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/${file}`,
      });

      hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 1,
        minDetectionConfidence: 0.6,
        minTrackingConfidence: 0.5,
      });

      hands.onResults(onResults);
      handsRef.current = hands;

      // 5. Run frame loop
      loopActiveRef.current = true;
      setIsReady(true);
      setDebugInfo('Ready — show your hand!');

      const sendFrame = async () => {
        if (!loopActiveRef.current || cancelled) return;
        try {
          if (video.readyState >= 2) {
            await hands.send({ image: video });
          }
        } catch (e) {
          // Ignore individual frame errors
        }
        if (loopActiveRef.current && !cancelled) {
          requestAnimationFrame(sendFrame);
        }
      };

      requestAnimationFrame(sendFrame);
    };

    init();

    return () => {
      cancelled = true;
      loopActiveRef.current = false;
      streamRef.current?.getTracks().forEach(t => t.stop());
      handsRef.current?.close?.();
      handsRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  return { currentGesture, isReady, debugInfo };
}
