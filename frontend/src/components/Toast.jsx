/**
 * AirScript — Toast
 * Brief notification messages (gesture confirmations, AI suggestions, errors)
 */

import React, { useEffect } from 'react';

export default function Toast({ message, type = 'info', onDismiss, duration = 3000 }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDismiss, duration);
    return () => clearTimeout(t);
  }, [message, onDismiss, duration]);

  if (!message) return null;

  const colors = {
    info:    { bg: 'rgba(155,127,212,0.2)',  border: 'rgba(155,127,212,0.4)',  text: '#b8a9e8' },
    success: { bg: 'rgba(168,230,207,0.15)', border: 'rgba(168,230,207,0.35)', text: '#a8e6cf' },
    error:   { bg: 'rgba(255,71,87,0.15)',   border: 'rgba(255,71,87,0.35)',   text: '#ff8a95' },
    warning: { bg: 'rgba(255,212,168,0.15)', border: 'rgba(255,212,168,0.35)', text: '#ffd4a8' },
  };

  const c = colors[type] || colors.info;

  return (
    <div
      className="toast-in px-4 py-3 rounded-lg text-sm max-w-xs"
      style={{
        background: c.bg,
        border: `1px solid ${c.border}`,
        color: c.text,
        backdropFilter: 'blur(8px)',
        fontFamily: 'Space Grotesk, sans-serif',
        boxShadow: '0 4px 24px rgba(0,0,0,0.4)',
      }}
      onClick={onDismiss}
    >
      {message}
    </div>
  );
}
