import { ApiClient } from '../../../api/client';
import { IceServerInfo, muteMe, nameOfFace, RoomDetail } from '../../../api/rooms';
import { onRoomEvent } from '../../../realtime/roomEvents';
import { LinkState, MicHandle, PeerHandle, Rtc, Sdp } from '../../calls/rtc';

export type LinkStatus = 'connecting' | 'connected' | 'failed';

export interface RoomVoiceState {
  room: RoomDetail | null;
  myId: number | null;
  links: Record<number, LinkStatus>;
  talking: number[];
  muted: boolean;
  locked: boolean;
  micDenied: boolean;
  askingMic: boolean;
  mutedBy: { id: number; name: string } | null;
}

export const CONNECT_TIMEOUT_MS = 15000;
const HOLD_MS = 800;
const LOUD = 0.04;
const EARLY_PER_PERSON = 30;

const EMPTY: RoomVoiceState = {
  room: null, myId: null, links: {}, talking: [], muted: false, locked: false, micDenied: false, askingMic: false, mutedBy: null,
};

interface Deps {
  api: ApiClient;
  rtc: Rtc;
  send: (destination: string, body: unknown) => boolean;
}

interface Link {
  peer: PeerHandle;
  status: LinkStatus;
  remoteSet: boolean;
  localOffer: boolean;
  iceBuf: unknown[];
  chain: Promise<unknown>;
  timer: ReturnType<typeof setTimeout> | null;
}

const isSeat = (role: string | null | undefined) => role === 'HOST' || role === 'COHOST' || role === 'MEMBER';

// One audio mesh per room: one peer connection to every other seated person. Watchers open no links.
export class RoomVoice {
  private state: RoomVoiceState = EMPTY;
  private listeners = new Set<() => void>();
  private roomId: number | null = null;
  private mic: MicHandle | null = null;
  private micStarting: Promise<void> | null = null;
  private stopMicLevel: (() => void) | null = null;
  private links = new Map<number, Link>();
  private early = new Map<number, { kind: string; data: unknown }[]>();
  private hold = new Map<number, ReturnType<typeof setTimeout>>();
  private loud = new Set<number>();
  private gen = 0;
  private unsubscribe: (() => void) | null = null;

  constructor(private d: Deps) {}

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getState = () => this.state;

