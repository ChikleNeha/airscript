/**
 * AirScript — DiffView
 * Side-by-side diff of raw handwritten vs corrected code.
 * Shown before executing corrected code.
 */

import React from 'react';
import { buildDiffLines, diffLineClass } from '../utils/diffHighlighter';

export default function DiffView({ rawCode, correctedCode, diff, onAccept, onReject, isStreaming }) {
  const { left, right } = buildDiffLines(rawCode, correctedCode, diff);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6"
      style={{ background: 'rgba(10,8,18,0.92)', backdropFilter: 'blur(8px)' }}
    >
      <div
        className="glass-panel w-full max-w-4xl max-h-[80vh] flex flex-col"
        style={{ border: '1px solid rgba(155,127,212,0.3)' }}
      >
        {/* Header */}
        <div
          className="px-6 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'rgba(184,169,232,0.1)' }}
        >
          <div>
            <h2
              className="text-base font-semibold"
              style={{ color: '#b8a9e8', fontFamily: 'Space Grotesk, sans-serif' }}
            >
              AI Code Correction
            </h2>
            <p
              className="text-xs mt-0.5"
              style={{ color: 'rgba(184,169,232,0.5)', fontFamily: 'Space Grotesk, sans-serif' }}
            >
              Review changes before running. Accept with 👍 or reject with 👎.
            </p>
          </div>
          {isStreaming && (
            <span
              className="text-xs animate-pulse"
              style={{ color: '#b8a9e8', fontFamily: 'Space Grotesk, sans-serif' }}
            >
              ✨ Correcting...
            </span>
          )}
        </div>

        {/* Diff columns */}
        <div className="flex flex-1 overflow-hidden divide-x" style={{ borderColor: 'rgba(184,169,232,0.1)' }}>
          {/* Left: Raw */}
          <div className="flex-1 flex flex-col overflow-hidden">
            <div
              className="px-4 py-2 text-xs font-medium border-b"
              style={{ color: 'rgba(255,71,87,0.7)', borderColor: 'rgba(184,169,232,0.08)', fontFamily: 'Space Grotesk, sans-serif' }}
            >
              ✍️ Handwritten (raw)
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3 code-font text-xs">
              {left.map((line, i) => (
                <div
                  key={i}
                  className={`flex gap-2 px-1 rounded ${diffLineClass(line.type)}`}
                  style={{ lineHeight: 1.7 }}
                >
                  <span style={{ color: 'rgba(184,169,232,0.25)', minWidth: '1.5rem', textAlign: 'right' }}>
                    {line.lineNum}
                  </span>
                  <span className="whitespace-pre">{line.text || ' '}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Corrected */}
          <div className="flex-1 flex flex-col overflow-hidden">
            <div
              className="px-4 py-2 text-xs font-medium border-b"
              style={{ color: 'rgba(168,230,207,0.7)', borderColor: 'rgba(184,169,232,0.08)', fontFamily: 'Space Grotesk, sans-serif' }}
            >
              ✅ AI Corrected
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3 code-font text-xs">
              {right.map((line, i) => (
                <div
                  key={i}
                  className={`flex gap-2 px-1 rounded ${diffLineClass(line.type)}`}
                  style={{ lineHeight: 1.7 }}
                >
                  <span style={{ color: 'rgba(184,169,232,0.25)', minWidth: '1.5rem', textAlign: 'right' }}>
                    {line.lineNum}
                  </span>
                  <span className="whitespace-pre">{line.text || ' '}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div
          className="px-6 py-4 border-t flex items-center gap-3 justify-end"
          style={{ borderColor: 'rgba(184,169,232,0.1)' }}
        >
          <button
            onClick={onReject}
            className="px-4 py-2 rounded text-sm font-medium transition-all"
            style={{
              background: 'rgba(255,71,87,0.1)',
              color: '#ff8a95',
              border: '1px solid rgba(255,71,87,0.25)',
              fontFamily: 'Space Grotesk, sans-serif',
            }}
          >
            👎 Reject
          </button>
          <button
            onClick={onAccept}
            disabled={isStreaming}
            className="px-5 py-2 rounded text-sm font-semibold transition-all"
            style={{
              background: isStreaming ? 'rgba(168,230,207,0.1)' : 'rgba(168,230,207,0.2)',
              color: '#a8e6cf',
              border: '1px solid rgba(168,230,207,0.35)',
              fontFamily: 'Space Grotesk, sans-serif',
              cursor: isStreaming ? 'not-allowed' : 'pointer',
            }}
          >
            👍 Accept & Run
          </button>
        </div>
      </div>
    </div>
  );
}
