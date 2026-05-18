/**
 * AirScript — Main App
 * Fixes:
 *  - abortStroke() when gesture leaves 'writing' (stops transition scribble)
 *  - Auto-submit after 800ms of stillness
 *  - Double-palm for space (single palm = lift pen only)
 *  - Jitter suppression via dead-zone in useInkTrail
 *  - Stroke smoothing before $1 recognition
 */

import React, { useRef, useState, useCallback, useEffect } from 'react';
import WebcamView from './components/WebcamView.jsx';
import CodeNotebook from './components/CodeNotebook.jsx';
import GestureStatus from './components/GestureStatus.jsx';
import OutputPanel from './components/OutputPanel.jsx';
import DiffView from './components/DiffView.jsx';
import CalibrationScreen from './components/CalibrationScreen.jsx';
import Toast from './components/Toast.jsx';
import { useMediaPipe } from './hooks/useMediaPipe.js';
import { useInkTrail } from './hooks/useInkTrail.js';
import { useStrokeRecognizer } from './hooks/useStrokeRecognizer.js';
import { useAutocomplete } from './hooks/useAutocomplete.js';
import { usePyodide } from './hooks/usePyodide.js';
import { useTTS } from './hooks/useTTS.js';

const API_BASE            = '/api';
const AUTO_SUBMIT_MS      = 800;   // stillness duration before auto-recognizing
const STILL_THRESHOLD_PX  = 12;    // pixel movement to be considered "still"
const DOUBLE_PALM_MS      = 500;   // two palms within this = space

