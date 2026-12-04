import { Platform } from 'react-native';
import { nativeRtc } from './nativeRtc';

export interface IceServer {
  urls: string[];
  username?: string;
  credential?: string;
}

export interface Sdp {
  type: 'offer' | 'answer';
  sdp: string;
}

export type LinkState = 'connecting' | 'connected' | 'disconnected' | 'failed' | 'closed';

export class MicError extends Error {
  constructor(public reason: 'denied' | 'unavailable') {
    super(reason);
  }
}

export interface MicHandle {
  setMuted(muted: boolean): void;
  stop(): void;
  onLevel?(cb: (level: number) => void): () => void;
}

export interface PeerHandlers {
  onIce(candidate: unknown): void;
  onState(state: LinkState): void;
  onLevel?(level: number): void;
}

export interface PeerHandle {
  createOffer(): Promise<Sdp>;
  handleOffer(offer: Sdp): Promise<Sdp>;
  handleAnswer(answer: Sdp): Promise<void>;
  addIce(candidate: unknown): Promise<void>;
  close(): void;
}

// The one place that knows about browser versus phone WebRTC. Everything else uses this shape.
export interface Rtc {
  supportsSpeaker: boolean;
  getMic(): Promise<MicHandle>;
  createPeer(iceServers: IceServer[], mic: MicHandle, h: PeerHandlers): PeerHandle;
  setSpeaker(on: boolean): void;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface WebRtcApi {
  RTCPeerConnection: any;
  RTCSessionDescription?: any;
  RTCIceCandidate?: any;
  mediaDevices: { getUserMedia(c: unknown): Promise<any> };
  attachRemote?(stream: any): () => void;
  setSpeaker?(on: boolean): void;
  // Audio level 0..1 about every 200 ms: web reads the stream, phones read the peer connection stats.
  watchLevel?(src: { stream?: any; pc?: any }, cb: (level: number) => void): () => void;
}

const mapState = (s: string): LinkState =>
  s === 'connected' || s === 'completed' ? 'connected' : s === 'disconnected' ? 'disconnected' : s === 'failed' ? 'failed' : s === 'closed' ? 'closed' : 'connecting';

export function createRtc(api: WebRtcApi, speaker: boolean): Rtc {
  return {
    supportsSpeaker: speaker,
    async getMic() {
      let stream: any;
      try {
        stream = await api.mediaDevices.getUserMedia({ audio: true, video: false });
      } catch (e) {
        const name = (e as { name?: string })?.name ?? '';
        throw new MicError(/NotAllowed|Permission|Security/i.test(name) || /denied|permission/i.test(String((e as Error)?.message)) ? 'denied' : 'unavailable');
      }
      return {
        setMuted: (m) => stream.getAudioTracks().forEach((t: any) => (t.enabled = !m)),
        stop: () => stream.getTracks().forEach((t: any) => t.stop()),
        onLevel: (cb: (level: number) => void) => api.watchLevel?.({ stream }, cb) ?? (() => {}),
        stream,
      } as MicHandle;
    },
    createPeer(iceServers, mic, h) {
      const pc = new api.RTCPeerConnection({ iceServers });
      const stream = (mic as unknown as { stream: any }).stream;
      stream.getTracks().forEach((t: any) => pc.addTrack(t, stream));
      let detach: (() => void) | undefined;
      let stopLevel: (() => void) | undefined;
      pc.ontrack = (e: any) => {
        const remote = e.streams?.[0];
        if (remote && h.onLevel && api.watchLevel && !stopLevel) stopLevel = api.watchLevel({ stream: remote, pc }, h.onLevel);
        if (remote && api.attachRemote) {
          detach?.();
          detach = api.attachRemote(remote);
        }
      };
      pc.onicecandidate = (e: any) => {
        if (e.candidate) h.onIce(typeof e.candidate.toJSON === 'function' ? e.candidate.toJSON() : e.candidate);
      };
      pc.oniceconnectionstatechange = () => h.onState(mapState(pc.iceConnectionState));
      const desc = (d: Sdp) => (api.RTCSessionDescription ? new api.RTCSessionDescription(d) : d);
      return {
        async createOffer() {
          const o = await pc.createOffer();
          await pc.setLocalDescription(o);
          return { type: 'offer', sdp: o.sdp };
        },
        async handleOffer(offer) {
          await pc.setRemoteDescription(desc(offer));
          const a = await pc.createAnswer();
          await pc.setLocalDescription(a);
          return { type: 'answer', sdp: a.sdp };
        },
        async handleAnswer(answer) {
          await pc.setRemoteDescription(desc(answer));
        },
        async addIce(c) {
          await pc.addIceCandidate(api.RTCIceCandidate ? new api.RTCIceCandidate(c) : c);
        },
        close() {
          detach?.();
          stopLevel?.();
          try {
            pc.close();
          } catch {
            // already closed
          }
        },
      };
    },
    setSpeaker: (on) => api.setSpeaker?.(on),
  };
}

function webApi(): WebRtcApi | null {
  const g = globalThis as any;
  if (!g.RTCPeerConnection || !g.navigator?.mediaDevices?.getUserMedia) return null;
  return {
    RTCPeerConnection: g.RTCPeerConnection,
    mediaDevices: g.navigator.mediaDevices,
    watchLevel({ stream }, cb) {
      const Ctx = g.AudioContext ?? g.webkitAudioContext;
      if (!Ctx || !stream) return () => {};
      let ctx: any;
      let analyser: any;
      let buf: Uint8Array | null = null;
      let stopped = false;
      let peak = 0;
      let ticks = 0;
      // Built on the first tick, not at once: a context made before audio flows can read silence for good.
      const timer = setInterval(() => {
        if (stopped) return;
        if (!ctx) {
          try {
            ctx = new Ctx();
            ctx.resume?.();
            analyser = ctx.createAnalyser();
            analyser.fftSize = 512;
            ctx.createMediaStreamSource(stream).connect(analyser);
            buf = new Uint8Array(analyser.fftSize);
          } catch {
            stopped = true;
          }
          return;
        }
        if (ctx.state === 'suspended') ctx.resume?.();
        analyser.getByteTimeDomainData(buf);
        for (let i = 0; i < buf!.length; i++) peak = Math.max(peak, Math.abs(buf![i] - 128));
        if (++ticks < 4) return;
        cb(peak / 128);
        peak = 0;
        ticks = 0;
      }, 50);
      return () => {
        stopped = true;
        clearInterval(timer);
        ctx?.close?.().catch?.(() => {});
      };
    },
    attachRemote(stream) {
      const el = g.document.createElement('audio');
      el.autoplay = true;
      el.srcObject = stream;
      el.setAttribute('data-testid', 'call-remote-audio');
      g.document.body.appendChild(el);
      el.play?.().catch(() => {});
      return () => {
        el.srcObject = null;
        el.remove();
      };
    },
  };
}

const unavailable: Rtc = {
  supportsSpeaker: false,
  getMic: () => Promise.reject(new MicError('unavailable')),
  createPeer: () => {
    throw new MicError('unavailable');
  },
  setSpeaker: () => {},
};

export function defaultRtc(): Rtc {
  if (Platform.OS === 'web') {
    const api = webApi();
    return api ? createRtc(api, false) : unavailable;
  }
  const api = nativeRtc();
  return api ? createRtc(api, true) : unavailable;
}
