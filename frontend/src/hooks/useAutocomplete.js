/**
 * AirScript — useAutocomplete Hook
 * Debounced autocomplete suggestions from llama3.2 via FastAPI.
 */

import { useState, useRef, useCallback, useEffect } from 'react';

const DEBOUNCE_MS = 400;
const API_URL = '/api/autocomplete';

export function useAutocomplete({ enabled = true }) {
  const [suggestion, setSuggestion] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const debounceRef = useRef(null);
  const abortRef = useRef(null);

  const fetchSuggestion = useCallback(async (partialWord, contextLines) => {
    if (!enabled || !partialWord.trim()) {
      setSuggestion('');
      return;
    }

    // Abort previous request
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ partial_word: partialWord, context_lines: contextLines, enabled }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('API error');
      const data = await res.json();
      setSuggestion(data.suggestion || '');
    } catch (e) {
      if (e.name !== 'AbortError') setSuggestion('');
    } finally {
      setIsLoading(false);
    }
  }, [enabled]);

  /**
   * Trigger autocomplete with debounce.
   */
  const requestSuggestion = useCallback((partialWord, contextLines) => {
    clearTimeout(debounceRef.current);
    if (!enabled) { setSuggestion(''); return; }
    debounceRef.current = setTimeout(() => {
      fetchSuggestion(partialWord, contextLines);
    }, DEBOUNCE_MS);
  }, [enabled, fetchSuggestion]);

  const clearSuggestion = useCallback(() => {
    setSuggestion('');
    abortRef.current?.abort();
    clearTimeout(debounceRef.current);
  }, []);

  useEffect(() => {
    if (!enabled) setSuggestion('');
  }, [enabled]);

  return { suggestion, isLoading, requestSuggestion, clearSuggestion };
}
