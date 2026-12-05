import { ApiClient, ApiError } from '../../api/client';
import { t } from '../../i18n';
import { ChatSocketEvent } from '../../realtime/socket';
import { IceServer, LinkState, MicError, MicHandle, PeerHandle, Rtc, Sdp } from './rtc';
import { startTone, playEndTone, Tone } from './tones';

export type Phase = 'idle' | 'calling' | 'incoming' | 'connecting' | 'active' | 'ended' | 'failed' | 'nomic';

export interface CallState {
  phase: Phase;
  callId: number | null;
  conversationId: number | null;
  otherId: number | null;
  name: string;
  avatar: { initials: string; color: string } | null;
  incoming: boolean;
  answeredAt: string | null;
  muted: boolean;
  speaker: boolean;
  weak: boolean;
  minimized: boolean;
  endText: string | null;
}

export const CONNECT_TIMEOUT_MS = 15000;
export const WEAK_AFTER_MS = 3000;
export const END_TEXT_MS = 2000;

const IDLE: CallState = {
  phase: 'idle',
  callId: null,
  conversationId: null,
  otherId: null,
  name: '',
  avatar: null,
  incoming: false,
  answeredAt: null,
  muted: false,
  speaker: false,
  weak: false,
  minimized: false,
  endText: null,
};

interface Deps {
  api: ApiClient;
  rtc: Rtc;
  send: (destination: string, body: unknown) => boolean;
  tone?: (t: Tone) => () => void;
  endTone?: () => void;
}

interface ServerCall {
  callId: number;
  conversationId: number;
  state: string;
  callerId: number;
  calleeId: number;
  answeredAt?: string | null;
  otherUser?: { id: number; displayName: string; avatar?: { initials: string; color: string } | null } | null;
  iceServers?: IceServer[];
}

const errCode = (e: unknown) => (e instanceof ApiError ? String((e.body as { code?: string } | undefined)?.code ?? '') : '');

const initialsOf = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');

export class CallController {
  private state: CallState = IDLE;
  private listeners = new Set<() => void>();
  private mic: MicHandle | null = null;
  private peer: PeerHandle | null = null;
  private iceServers: IceServer[] = [];
  private remoteSet = false;
  private iceBuf: unknown[] = [];
  private early: { kind: string; data: unknown }[] = [];
  private chain: Promise<unknown> = Promise.resolve();
  private stopTone: (() => void) | null = null;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private weakTimer: ReturnType<typeof setTimeout> | null = null;
  private closeTimer: ReturnType<typeof setTimeout> | null = null;
  private link: LinkState = 'connecting';
  private run = 0;
  private finished = new Set<number>();

  constructor(private d: Deps) {}

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getState = () => this.state;

