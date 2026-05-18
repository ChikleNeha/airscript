/**
 * AirScript — useTTS Hook
 * Web Speech API with stop support + smart error summarization.
 */

import { useCallback, useRef, useState } from 'react';

// Summarize a raw Python error into plain English for TTS
export function summarizeError(errorText, line) {
  const e = errorText || '';

  // NameError
  if (e.includes('NameError')) {
    const m = e.match(/name '(.+?)' is not defined/);
    const name = m ? m[1] : 'a variable';
    return `Name error${line ? ` on line ${line}` : ''}: "${name}" is not defined. Did you forget to create this variable or import it?`;
  }
  // SyntaxError
  if (e.includes('SyntaxError')) {
    return `Syntax error${line ? ` near line ${line}` : ''}. There's a typo or missing punctuation — check for missing colons, brackets, or quotes.`;
  }
  // IndentationError
  if (e.includes('IndentationError') || e.includes('unexpected indent')) {
    return `Indentation error${line ? ` on line ${line}` : ''}. The spacing at the start of a line is wrong — Python cares about indentation.`;
  }
  // TypeError
  if (e.includes('TypeError')) {
    const m = e.match(/TypeError: (.+?)(\n|$)/);
    const detail = m ? m[1] : 'wrong type used';
    return `Type error${line ? ` on line ${line}` : ''}: ${detail}. You may be mixing incompatible types, like adding a string and a number.`;
  }
  // ZeroDivisionError
  if (e.includes('ZeroDivisionError')) {
    return `Division by zero${line ? ` on line ${line}` : ''}. You're dividing a number by zero, which is not allowed.`;
  }
  // IndexError
  if (e.includes('IndexError')) {
    return `Index error${line ? ` on line ${line}` : ''}. You're trying to access an element that doesn't exist in a list or string.`;
  }
  // KeyError
  if (e.includes('KeyError')) {
    const m = e.match(/KeyError: (.+?)(\n|$)/);
    const key = m ? m[1] : 'a key';
    return `Key error${line ? ` on line ${line}` : ''}: ${key} doesn't exist in the dictionary.`;
  }
  // AttributeError
  if (e.includes('AttributeError')) {
    const m = e.match(/has no attribute '(.+?)'/);
    const attr = m ? m[1] : 'that attribute';
    return `Attribute error${line ? ` on line ${line}` : ''}: "${attr}" doesn't exist on this object.`;
  }
  // ImportError / ModuleNotFoundError
  if (e.includes('ImportError') || e.includes('ModuleNotFoundError')) {
    const m = e.match(/No module named '(.+?)'/);
    const mod = m ? m[1] : 'a module';
    return `Import error: the module "${mod}" was not found. It may not be available in Pyodide's browser environment.`;
  }
  // RecursionError
  if (e.includes('RecursionError') || e.includes('maximum recursion')) {
    return `Recursion error${line ? ` on line ${line}` : ''}. Your function is calling itself too many times, causing an infinite loop.`;
  }
  // Generic fallback — just give the first meaningful line
  const firstLine = e.split('\n').filter(l => l.trim() && !l.trim().startsWith('File') && !l.trim().startsWith('Traceback')).pop() || e;
  const short = firstLine.trim().slice(0, 120);
  return `Error${line ? ` on line ${line}` : ''}: ${short}`;
}

const GESTURE_HELP_SCRIPT = `Welcome to AirScript — here are all your gestures.
Extend only your index finger to enter writing mode and draw characters in the air.
Open your palm to lift the pen and submit the character you just drew. Hold it longer to insert a space.
Thumbs up to accept an AI suggestion, or to run your code if there's no suggestion showing.
Thumbs down to reject a suggestion or clear the current word.
Peace sign — two fingers — to move to a new line.
A closed fist to clear everything and start fresh.
Pinch your thumb and index finger together to toggle AI autocomplete on or off.
Raise your pinky and thumb — the call me sign — to hear these instructions again at any time.`;

const INTRO_SCRIPT = `Welcome to AirScript! I'll guide you through getting started.
AirScript lets you write Python code using only hand gestures in front of your webcam — no keyboard needed.
Here's how it works.
First, extend only your index finger to enter writing mode. Then draw a letter in the air with large, deliberate movements — imagine writing on a whiteboard.
When you've finished a character, show your open palm to lift the pen and recognize it.
Show the peace sign — two fingers — to start a new line.
When your code is ready, give a thumbs up to send it to AI for correction, then thumbs up again to run it.
Results will be shown on screen and read aloud.
If you ever forget the gestures, show the call-me sign — pinky and thumb out — and I'll remind you.
Let's begin! Extend your index finger and start drawing.`;

export function useTTS() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const utteranceRef = useRef(null);

  const speak = useCallback((text, { rate = 1.0, pitch = 1.0, volume = 0.95 } = {}) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = rate;
    utterance.pitch = pitch;
    utterance.volume = volume;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend   = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }, []);

  const stop = useCallback(() => {
    window.speechSynthesis?.cancel();
    setIsSpeaking(false);
  }, []);

  const speakOutput = useCallback((output) => {
    const trimmed = output.trim().slice(0, 300); // cap length
    speak(`Output: ${trimmed}`, { rate: 0.95 });
  }, [speak]);

  const speakError = useCallback((errorText, line) => {
    const summary = summarizeError(errorText, line);
    speak(summary, { rate: 0.92, pitch: 0.9 });
  }, [speak]);

  const speakHelp = useCallback(() => {
    speak(GESTURE_HELP_SCRIPT, { rate: 0.9 });
  }, [speak]);

  const speakIntro = useCallback(() => {
    speak(INTRO_SCRIPT, { rate: 0.88 });
  }, [speak]);

  const speakVoiceTutorResponse = useCallback((text) => {
    speak(text, { rate: 1.0, pitch: 1.05 });
  }, [speak]);

  return { isSpeaking, speak, speakOutput, speakError, speakHelp, speakIntro, stop };
}