// Test double for expo-audio: no native module in Jest. Tests steer it through `audioMock`.
export const audioMock = {
  permission: { granted: true, canAskAgain: true, status: 'granted' } as { granted: boolean; canAskAgain: boolean; status: string },
  recordings: [] as string[],
  recorder: {
    uri: null as string | null,
    metering: -20 as number | undefined,
    prepared: 0,
    started: 0,
    stopped: 0,
  },
  players: [] as MockPlayer[],
  reset() {
    this.permission = { granted: true, canAskAgain: true, status: 'granted' };
    this.recorder = { uri: null, metering: -20, prepared: 0, started: 0, stopped: 0 };
    this.players = [];
  },
};

class MockPlayer {
  currentTime = 0;
  playing = false;
  rate = 1;
  source: unknown = null;
  seeks: number[] = [];
  listeners: Record<string, (s: unknown) => void> = {};
  play() {
    this.playing = true;
  }
  pause() {
    this.playing = false;
  }
  replace(s: unknown) {
    this.source = s;
    this.currentTime = 0;
  }
  async seekTo(sec: number) {
    this.seeks.push(sec);
    this.currentTime = sec;
  }
  setPlaybackRate(r: number) {
    this.rate = r;
  }
  addListener(name: string, fn: (s: unknown) => void) {
    this.listeners[name] = fn;
    return { remove() {} };
  }
}
export type { MockPlayer };

export const createAudioPlayer = () => {
  const p = new MockPlayer();
  audioMock.players.push(p);
  return p;
};

const recorderObj = {
  get uri() {
    return audioMock.recorder.uri;
  },
  async prepareToRecordAsync() {
    audioMock.recorder.prepared++;
  },
  record() {
    audioMock.recorder.started++;
  },
  async stop() {
    audioMock.recorder.stopped++;
    audioMock.recorder.uri = `file:///rec-${audioMock.recorder.stopped}.m4a`;
  },
  getStatus: () => ({ metering: audioMock.recorder.metering }),
};
export const useAudioRecorder = () => recorderObj;

export const getRecordingPermissionsAsync = async () => audioMock.permission;
export const requestRecordingPermissionsAsync = async () => {
  audioMock.permission = { granted: true, canAskAgain: true, status: 'granted' };
  return audioMock.permission;
};
export const setAudioModeAsync = async () => {};
export const IOSOutputFormat = { MPEG4AAC: 'aac ' };
export const AudioQuality = { MEDIUM: 64 };
