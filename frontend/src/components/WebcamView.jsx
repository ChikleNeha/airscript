/**
 * AirScript — WebcamView
 * Webcam video (mirrored) + ink canvas overlay (NOT mirrored — coords corrected in hook).
 */

import React, { forwardRef } from 'react';

const WebcamView = forwardRef(function WebcamView({ threeCanvasRef }, videoRef) {
  return (
    <div className="fixed inset-0 overflow-hidden" style={{ background: '#0a0812' }}>
      {/* Webcam — mirrored so it feels like a mirror */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="absolute inset-0 w-full h-full object-cover"
        style={{ transform: 'scaleX(-1)' }}
      />

      {/* Ink canvas — NOT mirrored (fingertip x is already flipped in App.jsx) */}
      <canvas
        ref={threeCanvasRef}
        className="absolute inset-0"
        style={{ pointerEvents: 'none', zIndex: 5 }}
      />
    </div>
  );
});

export default WebcamView;