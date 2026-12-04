import { createContext, ReactNode, useContext, useSyncExternalStore } from 'react';
import { CallController, CallState } from './callController';

const Ctx = createContext<CallController | null>(null);

export function CallsProvider({ controller, children }: { controller: CallController; children: ReactNode }) {
  return <Ctx.Provider value={controller}>{children}</Ctx.Provider>;
}

const noop = () => () => {};
const none: CallState = {
  phase: 'idle', callId: null, conversationId: null, otherId: null, name: '', avatar: null, incoming: false,
  answeredAt: null, muted: false, speaker: false, weak: false, minimized: false, endText: null,
};

// Screens outside MainTabs (and tests that mount one alone) get no controller and an idle state.
export function useCalls(): { controller: CallController | null; state: CallState } {
  const controller = useContext(Ctx);
  const state = useSyncExternalStore(controller ? controller.subscribe : noop, controller ? controller.getState : () => none);
  return { controller, state };
}
