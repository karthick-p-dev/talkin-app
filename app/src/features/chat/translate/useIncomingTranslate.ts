import { useCallback, useRef, useState } from 'react';
import { ApiClient } from '../../../api/client';
import { ChatMessage, getTranslation } from '../../../api/chats';
import { failureOf, limitOf, TranslateFailure } from '../../../api/translate';

export interface Entry {
  open: boolean;
  lang: string | null;
  status: 'loading' | 'ok' | TranslateFailure;
  text?: string;
  limit?: number;
}

// Tap-to-translate state per message. A pick changes only that message.
export function useIncomingTranslate(api: ApiClient, defaultLang: string | null) {
  const [entries, setEntries] = useState<Record<number, Entry>>({});
  const latest = useRef<Record<number, Entry>>({});
  const ticket = useRef<Record<number, number>>({});

  const put = (id: number, e: Entry) => {
    latest.current = { ...latest.current, [id]: e };
    setEntries(latest.current);
  };

  const run = useCallback(
    (m: ChatMessage, lang: string | null) => {
      const t = (ticket.current[m.id] ?? 0) + 1;
      ticket.current[m.id] = t;
      put(m.id, { open: true, lang, status: 'loading' });
      getTranslation(api, m.id, lang).then(
        (r) => ticket.current[m.id] === t && put(m.id, { open: true, lang, status: 'ok', text: r.translated }),
        (e) => ticket.current[m.id] === t && put(m.id, { open: true, lang, status: failureOf(e), limit: limitOf(e) }),
      );
    },
    [api],
  );

  const toggle = (m: ChatMessage) => {
    const cur = latest.current[m.id];
    if (cur?.open) {
      ticket.current[m.id] = (ticket.current[m.id] ?? 0) + 1;
      put(m.id, { ...cur, open: false });
    } else if (cur?.status === 'ok') {
      put(m.id, { ...cur, open: true });
    } else {
      run(m, cur?.lang ?? defaultLang);
    }
  };

  const pick = (m: ChatMessage, lang: string) => run(m, lang);
  const retry = (m: ChatMessage) => run(m, latest.current[m.id]?.lang ?? defaultLang);

  return { entries, toggle, pick, retry };
}
