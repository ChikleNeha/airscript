/**
 * AirScript — usePyodide Hook
 * Loads Pyodide once, runs corrected Python code in-browser.
 */

import { useState, useRef, useCallback, useEffect } from 'react';

export function usePyodide() {
  const [isLoading, setIsLoading] = useState(true);
  const [isReady, setIsReady] = useState(false);
  const pyodideRef = useRef(null);

  useEffect(() => {
    const load = async () => {
      try {
        if (typeof loadPyodide === 'undefined') {
          console.warn('Pyodide not loaded yet, retrying...');
          setTimeout(load, 500);
          return;
        }
        const pyodide = await loadPyodide();
        pyodideRef.current = pyodide;
        setIsReady(true);
      } catch (e) {
        console.error('Pyodide failed to load:', e);
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, []);

  /**
   * Execute Python code. Returns { success, output, error, line }.
   */
  const runCode = useCallback(async (code) => {
    if (!pyodideRef.current) {
      return { success: false, error: 'Python runtime not ready yet.', output: '', line: null };
    }

    try {
      // Redirect stdout
      pyodideRef.current.runPython(`
import sys, io
sys.stdout = io.StringIO()
sys.stderr = io.StringIO()
      `);

      await pyodideRef.current.runPythonAsync(code);

      const output = pyodideRef.current.runPython('sys.stdout.getvalue()');
      const stderr = pyodideRef.current.runPython('sys.stderr.getvalue()');

      return {
        success: true,
        output: output || stderr || '(no output)',
        error: null,
        line: null,
      };
    } catch (err) {
      const msg = err.message || String(err);
      const lineMatch = msg.match(/[Ll]ine (\d+)/);
      const line = lineMatch ? parseInt(lineMatch[1]) : null;
      return { success: false, output: '', error: msg, line };
    }
  }, []);

  return { isLoading, isReady, runCode };
}
