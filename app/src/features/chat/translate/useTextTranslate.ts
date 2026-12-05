import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiClient } from '../../../api/client';
import { failureOf, limitOf, translateText } from '../../../api/translate';
import { getMe } from '../../me/meApi';
import { Entry } from './useIncomingTranslate';

// "Use for everything" changes the default target for every text until the app restarts.
const chosen = new WeakMap<ApiClient, string>();
export const setDefaultTarget = (api: ApiClient, code: string) => chosen.set(api, code);
export const defaultTarget = (api: ApiClient, myLang?: string | null) => chosen.get(api) ?? myLang ?? null;

// Translate state for one text. The text endpoint is used for everything except chat messages.
export function useTextTranslate(api: ApiClient, text: string, myLang: string | null | undefined, auto: boolean) {
  const [entry, setEntry] = useState<Entry | null>(null);
  const latest = useRef<Entry | null>(null);
  const ticket = useRef(0);
  const autoRan = useRef(false);

  const put = (e: Entry | null) => {
    latest.current = e;
    setEntry(e);
  };

  const run = useCallback(
    async (lang: string | null) => {
      const t = ++ticket.current;
      put({ open: true, lang, status: 'loading' });
      let target = lang ?? defaultTarget(api, myLang);
      if (!target) {
        try {
          const me = await getMe(api);
          target = me.translateTo || me.nativeLang || 'en';
        } catch {
          if (ticket.current === t) put({ open: true, lang: null, status: 'unavailable' });
          return;
        }
      }
      if (ticket.current !== t) return;
      put({ open: true, lang: target, status: 'loading' });
      try {
        const r = await translateText(api, text, target);
        if (ticket.current === t) put({ open: true, lang: target, status: 'ok', text: r.translated });
      } catch (e) {
        if (ticket.current === t) put({ open: true, lang: target, status: failureOf(e), limit: limitOf(e) });
      }
    },
    [api, text, myLang],
  );

  const toggle = () => {
    const cur = latest.current;
    if (cur?.open) {
      ticket.current += 1;
      put({ ...cur, open: false });
    } else if (cur?.status === 'ok') {
      put({ ...cur, open: true });
    } else {
      void run(cur?.lang ?? null);
    }
  };
  const open = () => {
    if (!latest.current?.open) toggle();
  };
  const pick = (lang: string) => void run(lang);
  const retry = () => void run(latest.current?.lang ?? null);

  // Auto: show the translated line at once, but only when the text really was in another language.
  const first = defaultTarget(api, myLang);
  useEffect(() => {
    if (!auto || !first || autoRan.current || !text.trim()) return;
    autoRan.current = true;
    const t = ++ticket.current;
    translateText(api, text, first).then(
      (r) => {
        if (ticket.current === t && latest.current == null && r.isTranslated) put({ open: true, lang: first, status: 'ok', text: r.translated });
      },
      () => {},
    );
  }, [auto, first, api, text]);

  return { entry, toggle, open, pick, retry };
}
