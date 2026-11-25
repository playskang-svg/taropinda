// 테스트 전용 가짜 AudioContext·저장소. 호출 횟수만 기록한다.
const param = (v = 0) => ({
  value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
  setTargetAtTime() {}, cancelScheduledValues() {},
});
const node = extra => ({ connect() {}, disconnect() {}, start() {}, stop() {}, ...extra });

export function fakeCtx() {
  const calls = { resume: 0, nodes: 0 };
  const mk = extra => { calls.nodes++; return node(extra); };
  return {
    calls, state: 'suspended', currentTime: 0, sampleRate: 44100, destination: node(),
    resume() { calls.resume++; this.state = 'running'; return Promise.resolve(); },
    createOscillator: () => mk({ type: 'sine', frequency: param(440), detune: param() }),
    createGain: () => mk({ gain: param(1) }),
    createBiquadFilter: () => mk({ type: 'lowpass', frequency: param(350), Q: param(1) }),
    createDelay: () => mk({ delayTime: param() }),
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
    createBufferSource: () => mk({ buffer: null, loop: false, playbackRate: param(1) }),
  };
}

export function fakeStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}
