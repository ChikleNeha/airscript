/**
 * AirScript — OutputPanel
 * Compact overlay panel for output/errors. Stop button always visible when speaking.
 */

import React from 'react';
import { summarizeError } from '../hooks/useTTS.js';

export default function OutputPanel({ output, error, errorLine, isSpeaking, isRunning, fixSuggestion, onStop }) {
  const hasContent = output || error || isRunning;
  const summary = error ? summarizeError(error, errorLine) : null;

  return (
    <div className="glass-panel flex flex-col" style={{ maxHeight: 220 }}>
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b" style={{ borderColor: 'rgba(184,169,232,0.1)' }}>
        <span className="text-xs font-semibold tracking-widest uppercase" style={{ color: '#a8e6cf', fontFamily: 'Space Grotesk, sans-serif' }}>
          Output
        </span>
        <div className="flex items-center gap-2">
          {isSpeaking && (
            <>
              <span className="text-xs flex items-center gap-1" style={{ color: '#ffd4a8' }}>
                <span className="animate-pulse">🔊</span>
                <span style={{ fontFamily: 'Space Grotesk, sans-serif' }}>Speaking...</span>
              </span>
              <button
                onClick={onStop}
                className="text-xs px-2 py-0.5 rounded font-medium"
                style={{ background: 'rgba(255,71,87,0.2)', color: '#ff8a95', border: '1px solid rgba(255,71,87,0.3)' }}
              >
                ■ Stop
              </button>
            </>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-3 py-2 code-font text-xs" style={{ minHeight: 0 }}>
        {isRunning && <div style={{ color: 'rgba(168,230,207,0.5)' }} className="animate-pulse">Executing...</div>}

        {!isRunning && output && (
          <pre className="whitespace-pre-wrap break-words" style={{ color: '#a8e6cf', lineHeight: 1.5 }}>{output}</pre>
        )}

        {!isRunning && error && (
          <div>
            {/* Human-readable summary */}
            <div className="mb-1.5 text-xs font-medium" style={{ color: '#ffd4a8', lineHeight: 1.4, fontFamily: 'Space Grotesk, sans-serif' }}>
              💬 {summary}
            </div>
            {/* Raw error collapsible */}
            <details>
              <summary className="text-xs cursor-pointer" style={{ color: 'rgba(255,138,149,0.5)' }}>Raw error</summary>
              <pre className="whitespace-pre-wrap break-words mt-1 text-xs" style={{ color: '#ff8a95', lineHeight: 1.4 }}>{error}</pre>
            </details>
            {fixSuggestion && (
              <div className="mt-2 p-2 rounded text-xs" style={{ background: 'rgba(155,127,212,0.1)', border: '1px solid rgba(155,127,212,0.2)', color: '#d4caee', lineHeight: 1.5 }}>
                💡 {fixSuggestion}
              </div>
            )}
          </div>
        )}

        {!hasContent && (
          <div className="text-xs" style={{ color: 'rgba(184,169,232,0.25)', fontFamily: 'Space Grotesk, sans-serif' }}>
            👍 Thumbs up to run your code
          </div>
        )}
      </div>
    </div>
  );
}