  private set(patch: Partial<RoomVoiceState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  private publishLinks() {
    const links: Record<number, LinkStatus> = {};
    this.links.forEach((l, id) => (links[id] = l.status));
    this.set({ links });
  }

  get active() {
    return this.roomId != null;
  }

  open(roomId: number) {
    if (this.roomId === roomId) return;
    this.end();
    this.roomId = roomId;
    this.unsubscribe = onRoomEvent((e) => this.handleEvent(e));
  }

  end() {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.roomId = null;
    this.gen++;
    this.closeAll();
    this.stopMic();
    this.early.clear();
    this.state = EMPTY;
    this.listeners.forEach((l) => l());
  }

  sync(room: RoomDetail, myId: number | null) {
    if (this.roomId !== room.id) return;
    const mine = myId == null ? undefined : room.members.find((m) => m.user.userId === myId);
    this.set({ room, myId, muted: mine ? !!mine.muted : this.state.muted, locked: mine ? !!mine.muteLocked : false });
    this.applyMute();
    const seated = room.voice && room.state === 'LIVE' && isSeat(room.myRole);
    if (!seated || myId == null) {
      this.closeAll();
      this.stopMic();
      return;
    }
    const others = room.members.filter((m) => isSeat(m.role) && m.user.userId !== myId);
    const keep = new Set(others.map((m) => m.user.userId));
    [...this.links.keys()].filter((id) => !keep.has(id)).forEach((id) => this.closeLink(id));
    [...this.early.keys()].filter((id) => !keep.has(id)).forEach((id) => this.early.delete(id));
    void this.startMic().then(() => {
      if (!this.mic || this.roomId !== room.id) return;
      for (const m of others) if (!this.links.has(m.user.userId)) this.openLink(m.user.userId, 'auto');
    });
  }

  private applyMute() {
    this.mic?.setMuted(this.state.muted);
  }

  private startMic(): Promise<void> {
    if (this.mic) return Promise.resolve();
    if (this.micStarting) return this.micStarting;
    const gen = this.gen;
    this.set({ askingMic: true });
    this.micStarting = (async () => {
      try {
        const mic = await this.d.rtc.getMic();
        if (gen !== this.gen) return mic.stop();
        this.mic = mic;
        this.set({ micDenied: false });
        this.applyMute();
        this.stopMicLevel = mic.onLevel?.((level) => this.level(this.state.myId, level)) ?? null;
      } catch (e) {
        if (gen !== this.gen) return;
        this.set({ micDenied: true });
        if (!this.state.muted) await this.pushMute(true);
      } finally {
        this.micStarting = null;
        if (gen === this.gen) this.set({ askingMic: false });
      }
    })();
    return this.micStarting;
  }

  private stopMic() {
    this.stopMicLevel?.();
    this.stopMicLevel = null;
    this.mic?.stop();
    this.mic = null;
    this.loud.clear();
    this.hold.forEach((t) => clearTimeout(t));
    this.hold.clear();
    if (this.state.talking.length) this.set({ talking: [] });
  }

  private level(id: number | null, level: number) {
    if (id == null) return;
    const quiet = level < LOUD;
    const muted = id === this.state.myId ? this.state.muted : !!this.state.room?.members.find((m) => m.user.userId === id)?.muted;
    if (!quiet && !muted) {
      const t = this.hold.get(id);
      if (t) clearTimeout(t);
      this.hold.delete(id);
      if (!this.loud.has(id)) {
        this.loud.add(id);
        this.set({ talking: [...this.loud] });
      }
    } else if (this.loud.has(id) && !this.hold.has(id)) {
      this.hold.set(
        id,
        setTimeout(() => {
          this.hold.delete(id);
          this.loud.delete(id);
          this.set({ talking: [...this.loud] });
        }, muted ? 0 : HOLD_MS),
      );
    }
  }

  // ---- links

  private iceServers(): IceServerInfo[] {
    return this.state.room?.iceServers ?? [];
  }

  private offerer(id: number) {
    const room = this.state.room;
    const me = this.state.myId;
    const t = (uid: number | null) => {
      const s = room?.seated?.find((x) => x.userId === uid)?.joinedAt ?? room?.members.find((x) => x.user.userId === uid)?.joinedAt;
      return s ? new Date(s).getTime() : 0;
    };
    const a = t(me);
    const b = t(id);
    return a > b || (a === b && (me ?? 0) > id);
  }

  private signal(to: number, kind: string, data: unknown) {
    if (this.roomId != null) this.d.send('/app/room.signal', { roomId: this.roomId, to, kind, data });
  }

  // 'answer' is for a link rebuilt because of an incoming offer: offering too would cross the two offers.
  private openLink(id: number, mode: 'auto' | 'offer' | 'answer') {
    if (!this.mic || this.links.has(id)) return;
    const link: Link = { peer: null as unknown as PeerHandle, status: 'connecting', remoteSet: false, localOffer: false, iceBuf: [], chain: Promise.resolve(), timer: null };
    try {
      link.peer = this.d.rtc.createPeer(this.iceServers(), this.mic, {
        onIce: (c) => this.signal(id, 'ice', c),
        onState: (s) => this.onLinkState(id, link, s),
        onLevel: (lv) => this.level(id, lv),
      });
    } catch {
      return;
    }
    this.links.set(id, link);
    link.timer = setTimeout(() => this.fail(id, link), CONNECT_TIMEOUT_MS);
    this.publishLinks();
    if (mode === 'offer' || (mode === 'auto' && this.offerer(id))) {
      link.localOffer = true;
      this.queue(link, async () => {
        const offer = await link.peer.createOffer();
        this.signal(id, 'offer', offer);
      });
    }
    const buffered = this.early.get(id);
    if (buffered) {
      this.early.delete(id);
      buffered.forEach((b) => this.onSignal(id, b.kind, b.data));
    }
  }

  private queue(link: Link, fn: () => Promise<unknown>) {
    link.chain = link.chain.then(fn).catch(() => this.fail(this.idOf(link), link));
  }

  private idOf(link: Link) {
    for (const [id, l] of this.links) if (l === link) return id;
    return -1;
  }

  private onLinkState(id: number, link: Link, s: LinkState) {
    if (this.links.get(id) !== link) return;
    if (s === 'connected') {
      if (link.timer) clearTimeout(link.timer);
      link.timer = null;
      link.status = 'connected';
    } else if (s === 'failed') {
      return this.fail(id, link);
    } else if (link.status === 'connected' && s === 'connecting') {
      link.status = 'connecting';
    } else return;
    this.publishLinks();
  }

  private fail(id: number, link: Link) {
    if (this.links.get(id) !== link || link.status === 'failed') return;
    if (link.timer) clearTimeout(link.timer);
    link.timer = null;
    link.status = 'failed';
    this.publishLinks();
  }

  private closeLink(id: number) {
    const link = this.links.get(id);
    if (!link) return;
    if (link.timer) clearTimeout(link.timer);
    link.peer.close();
    this.links.delete(id);
    const t = this.hold.get(id);
    if (t) clearTimeout(t);
    this.hold.delete(id);
    if (this.loud.delete(id)) this.set({ talking: [...this.loud] });
    this.publishLinks();
  }

  private closeAll() {
    [...this.links.keys()].forEach((id) => this.closeLink(id));
  }

  retry(id: number) {
    this.closeLink(id);
    this.openLink(id, 'offer');
  }

  private onSignal(from: number, kind: string, data: unknown) {
    let link = this.links.get(from);
    if (!link) {
      const list = this.early.get(from) ?? [];
      if (list.length < EARLY_PER_PERSON) list.push({ kind, data });
      this.early.set(from, list);
      return;
    }
    if (kind === 'offer') {
      if (link.localOffer && !link.remoteSet && this.offerer(from)) return;
      if (link.remoteSet || link.localOffer) {
        this.closeLink(from);
        this.openLink(from, 'answer');
        link = this.links.get(from);
        if (!link) return;
      }
      const l = link;
      this.queue(l, async () => {
        const answer = await l.peer.handleOffer(data as Sdp);
        l.remoteSet = true;
        this.signal(from, 'answer', answer);
        await this.flushIce(l);
      });
    } else if (kind === 'answer') {
      const l = link;
      this.queue(l, async () => {
        await l.peer.handleAnswer(data as Sdp);
        l.remoteSet = true;
        await this.flushIce(l);
      });
    } else if (kind === 'ice') {
      const l = link;
      if (!l.remoteSet) l.iceBuf.push(data);
      else this.queue(l, () => l.peer.addIce(data).catch(() => {}));
    }
  }

  private async flushIce(link: Link) {
    const buf = link.iceBuf;
    link.iceBuf = [];
    for (const c of buf) await link.peer.addIce(c).catch(() => {});
  }

  // ---- events

  handleEvent(e: { type: string; roomId?: number | null; data?: Record<string, unknown> }) {
    if (this.roomId == null || e.roomId !== this.roomId) return;
    const data = e.data ?? {};
    if (e.type === 'room.signal') {
      this.onSignal(Number(data.from), String(data.kind), data.data);
    } else if (e.type === 'room.member_left') {
      const id = Number(data.userId);
      this.closeLink(id);
      this.early.delete(id);
    } else if (e.type === 'room.mic') {
      this.onMic(Number(data.userId), data.muted === true, data.locked === true, data.byUserId == null ? null : Number(data.byUserId));
    }
  }

  private onMic(userId: number, muted: boolean, locked: boolean, by: number | null) {
    const room = this.state.room;
    const patched = room ? { ...room, members: room.members.map((m) => (m.user.userId === userId ? { ...m, muted, muteLocked: locked } : m)) } : room;
    if (userId !== this.state.myId) return this.set({ room: patched });
    const byFace = by != null && by !== userId ? room?.members.find((m) => m.user.userId === by)?.user : null;
    this.set({ room: patched, muted, locked, mutedBy: muted && byFace ? { id: by as number, name: nameOfFace(byFace) } : null });
    this.applyMute();
  }

  // ---- my mic

  private async pushMute(mute: boolean) {
    if (this.roomId == null) return;
    this.set({ muted: mute });
    this.applyMute();
    try {
      await muteMe(this.d.api, this.roomId, mute);
    } catch {
      // the next room refresh brings the real state back
    }
  }

  async toggleMute() {
    if (this.state.locked) return;
    if (!this.state.muted) return this.pushMute(true);
    if (!this.mic) {
      await this.startMic();
      if (!this.mic) return;
    }
    this.set({ mutedBy: null });
    await this.pushMute(false);
  }

  dismissMutedBy() {
    this.set({ mutedBy: null });
  }

  // Names of the others who are talking now, for the bar under the tabs.
  get talkingNames(): string[] {
    const room = this.state.room;
    return this.state.talking
      .filter((id) => id !== this.state.myId)
      .map((id) => nameOfFace(room?.members.find((m) => m.user.userId === id)?.user));
  }
}
