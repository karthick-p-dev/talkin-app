import { useEffect, useRef, useState } from 'react';
import { ApiClient } from '../../../api/client';
import { failureOf, limitOf, MIN_CHARS, translateText, TranslateFailure } from '../../../api/translate';

export const WRITE_DELAY_MS = 600;

export interface WriteState {
  status: 'idle' | 'loading' | 'ok' | TranslateFailure;
  text: string;
  /** The typed text this translation belongs to. */
  source: string;
  limit?: number;
}

const IDLE: WriteState = { status: 'idle', text: '', source: '' };

// Translates what I type once I pause for 600 ms. No request for empty or one-character text.
export function useWriteTranslate(api: ApiClient, typed: string, lang: string | null, on: boolean) {
  const [state, setState] = useState<WriteState>(IDLE);
  const [again, setAgain] = useState(0);
  const limited = useRef(false);
  const limitSeen = useRef<number | undefined>(undefined);
  const source = typed.trim();

  useEffect(() => {
    if (!on) limited.current = false;
  }, [on]);

  useEffect(() => {
    if (!on || !lang || source.length < MIN_CHARS) {
      setState(IDLE);
      return;
    }
    if (limited.current) {
      setState({ status: 'limit', text: '', source, limit: limitSeen.current });
      return;
    }
    setState({ status: 'loading', text: '', source });
    let live = true;
    const timer = setTimeout(() => {
      translateText(api, source, lang).then(
        (r) => live && setState({ status: 'ok', text: r.translated, source }),
        (e) => {
          if (!live) return;
          const f = failureOf(e);
          const limit = limitOf(e);
          if (f === 'limit') {
            limited.current = true;
            limitSeen.current = limit;
          }
          setState({ status: f, text: '', source, limit });
        },
      );
    }, WRITE_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [api, source, lang, on, again]);

  return { state, retry: () => setAgain((n) => n + 1) };
}
