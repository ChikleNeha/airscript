/**
 * AirScript — Gesture Classifier
 * Pure JS using MediaPipe landmark distances and angles.
 * Returns: 'writing'|'palm'|'thumbsUp'|'thumbsDown'|'peace'|'fist'|'pinch'|'callMe'|'none'
 */

function dist(a, b) {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

function isFingerExtended(lm, tipIdx, pipIdx) {
  const wrist = lm[0];
  const tip = lm[tipIdx];
  const pip = lm[pipIdx];
  return dist(tip, wrist) > dist(pip, wrist) * 0.85;
}

function isThumbExtended(lm) {
  const tip = lm[4], ip = lm[3], mcp = lm[2];
  return dist(tip, mcp) > dist(ip, mcp) * 1.1;
}

export function classifyGesture(landmarks) {
  if (!landmarks || landmarks.length < 21) return 'none';
  const lm = landmarks;

  const indexExt  = isFingerExtended(lm, 8, 6);
  const middleExt = isFingerExtended(lm, 12, 10);
  const ringExt   = isFingerExtended(lm, 16, 14);
  const pinkyExt  = isFingerExtended(lm, 20, 18);
  const thumbExt  = isThumbExtended(lm);

  const wrist    = lm[0];
  const thumbTip = lm[4];
  const indexTip = lm[8];

  // PINCH — thumb + index close, others curled
  if (dist(thumbTip, indexTip) < 0.06 && !middleExt && !ringExt && !pinkyExt) {
    return 'pinch';
  }

  // CALL ME 🤙 — thumb + pinky extended, index/middle/ring curled
  if (thumbExt && !indexExt && !middleExt && !ringExt && pinkyExt) {
    return 'callMe';
  }

  // FIST — all curled
  if (!indexExt && !middleExt && !ringExt && !pinkyExt && !thumbExt) {
    return 'fist';
  }

  // OPEN PALM — all extended
  if (indexExt && middleExt && ringExt && pinkyExt) {
    return 'palm';
  }

  // THUMBS UP / DOWN — thumb only, others curled
  if (thumbExt && !indexExt && !middleExt && !ringExt && !pinkyExt) {
    if (thumbTip.y < wrist.y - 0.05) return 'thumbsUp';
    if (thumbTip.y > wrist.y + 0.05) return 'thumbsDown';
  }

  // PEACE — index + middle only
  if (indexExt && middleExt && !ringExt && !pinkyExt) {
    return 'peace';
  }

  // WRITING — index only
  if (indexExt && !middleExt && !ringExt && !pinkyExt) {
    return 'writing';
  }

  return 'none';
}

export const GESTURE_LABELS = {
  writing:   { emoji: '✍️',  label: 'Writing' },
  palm:      { emoji: '✋',  label: 'Lift Pen / Space' },
  thumbsUp:  { emoji: '👍',  label: 'Run / Accept' },
  thumbsDown:{ emoji: '👎',  label: 'Reject / Clear' },
  peace:     { emoji: '✌️',  label: 'New Line' },
  fist:      { emoji: '👊',  label: 'Clear All' },
  pinch:     { emoji: '🤏',  label: 'Toggle AI' },
  callMe:    { emoji: '🤙',  label: 'Help (reads gestures)' },
  none:      { emoji: '—',   label: 'No Gesture' },
};