export default function App() {
  const videoRef       = useRef(null);
  const threeCanvasRef = useRef(null);

  // Code state + mirror refs
  const [lines, setLines]                           = useState([]);
  const [currentWord, setCurrentWord]               = useState('');
  const [autocompleteEnabled, setAutocompleteEnabled] = useState(true);
  const linesRef               = useRef([]);
  const currentWordRef         = useRef('');
  const autocompleteEnabledRef = useRef(true);
  useEffect(() => { linesRef.current = lines; }, [lines]);
  useEffect(() => { currentWordRef.current = currentWord; }, [currentWord]);
  useEffect(() => { autocompleteEnabledRef.current = autocompleteEnabled; }, [autocompleteEnabled]);

  // Output state
  const [output, setOutput]               = useState('');
  const [execError, setExecError]         = useState('');
  const [errorLine, setErrorLine]         = useState(null);
  const [errorLines, setErrorLines]       = useState([]);
  const [isRunning, setIsRunning]         = useState(false);
  const [fixSuggestion, setFixSuggestion] = useState('');

  // Diff state
  const [showDiff, setShowDiff]                     = useState(false);
  const [rawCodeForDiff, setRawCodeForDiff]         = useState('');
  const [correctedCode, setCorrectedCode]           = useState('');
  const correctedCodeRef                            = useRef('');
  const [diffData, setDiffData]                     = useState([]);
  const [isCorrectingCode, setIsCorrectingCode]     = useState(false);

  // UI
  const [showCalibration, setShowCalibration] = useState(false);
  const [toast, setToast]                     = useState({ message: '', type: 'info' });
  const [dimensions, setDimensions]           = useState({ w: window.innerWidth, h: window.innerHeight });

  useEffect(() => {
    const fn = () => setDimensions({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', fn);
    return () => window.removeEventListener('resize', fn);
  }, []);

  // ── Stroke / gesture tracking refs ───────────────────────────────────────
  const strokePointsRef    = useRef([]);  // normalized {x,y,t} points
  const lastGestureRef     = useRef('none');
  const autoSubmitTimer    = useRef(null);
  const lastMovePosRef     = useRef(null);
  // Palm double-tap tracking
  const lastPalmTimeRef    = useRef(0);
  const palmTimerRef       = useRef(null);

  // ── Hooks ─────────────────────────────────────────────────────────────────
  const { recognize, addCustomTemplate, resetCustomTemplate } = useStrokeRecognizer();
  const { suggestion: ghostText, requestSuggestion, clearSuggestion } = useAutocomplete({ enabled: autocompleteEnabled });
  const ghostTextRef = useRef('');
  useEffect(() => { ghostTextRef.current = ghostText; }, [ghostText]);

  const { isReady: pyodideReady, runCode } = usePyodide();
  const { isSpeaking, speakOutput, speakError, speakHelp, speakIntro, stop: stopTTS } = useTTS();

  const showToast = useCallback((msg, type = 'info') => setToast({ message: msg, type }), []);

  // Intro audio once
  const introPlayedRef = useRef(false);
  const playIntroOnce = useCallback(() => {
    if (introPlayedRef.current) return;
    introPlayedRef.current = true;
    setTimeout(() => speakIntro(), 800);
  }, [speakIntro]);

  // ── Ink trail ─────────────────────────────────────────────────────────────
  const { addPoint, endStroke, abortStroke, clearErrorRings, clearInk } = useInkTrail({
    canvasRef: threeCanvasRef,
    width: dimensions.w,
    height: dimensions.h,
  });
  const addPointRef        = useRef(addPoint);
  const endStrokeRef       = useRef(endStroke);
  const abortStrokeRef     = useRef(abortStroke);
  const clearInkRef        = useRef(clearInk);
  const clearErrorRingsRef = useRef(clearErrorRings);
  useEffect(() => { addPointRef.current = addPoint; }, [addPoint]);
  useEffect(() => { endStrokeRef.current = endStroke; }, [endStroke]);
  useEffect(() => { abortStrokeRef.current = abortStroke; }, [abortStroke]);
  useEffect(() => { clearInkRef.current = clearInk; }, [clearInk]);
  useEffect(() => { clearErrorRingsRef.current = clearErrorRings; }, [clearErrorRings]);

  const handleRunCodeRef = useRef(null);

  // ── Smooth stroke points (Ramer-Douglas-Peucker simplification) ──────────
  function smoothPoints(pts) {
    if (pts.length < 3) return pts;
    // Simple: subsample every 2nd point then apply 3-point moving average
    const sub = pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1);
    return sub.map((p, i) => {
      if (i === 0 || i === sub.length - 1) return p;
      return {
        x: (sub[i-1].x + p.x + sub[i+1].x) / 3,
        y: (sub[i-1].y + p.y + sub[i+1].y) / 3,
        t: p.t,
      };
    });
  }

  // ── Finalize stroke → recognize (async — sends image to LLaVA backend) ───
  const [isRecognizing, setIsRecognizing] = useState(false);

  const finalizeStroke = useCallback(async () => {
    clearTimeout(autoSubmitTimer.current);
    autoSubmitTimer.current = null;

    const raw = [...strokePointsRef.current];
    strokePointsRef.current = [];
    endStrokeRef.current();

    if (raw.length < 5) return;

    const pts = smoothPoints(raw);
    const context = `python code, word so far: "${currentWordRef.current}", line: "${linesRef.current.join(' ')}"`;

    setIsRecognizing(true);
    showToast('Recognizing...', 'info');

    try {
      const result = await recognize(pts, context);

      if (result && result.char) {
        const { char, score } = result;
        setCurrentWord(w => {
          const next = w + char;
          currentWordRef.current = next;
          requestSuggestion(next, linesRef.current);
          return next;
        });
        showToast(`"${char.toUpperCase()}" recognized`, 'success');
      } else {
        showToast('Not recognized — try again', 'warning');
      }
    } catch (e) {
      showToast('Recognition failed — is backend running?', 'error');
    } finally {
      setIsRecognizing(false);
    }
  }, [recognize, requestSuggestion, showToast]);

  const finalizeStrokeRef = useRef(finalizeStroke);
  useEffect(() => { finalizeStrokeRef.current = finalizeStroke; }, [finalizeStroke]);

  // ── Auto-submit timer reset ───────────────────────────────────────────────
  const resetAutoSubmit = useCallback((px, py) => {
    clearTimeout(autoSubmitTimer.current);

    // Only auto-submit if there's something drawn
    autoSubmitTimer.current = setTimeout(() => {
      if (strokePointsRef.current.length >= 5) {
        showToast('Auto-submitting...', 'info');
        finalizeStrokeRef.current();
      }
    }, AUTO_SUBMIT_MS);
  }, [showToast]);

  // ── Fingertip handler ────────────────────────────────────────────────────
  const handleFingertip = useCallback((pos) => {
    if (!pos) return;
    if (lastGestureRef.current !== 'writing') return;

    const mx = 1 - pos.x; // mirror
    addPointRef.current(mx, pos.y);
    strokePointsRef.current.push({ x: mx, y: pos.y, t: Date.now() });

    // Check movement for auto-submit stillness detection
    const canvas = threeCanvasRef.current;
    if (canvas) {
      const px = mx * canvas.width;
      const py = pos.y * canvas.height;
      const last = lastMovePosRef.current;
      if (!last || Math.hypot(px - last.x, py - last.y) > STILL_THRESHOLD_PX) {
        lastMovePosRef.current = { x: px, y: py };
        resetAutoSubmit(px, py);
      }
    }
  }, [resetAutoSubmit]);

  // ── Gesture handler ──────────────────────────────────────────────────────
  const handleGesture = useCallback((gesture) => {
    const prev = lastGestureRef.current;
    lastGestureRef.current = gesture;

    // If we just LEFT writing mode, abort the stroke cleanly
    // (prevents the transition from index→palm drawing a stray line)
    if (prev === 'writing' && gesture !== 'writing') {
      clearTimeout(autoSubmitTimer.current);
      autoSubmitTimer.current = null;
      lastMovePosRef.current = null;
      // Don't finalize — just abort the in-progress stroke visual
      // The stroke points are kept; finalization happens on 'palm'
    }

    switch (gesture) {

      case 'palm': {
        // Abort the ink trail immediately (no more drawing)
        abortStrokeRef.current();

        const now = Date.now();
        const timeSinceLast = now - lastPalmTimeRef.current;

        if (timeSinceLast < DOUBLE_PALM_MS) {
          // Double palm = SPACE
          clearTimeout(palmTimerRef.current);
          palmTimerRef.current = null;
          lastPalmTimeRef.current = 0;
          setCurrentWord(w => {
            const next = w + ' ';
            currentWordRef.current = next;
            return next;
          });
          showToast('Space ✋✋', 'info');
        } else {
          // Single palm = finalize stroke (recognize character)
          lastPalmTimeRef.current = now;
          // Small delay to see if a second palm comes
          clearTimeout(palmTimerRef.current);
          palmTimerRef.current = setTimeout(() => {
            finalizeStrokeRef.current();
            palmTimerRef.current = null;
          }, DOUBLE_PALM_MS + 50);
        }
        break;
      }

      case 'peace':
        clearTimeout(palmTimerRef.current); palmTimerRef.current = null;
        clearTimeout(autoSubmitTimer.current); autoSubmitTimer.current = null;
        strokePointsRef.current = [];
        endStrokeRef.current();
        setLines(ls => { const n = [...ls, currentWordRef.current]; linesRef.current = n; return n; });
        setCurrentWord(''); currentWordRef.current = '';
        clearSuggestion();
        showToast('New line ✌️', 'info');
        break;

      case 'thumbsUp':
        clearTimeout(palmTimerRef.current); palmTimerRef.current = null;
        clearTimeout(autoSubmitTimer.current); autoSubmitTimer.current = null;
        if (ghostTextRef.current && autocompleteEnabledRef.current) {
          const g = ghostTextRef.current;
          setCurrentWord(w => w + g);
          clearSuggestion();
          showToast('Accepted 👍', 'success');
        } else {
          handleRunCodeRef.current?.();
        }
        break;

      case 'thumbsDown':
        clearTimeout(palmTimerRef.current); palmTimerRef.current = null;
        clearTimeout(autoSubmitTimer.current); autoSubmitTimer.current = null;
        if (ghostTextRef.current) {
          clearSuggestion(); showToast('Rejected 👎', 'warning');
        } else {
          // Remove last character
          setCurrentWord(w => {
            const next = w.slice(0, -1);
            currentWordRef.current = next;
            return next;
          });
          strokePointsRef.current = [];
          endStrokeRef.current();
          showToast('Deleted last char 👎', 'warning');
        }
        break;

      case 'fist':
        clearTimeout(palmTimerRef.current); palmTimerRef.current = null;
        clearTimeout(autoSubmitTimer.current); autoSubmitTimer.current = null;
        setLines([]); linesRef.current = [];
        setCurrentWord(''); currentWordRef.current = '';
        clearSuggestion(); clearInkRef.current(); clearErrorRingsRef.current();
        setOutput(''); setExecError(''); setErrorLine(null); setErrorLines([]); setFixSuggestion('');
        strokePointsRef.current = []; endStrokeRef.current();
        showToast('Cleared 👊', 'warning');
        break;

      case 'pinch':
        setAutocompleteEnabled(e => {
          const n = !e; autocompleteEnabledRef.current = n;
          showToast(n ? 'AI ON 🤏' : 'AI OFF 🤏', 'info'); return n;
        });
        clearSuggestion();
        break;

      case 'callMe':
        speakHelp();
        showToast('Reading gesture help 🤙', 'info');
        break;

      case 'writing':
        // Entering writing mode — clear any pending palm timer
        clearTimeout(palmTimerRef.current); palmTimerRef.current = null;
        break;

      default: break;
    }
  }, [clearSuggestion, showToast, speakHelp]);

  // ── MediaPipe ─────────────────────────────────────────────────────────────
  const { currentGesture, isReady: cameraReady, debugInfo } = useMediaPipe({
    videoRef,
    onGesture: handleGesture,
    onFingertip: handleFingertip,
    enabled: true,
  });

  useEffect(() => { if (cameraReady) playIntroOnce(); }, [cameraReady, playIntroOnce]);

  // ── Code correction ───────────────────────────────────────────────────────
  const handleRunCode = useCallback(async () => {
    const allLines = currentWordRef.current.trim()
      ? [...linesRef.current, currentWordRef.current]
      : linesRef.current;
    if (allLines.length === 0) { showToast('Write some code first!', 'warning'); return; }

    const rawCode = allLines.join('\n');
    setRawCodeForDiff(rawCode);
    setIsCorrectingCode(true);
    setCorrectedCode(''); correctedCodeRef.current = '';
    setDiffData([]); setShowDiff(true);

    try {
      const res = await fetch(`${API_BASE}/correct-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw_code: rawCode }),
      });
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '', corrected = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split('\n\n'); buffer = chunks.pop() || '';
        for (const chunk of chunks) {
          if (!chunk.startsWith('data: ')) continue;
          try {
            const data = JSON.parse(chunk.slice(6));
            if (data.type === 'token') {
              corrected += data.token; setCorrectedCode(corrected); correctedCodeRef.current = corrected;
            } else if (data.type === 'done') {
              setCorrectedCode(data.corrected_code); correctedCodeRef.current = data.corrected_code;
              setDiffData(data.diff || []);
            }
          } catch (e) {}
        }
      }
    } catch (e) {
      showToast('Backend offline — running raw code', 'warning');
      const raw = allLines.join('\n');
      setCorrectedCode(raw); correctedCodeRef.current = raw;
    } finally {
      setIsCorrectingCode(false);
    }
  }, [showToast]);
  useEffect(() => { handleRunCodeRef.current = handleRunCode; }, [handleRunCode]);

  // ── Execute corrected code ────────────────────────────────────────────────
  const handleAcceptAndRun = useCallback(async () => {
    setShowDiff(false); setIsRunning(true);
    setOutput(''); setExecError(''); setErrorLine(null); setErrorLines([]);
    clearErrorRingsRef.current(); setFixSuggestion('');
    const code = correctedCodeRef.current;
    const result = await runCode(code);
    setIsRunning(false);
    if (result.success) {
      setOutput(result.output); speakOutput(result.output);
    } else {
      setExecError(result.error); setErrorLine(result.line);
      if (result.line) setErrorLines([result.line]);
      speakError(result.error, result.line);
      try {
        const res = await fetch(`${API_BASE}/fix-suggestion`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, error: result.error, line: result.line || 0 }),
        });
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read(); if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const chunks = buffer.split('\n\n'); buffer = chunks.pop() || '';
          for (const chunk of chunks) {
            if (!chunk.startsWith('data: ')) continue;
            try {
              const d = JSON.parse(chunk.slice(6));
              if (d.type === 'done') setFixSuggestion(d.suggestion || d.fixed_code);
            } catch (e) {}
          }
        }
      } catch (e) {}
    }
  }, [runCode, speakOutput, speakError]);

  const handleRejectDiff = useCallback(() => {
    setShowDiff(false); showToast('Rejected', 'warning');
  }, [showToast]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 overflow-hidden" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
      <WebcamView ref={videoRef} threeCanvasRef={threeCanvasRef} />

      <div className="fixed inset-0 pointer-events-none" style={{ zIndex: 10 }}>

        {/* TOP LEFT — Gesture status */}
        <div className="absolute top-3 left-3 pointer-events-auto">
          <GestureStatus currentGesture={currentGesture} isReady={cameraReady} debugInfo={debugInfo} isRecognizing={isRecognizing} />
        </div>

        {/* TOP RIGHT — controls */}
        <div className="absolute top-3 right-3 flex items-center gap-2 pointer-events-auto">
          {isSpeaking && (
            <button
              onClick={stopTTS}
              className="text-xs px-3 py-1.5 rounded-lg font-semibold"
              style={{ background: 'rgba(255,71,87,0.25)', color: '#ff8a95', border: '1px solid rgba(255,71,87,0.4)', backdropFilter: 'blur(8px)' }}
            >■ Stop</button>
          )}
          <button onClick={speakHelp}
            className="text-xs px-2 py-1.5 rounded-lg"
            style={{ background: 'rgba(15,12,28,0.7)', color: 'rgba(184,169,232,0.7)', border: '1px solid rgba(184,169,232,0.15)', backdropFilter: 'blur(8px)' }}
          >🤙 Help</button>
          <button onClick={() => setShowCalibration(true)}
            className="text-xs px-2 py-1.5 rounded-lg"
            style={{ background: 'rgba(15,12,28,0.7)', color: 'rgba(184,169,232,0.7)', border: '1px solid rgba(184,169,232,0.15)', backdropFilter: 'blur(8px)' }}
          >⚙️ Calibrate</button>
        </div>

        {/* BOTTOM LEFT — Code notebook */}
        <div className="absolute bottom-3 left-3 pointer-events-auto flex flex-col" style={{ width: 340, maxHeight: '52vh' }}>
          <CodeNotebook
            lines={lines}
            currentWord={currentWord}
            ghostText={ghostText}
            autocompleteEnabled={autocompleteEnabled}
            errorLines={errorLines}
            onToggleAutocomplete={() => {
              setAutocompleteEnabled(e => { autocompleteEnabledRef.current = !e; return !e; });
              clearSuggestion();
            }}
            onClear={() => {
              setLines([]); linesRef.current = [];
              setCurrentWord(''); currentWordRef.current = '';
              clearSuggestion(); clearInk(); clearErrorRings();
              setOutput(''); setExecError(''); setErrorLines([]); setFixSuggestion('');
            }}
            onRun={handleRunCode}
            isRunning={isRunning}
            pyodideReady={pyodideReady}
          />
        </div>

        {/* BOTTOM RIGHT — Output */}
        <div className="absolute bottom-3 right-3 pointer-events-auto" style={{ width: 320 }}>
          <OutputPanel
            output={output} error={execError} errorLine={errorLine}
            isSpeaking={isSpeaking} isRunning={isRunning} fixSuggestion={fixSuggestion}
            onStop={stopTTS}
          />
        </div>

        {/* BOTTOM CENTER — gesture bar */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 pointer-events-none"
          style={{ background: 'rgba(10,8,18,0.55)', backdropFilter: 'blur(8px)', border: '1px solid rgba(184,169,232,0.1)', borderRadius: 10, padding: '5px 14px' }}
        >
          <div className="flex gap-4 items-center">
            {[
              ['✍️','Write'],['✋','Lift'],['✋✋','Space'],['👍','Run'],
              ['👎','Delete'],['✌️','NewLine'],['👊','Clear'],['🤏','AI'],['🤙','Help'],
            ].map(([e,d]) => (
              <div key={d} className="flex flex-col items-center gap-0.5">
                <span className="leading-none" style={{ fontSize: 13 }}>{e}</span>
                <span className="text-gray-400" style={{ fontSize: 8 }}>{d}</span>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Toast — top center */}
      <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50">
        <Toast message={toast.message} type={toast.type} onDismiss={() => setToast({ message: '', type: 'info' })} />
      </div>

      {showDiff && (
        <DiffView rawCode={rawCodeForDiff} correctedCode={correctedCode} diff={diffData}
          onAccept={handleAcceptAndRun} onReject={handleRejectDiff} isStreaming={isCorrectingCode} />
      )}

      {showCalibration && (
        <CalibrationScreen onClose={() => setShowCalibration(false)}
          addCustomTemplate={addCustomTemplate} resetCustomTemplate={resetCustomTemplate} />
      )}
    </div>
  );
}