  private set(patch: Partial<CallState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  get busy() {
    return this.state.phase !== 'idle' && this.state.phase !== 'ended';
  }

  private tone(t: Tone) {
    this.stopTone?.();
    this.stopTone = (this.d.tone ?? startTone)(t);
  }
  private silence() {
    this.stopTone?.();
    this.stopTone = null;
  }

  async start(userId: number, name: string, avatar: CallState['avatar'] = null) {
    if (this.busy) return;
    const run = ++this.run;
    this.clearCloseTimer();
    this.set({ ...IDLE, phase: 'calling', otherId: userId, name, avatar });
    try {
      this.mic = await this.d.rtc.getMic();
    } catch (e) {
      if (run !== this.run) return;
      if (e instanceof MicError) return this.set({ phase: 'nomic' });
      return this.close(t('calls.micUnavailable'));
    }
    if (run !== this.run) return this.mic?.stop();
    this.tone('ringback');
    let res: { callId: number; conversationId: number; iceServers?: IceServer[] };
    try {
      res = await this.d.api.post('/api/calls', { userId });
    } catch (e) {
      if (run !== this.run) return;
      const code = errCode(e);
      return this.close(code === 'CALLEE_BUSY' ? t('calls.busy') : code === 'NOT_MUTUAL' ? t('calls.followToCall') : code === 'BLOCKED' ? t('calls.cantCall') : code === 'BUSY' ? t('calls.alreadyInCall') : t('calls.couldntCall'));
    }
    this.iceServers = res.iceServers ?? [];
    if (run !== this.run) {
      this.d.api.post(`/api/calls/${res.callId}/cancel`).catch(() => {});
      return;
    }
    this.set({ callId: res.callId, conversationId: res.conversationId });
  }

  async accept() {
    const s = this.state;
    if (s.phase !== 'incoming' || s.callId == null) return;
    const run = this.run;
    const id = s.callId;
    this.silence();
    try {
      this.mic = await this.d.rtc.getMic();
    } catch (e) {
      if (run !== this.run) return;
      if (e instanceof MicError) return this.set({ phase: 'nomic' });
      return this.hangup();
    }
    this.set({ phase: 'connecting' });
    try {
      const v = await this.d.api.post<ServerCall>(`/api/calls/${id}/accept`);
      if (run !== this.run) return;
      const full = await this.d.api.get<ServerCall | undefined>('/api/calls/active');
      if (run !== this.run) return;
      this.iceServers = full?.iceServers ?? [];
      this.set({ answeredAt: v?.answeredAt ?? full?.answeredAt ?? new Date().toISOString() });
    } catch {
      if (run === this.run) this.close(t('calls.ended'));
      return;
    }
    this.openPeer();
    this.armConnectTimer();
  }

  // The one button that ends a call in any phase: cancel, decline or end, whichever fits.
  hangup() {
    const s = this.state;
    if (s.phase === 'idle' || s.phase === 'ended') return;
    const id = s.callId;
    if (id != null) {
      const path = s.phase === 'calling' ? 'cancel' : s.phase === 'incoming' || s.phase === 'nomic' ? (s.incoming ? 'decline' : 'cancel') : 'end';
      this.d.api.post(`/api/calls/${id}/${path}`).catch(() => {});
      this.finished.add(id);
    }
    this.close(null);
  }

  mute() {
    const muted = !this.state.muted;
    this.mic?.setMuted(muted);
    this.set({ muted });
  }

  speaker() {
    const speaker = !this.state.speaker;
    this.d.rtc.setSpeaker(speaker);
    this.set({ speaker });
  }

  minimize(minimized: boolean) {
    if (this.state.phase === 'idle') return;
    this.set({ minimized });
  }

  retry() {
    const { otherId, name, avatar } = this.state;
    this.close(null);
    if (otherId != null) void this.start(otherId, name, avatar);
  }

  dismiss() {
    if (this.state.phase === 'nomic' && this.state.incoming) return this.hangup();
    this.close(null);
  }

  handleEvent(e: ChatSocketEvent) {
    const data = (e.data ?? {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    if (e.type === 'call.incoming') return this.onIncoming(data);
    const id = Number(data.callId);
    if (e.type === 'call.state') return this.onState(id, data);
    if (e.type === 'call.signal' && id === this.state.callId) this.onSignal(String(data.kind), data.data);
  }

  private onIncoming(data: Record<string, any>) { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (this.busy) return;
    const id = Number(data.callId);
    if (this.finished.has(id)) return;
    const c = data.caller ?? {};
    const name = String(c.displayName ?? t('common.unknown'));
    this.run++;
    this.clearCloseTimer();
    this.set({ ...IDLE, phase: 'incoming', callId: id, conversationId: data.conversationId ?? null, otherId: c.id ?? null, name, avatar: c.avatar ?? { initials: initialsOf(name), color: '#7986cb' }, incoming: true });
    this.tone('ringtone');
  }

  private onState(id: number, data: Record<string, any>) { // eslint-disable-line @typescript-eslint/no-explicit-any
    const s = this.state;
    if (id !== s.callId || s.phase === 'idle' || s.phase === 'ended' || s.phase === 'failed') return;
    if (data.state === 'ACTIVE') {
      if (s.incoming || s.phase !== 'calling') return;
      this.silence();
      this.set({ phase: 'connecting', answeredAt: data.answeredAt ?? new Date().toISOString() });
      this.openPeer();
      this.armConnectTimer();
      void this.makeOffer();
      return;
    }
    if (data.state !== 'ENDED') return;
    this.finished.add(id);
    const reason = String(data.endReason ?? '');
    if (reason === 'failed' && s.phase !== 'incoming') {
      this.teardown();
      this.d.endTone?.() ?? playEndTone();
      return this.set({ phase: 'failed', minimized: false });
    }
    const text = s.incoming ? null : reason === 'declined' ? t('calls.declined') : reason === 'no_answer' ? t('calls.noAnswer') : reason === 'busy' ? t('calls.busy') : null;
    this.close(text);
  }

  private onSignal(kind: string, data: unknown) {
    if (!this.peer) {
      this.early.push({ kind, data });
      return;
    }
    this.apply(kind, data);
  }

  private apply(kind: string, data: unknown) {
    const peer = this.peer;
    if (!peer) return;
    this.chain = this.chain
      .then(async () => {
        if (peer !== this.peer) return;
        if (kind === 'offer') {
          const answer = await peer.handleOffer(data as Sdp);
          this.remoteSet = true;
          this.signal('answer', answer);
          await this.flushIce(peer);
        } else if (kind === 'answer') {
          await peer.handleAnswer(data as Sdp);
          this.remoteSet = true;
          await this.flushIce(peer);
        } else if (kind === 'ice') {
          if (this.remoteSet) await peer.addIce(data);
          else this.iceBuf.push(data);
        }
      })
      .catch(() => {});
  }

  private async flushIce(peer: PeerHandle) {
    const buf = this.iceBuf;
    this.iceBuf = [];
    for (const c of buf) await peer.addIce(c).catch(() => {});
  }

  private signal(kind: string, data: unknown) {
    const id = this.state.callId;
    if (id != null) this.d.send('/app/call.signal', { callId: id, kind, data });
  }

  private openPeer() {
    if (!this.mic || this.peer) return;
    this.remoteSet = false;
    this.iceBuf = [];
    this.link = 'connecting';
    this.peer = this.d.rtc.createPeer(this.iceServers, this.mic, {
      onIce: (c) => this.signal('ice', c),
      onState: (s) => this.onLink(s),
    });
    const early = this.early;
    this.early = [];
    early.forEach((x) => this.apply(x.kind, x.data));
  }

  private async makeOffer() {
    const peer = this.peer;
    if (!peer) return;
    try {
      const offer = await peer.createOffer();
      if (peer === this.peer) this.signal('offer', offer);
    } catch {
      void this.fail();
    }
  }

  private armConnectTimer() {
    this.clearConnectTimer();
    this.connectTimer = setTimeout(() => {
      if (this.link !== 'connected') void this.fail();
    }, CONNECT_TIMEOUT_MS);
  }
  private clearConnectTimer() {
    if (this.connectTimer) clearTimeout(this.connectTimer);
    this.connectTimer = null;
  }

  private onLink(s: LinkState) {
    this.link = s;
    const phase = this.state.phase;
    if (phase !== 'connecting' && phase !== 'active') return;
    if (this.weakTimer) clearTimeout(this.weakTimer);
    this.weakTimer = null;
    if (s === 'connected') {
      this.clearConnectTimer();
      this.set({ phase: 'active', weak: false });
    } else if (s === 'disconnected') {
      this.weakTimer = setTimeout(() => this.set({ weak: true }), WEAK_AFTER_MS);
    } else if (s === 'failed') {
      void this.fail();
    }
  }

  private async fail() {
    const s = this.state;
    if (s.phase !== 'connecting' && s.phase !== 'active') return;
    if (s.callId != null) {
      this.finished.add(s.callId);
      this.d.api.post(`/api/calls/${s.callId}/failed`).catch(() => {});
    }
    this.teardown();
    (this.d.endTone ?? playEndTone)();
    this.set({ phase: 'failed', minimized: false });
  }

  // Server truth wins: after a reload or a socket reconnect, show the ring or drop a call nobody holds.
  async reconcile() {
    let v: ServerCall | undefined;
    try {
      v = await this.d.api.get<ServerCall | undefined>('/api/calls/active');
    } catch {
      return;
    }
    const s = this.state;
    if (!v || !v.callId) {
      if (s.callId != null && (s.phase === 'calling' || s.phase === 'incoming' || s.phase === 'connecting' || s.phase === 'active')) this.close(null);
      return;
    }
    if (s.callId === v.callId) return;
    if (s.phase !== 'idle') return;
    const calleeMe = v.otherUser != null && v.callerId === v.otherUser.id;
    if (calleeMe && v.state === 'RINGING') {
      this.onIncoming({ callId: v.callId, conversationId: v.conversationId, caller: v.otherUser });
      return;
    }
    const path = v.state === 'RINGING' ? (calleeMe ? 'decline' : 'cancel') : 'end';
    this.d.api.post(`/api/calls/${v.callId}/${path}`).catch(() => {});
  }

  private teardown() {
    this.run++;
    this.silence();
    this.clearConnectTimer();
    if (this.weakTimer) clearTimeout(this.weakTimer);
    this.weakTimer = null;
    this.peer?.close();
    this.peer = null;
    this.mic?.stop();
    this.mic = null;
    this.early = [];
    this.iceBuf = [];
    this.remoteSet = false;
    this.chain = Promise.resolve();
  }

  private clearCloseTimer() {
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.closeTimer = null;
  }

  private close(text: string | null) {
    this.clearCloseTimer();
    const was = this.state.phase;
    this.teardown();
    if (was !== 'idle' && was !== 'nomic') (this.d.endTone ?? playEndTone)();
    if (!text) {
      this.set({ ...IDLE });
      return;
    }
    this.set({ phase: 'ended', endText: text, minimized: false });
    this.closeTimer = setTimeout(() => {
      this.closeTimer = null;
      if (this.state.phase === 'ended') this.set({ ...IDLE });
    }, END_TEXT_MS);
  }
}
