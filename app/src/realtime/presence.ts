import { useEffect, useMemo, useState } from 'react';
import { ApiClient } from '../api/client';

export const PRESENCE_REFRESH_MS = 30000;

type Listener = (userId: number, online: boolean) => void;
const listeners = new Set<Listener>();

// MainTabs owns the app socket and feeds its presence events here, so every screen sees them.
export function publishPresence(userId: number, online: boolean) {
  listeners.forEach((l) => l(userId, online));
}

export const bulkPresence = (api: ApiClient, ids: number[]) =>
  api.get<Record<string, boolean>>(`/api/users/presence?ids=${ids.join(',')}`);

// One bulk call per refresh (the server accepts 100 ids), repeated every 30 s, patched live by socket events.
export function usePresence(api: ApiClient, rawIds: (number | null | undefined)[]): (id?: number | null) => boolean {
  const ids = useMemo(() => [...new Set(rawIds.filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b).slice(0, 100), [rawIds.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = ids.join(',');
  const [online, setOnline] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (!ids.length) return;
    let live = true;
    const load = () =>
      bulkPresence(api, ids).then(
        (r) => {
          if (!live || !r || typeof r !== 'object' || Array.isArray(r)) return;
          setOnline((prev) => {
            const next = { ...prev };
            for (const id of ids) next[id] = r[String(id)] === true;
            return next;
          });
        },
        () => {},
      );
    void load();
    const t = setInterval(load, PRESENCE_REFRESH_MS);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [api, key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const l: Listener = (id, on) => setOnline((prev) => (prev[id] === on ? prev : { ...prev, [id]: on }));
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);

  return (id) => (id != null && online[id]) === true;
}

const messageListeners = new Set<() => void>();
export const publishNewMessage = () => messageListeners.forEach((l) => l());
export function onNewMessage(fn: () => void) {
  messageListeners.add(fn);
  return () => {
    messageListeners.delete(fn);
  };
}
