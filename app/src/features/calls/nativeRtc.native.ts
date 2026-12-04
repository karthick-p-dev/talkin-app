import type { WebRtcApi } from './rtc';

// Needs a development build: react-native-webrtc is native code that Expo Go does not contain.
export function nativeRtc(): WebRtcApi | null {
  try {
    const w = require('react-native-webrtc');
    let incall: { start(o: object): void; stop(): void; setForceSpeakerphoneOn(on: boolean): void } | null = null;
    try {
      incall = require('react-native-incall-manager').default;
    } catch {
      incall = null;
    }
    return {
      RTCPeerConnection: w.RTCPeerConnection,
      RTCSessionDescription: w.RTCSessionDescription,
      RTCIceCandidate: w.RTCIceCandidate,
      mediaDevices: w.mediaDevices,
      attachRemote: () => {
        incall?.start({ media: 'audio' });
        return () => incall?.stop();
      },
      setSpeaker: (on) => incall?.setForceSpeakerphoneOn(on),
      watchLevel: ({ pc }, cb) => {
        if (!pc) return () => {};
        const timer = setInterval(async () => {
          try {
            const stats = await pc.getStats();
            let level = 0;
            stats.forEach((r: { type?: string; kind?: string; audioLevel?: number }) => {
              if (r.type === 'inbound-rtp' && r.kind === 'audio' && typeof r.audioLevel === 'number') level = Math.max(level, r.audioLevel);
            });
            cb(level);
          } catch {
            // the link is closing
          }
        }, 200);
        return () => clearInterval(timer);
      },
    };
  } catch {
    return null;
  }
}
