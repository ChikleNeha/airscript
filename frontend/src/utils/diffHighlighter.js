/**
 * AirScript — Diff Highlighter
 * Computes and renders line-level diffs between raw and corrected code.
 */

/**
 * Given diff chunks from the backend, build arrays of line objects
 * for side-by-side rendering.
 * 
 * @param {string} rawCode 
 * @param {string} correctedCode 
 * @param {Array} diff - from backend /correct-code endpoint
 * @returns {{ left: Array, right: Array }}
 */
export function buildDiffLines(rawCode, correctedCode, diff) {
  if (!diff || diff.length === 0) {
    // Fallback: simple line comparison
    const rawLines = rawCode.split('\n');
    const corrLines = correctedCode.split('\n');
    const maxLen = Math.max(rawLines.length, corrLines.length);
    const left = [], right = [];

    for (let i = 0; i < maxLen; i++) {
      const r = rawLines[i] ?? '';
      const c = corrLines[i] ?? '';
      const changed = r !== c;
      left.push({ text: r, type: changed ? 'changed' : 'same', lineNum: i + 1 });
      right.push({ text: c, type: changed ? 'changed' : 'same', lineNum: i + 1 });
    }

    return { left, right };
  }

  const left = [];
  const right = [];

  for (const chunk of diff) {
    const { op, orig_lines, corr_lines } = chunk;

    if (op === 'equal') {
      for (let i = 0; i < orig_lines.length; i++) {
        left.push({ text: orig_lines[i], type: 'same', lineNum: left.length + 1 });
        right.push({ text: corr_lines[i], type: 'same', lineNum: right.length + 1 });
      }
    } else if (op === 'replace') {
      const maxLen = Math.max(orig_lines.length, corr_lines.length);
      for (let i = 0; i < maxLen; i++) {
        left.push({ text: orig_lines[i] ?? '', type: i < orig_lines.length ? 'removed' : 'empty', lineNum: left.length + 1 });
        right.push({ text: corr_lines[i] ?? '', type: i < corr_lines.length ? 'added' : 'empty', lineNum: right.length + 1 });
      }
    } else if (op === 'delete') {
      for (const line of orig_lines) {
        left.push({ text: line, type: 'removed', lineNum: left.length + 1 });
        right.push({ text: '', type: 'empty', lineNum: right.length + 1 });
      }
    } else if (op === 'insert') {
      for (const line of corr_lines) {
        left.push({ text: '', type: 'empty', lineNum: left.length + 1 });
        right.push({ text: line, type: 'added', lineNum: right.length + 1 });
      }
    }
  }

  return { left, right };
}

/**
 * CSS class for diff line type
 */
export function diffLineClass(type) {
  switch (type) {
    case 'added':   return 'bg-green-900/30 text-mint';
    case 'removed': return 'bg-red-900/30 text-red-300 line-through opacity-60';
    case 'changed': return 'bg-yellow-900/20 text-yellow-200';
    case 'empty':   return 'opacity-20';
    default:        return 'text-gray-300';
  }
}
