/**
 * AirScript — CodeNotebook
 * Displays accumulated handwritten code lines with:
 * - Line numbers
 * - Blinking cursor
 * - Ghost text autocomplete
 * - Error line highlights
 */

import React, { useEffect, useRef } from 'react';

export default function CodeNotebook({
  lines,
  currentWord,
  ghostText,
  autocompleteEnabled,
  errorLines = [],
  onToggleAutocomplete,
  onClear,
  onRun,
  isRunning,
  pyodideReady,
}) {
  const scrollRef = useRef(null);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [lines, currentWord]);

  const lineCount = lines.length;

  return (
    <div className="glass-panel flex flex-col h-full">
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-2 border-b"
        style={{ borderColor: 'rgba(184,169,232,0.1)' }}
      >
        <span
          className="text-xs font-semibold tracking-widest uppercase"
          style={{ color: '#b8a9e8', fontFamily: 'Space Grotesk, sans-serif' }}
        >
          ✍️ AirScript
        </span>
        <div className="flex items-center gap-1.5">
          {/* Autocomplete toggle */}
          <button
            onClick={onToggleAutocomplete}
            title={autocompleteEnabled ? 'Disable AI autocomplete (🤏)' : 'Enable AI autocomplete (🤏)'}
            className="text-xs px-2 py-1 rounded transition-all"
            style={{
              background: autocompleteEnabled ? 'rgba(155,127,212,0.2)' : 'rgba(255,255,255,0.05)',
              color: autocompleteEnabled ? '#b8a9e8' : 'rgba(184,169,232,0.4)',
              border: `1px solid ${autocompleteEnabled ? 'rgba(155,127,212,0.4)' : 'rgba(255,255,255,0.1)'}`,
            }}
          >
            🤏 AI
          </button>
        </div>
      </div>

      {/* Code area */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-2 py-3 code-font text-sm"
        style={{ minHeight: 0 }}
      >
        {lines.map((line, idx) => {
          const lineNum = idx + 1;
          const hasError = errorLines.includes(lineNum);
          return (
            <div
              key={idx}
              className="flex gap-0 group relative"
              style={{
                background: hasError ? 'rgba(255,71,87,0.12)' : 'transparent',
                borderLeft: hasError ? '2px solid #ff4757' : '2px solid transparent',
              }}
            >
              {/* Line number */}
              <span
                className="select-none w-8 text-right pr-3 flex-shrink-0"
                style={{ color: hasError ? '#ff6b7a' : 'rgba(184,169,232,0.3)', lineHeight: '1.6' }}
              >
                {lineNum}
              </span>
              {/* Code */}
              <span
                style={{
                  color: hasError ? '#ffa0aa' : '#e8e0f8',
                  lineHeight: '1.6',
                  whiteSpace: 'pre',
                }}
              >
                {line}
              </span>
              {/* Error pulse indicator */}
              {hasError && (
                <span
                  className="ml-2 text-xs self-center error-pulse"
                  style={{ color: '#ff4757' }}
                >
                  ●
                </span>
              )}
            </div>
          );
        })}

        {/* Current word line (being typed) */}
        <div className="flex gap-0">
          <span
            className="select-none w-8 text-right pr-3 flex-shrink-0"
            style={{ color: 'rgba(155,127,212,0.5)', lineHeight: '1.6' }}
          >
            {lineCount + 1}
          </span>
          <span style={{ color: '#e8e0f8', lineHeight: '1.6', whiteSpace: 'pre' }}>
            {currentWord}
            {/* Cursor */}
            <span
              className="cursor-blink inline-block w-0.5 h-4 align-middle ml-0.5"
              style={{ background: '#9b7fd4' }}
            />
            {/* Ghost text */}
            {ghostText && autocompleteEnabled && (
              <span style={{ color: 'rgba(200,190,220,0.38)', fontStyle: 'italic' }}>
                {ghostText}
              </span>
            )}
          </span>
        </div>
      </div>

      {/* Footer actions */}
      <div
        className="px-4 py-2.5 border-t flex items-center gap-2"
        style={{ borderColor: 'rgba(184,169,232,0.1)' }}
      >
        <button
          onClick={onRun}
          disabled={isRunning || !pyodideReady || (lines.length === 0 && !currentWord)}
          className="flex-1 py-1.5 rounded text-xs font-semibold tracking-wide uppercase transition-all"
          style={{
            background: isRunning ? 'rgba(168,230,207,0.15)' : 'rgba(168,230,207,0.25)',
            color: pyodideReady ? '#a8e6cf' : 'rgba(168,230,207,0.4)',
            border: '1px solid rgba(168,230,207,0.3)',
            fontFamily: 'Space Grotesk, sans-serif',
            cursor: isRunning || !pyodideReady ? 'not-allowed' : 'pointer',
          }}
        >
          {isRunning ? '⏳ Running...' : pyodideReady ? '▶ Run (👍)' : '⏳ Loading Python...'}
        </button>
        <button
          onClick={onClear}
          className="py-1.5 px-3 rounded text-xs font-semibold uppercase transition-all"
          style={{
            background: 'rgba(255,71,87,0.1)',
            color: 'rgba(255,71,87,0.7)',
            border: '1px solid rgba(255,71,87,0.2)',
            fontFamily: 'Space Grotesk, sans-serif',
          }}
        >
          Clear (👊)
        </button>
      </div>
    </div>
  );
}
