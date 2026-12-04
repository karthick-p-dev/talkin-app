import type { WebRtcApi } from './rtc';

// Web and Jest have no native WebRTC module. The phone build uses nativeRtc.native.ts.
export const nativeRtc = (): WebRtcApi | null => null;
