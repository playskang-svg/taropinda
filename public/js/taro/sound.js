// 의식 화면 소리: 잔잔하고 묘한 배경음(합성) + 효과음 + 끄기 기억.
// 음원 파일 없이 Web Audio로 만든다(라이선스 걱정 없음). 사용자가 "카드 섞기"를 눌러야 start()가 불린다.

const KEY = 'taro_sound_muted';
const MUSIC_LEVEL = 0.12;
// 두 화음을 천천히 오간다(A단조9 ↔ F장7 느낌).
const CHORDS = [[110, 164.81, 261.63, 392], [87.31, 130.81, 220, 329.63]];
const BOWLS = [523.25, 587.33, 659.25, 783.99, 880];

function readMuted(storage) {
  try { return storage.getItem(KEY) === '1'; } catch { return false; }
}

export function createSound({ storage = globalThis.localStorage, makeCtx = () => new AudioContext() } = {}) {
  let ctx = null, out, music, sfxBus, noise, timers = [], playing = false, muted = readMuted(storage);

  const now = () => ctx.currentTime;
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  function env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  function tone(f, t, peak, attack, decay, dest, type = 'sine') {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    env(g, t, peak, attack, decay);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + attack + decay + 0.05);
    return o;
  }

  function burst(t, dur, freq, q, peak, type = 'bandpass') {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    env(g, t, peak, 0.005, dur);
    src.connect(f); f.connect(g); g.connect(sfxBus); src.start(t); src.stop(t + dur + 0.05);
    return f;
  }

  function pad(chord, t, len) {
    const lp = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 900;
    lfo.frequency.value = 0.07; lg.gain.value = 350; lfo.connect(lg); lg.connect(lp.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.18, t + 3);
    g.gain.setValueAtTime(0.18, t + len - 3);
    g.gain.linearRampToValueAtTime(0.0001, t + len);
    lp.connect(g); g.connect(music);
    const oscs = chord.flatMap(f => ['sine', 'triangle'].map((type, k) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * (k ? 1.003 : 1); o.connect(lp); return o;
    }));
    [...oscs, lfo].forEach(o => { o.start(t); o.stop(t + len + 0.1); });
  }

  function bowl(t, f, peak) {
    [[1, 1], [2.76, 0.35], [5.4, 0.12]].forEach(([m, a]) => tone(f * m, t, peak * a, 0.02, 6, music));
  }

  function loopPad(i = 0) {
    pad(CHORDS[i % 2], now() + 0.05, 10);
    later(() => loopPad(i + 1), 8000);
  }

  function loopBowl() {
    bowl(now() + 0.05, BOWLS[Math.floor(Math.random() * BOWLS.length)], 0.12);
    later(loopBowl, 4000 + Math.random() * 5000);
  }

  const SFX = {
    shuffle: t => { for (let i = 0; i < 8; i++) burst(t + i * 0.2 + Math.random() * 0.05, 0.08, 2800, 0.8, 0.25); },
    spread: t => { const f = burst(t, 0.6, 800, 0.7, 0.18, 'highpass'); f.frequency.exponentialRampToValueAtTime(5000, t + 0.6); },
    pick: t => { const o = tone(880, t, 0.15, 0.005, 0.15, sfxBus); o.frequency.exponentialRampToValueAtTime(660, t + 0.12); },
    flip: t => { tone(1318.5, t, 0.12, 0.005, 1.2, sfxBus); tone(2637, t, 0.04, 0.005, 0.8, sfxBus); },
    major: t => { tone(196, t, 0.2, 0.01, 3, sfxBus); tone(392, t, 0.1, 0.01, 2.5, sfxBus); tone(1568, t + 0.05, 0.05, 0.3, 2, sfxBus); },
  };

  const api = {
    get muted() { return muted; },
    setMuted(b) {
      muted = !!b;
      try { storage.setItem(KEY, muted ? '1' : '0'); } catch { /* 저장 막힌 브라우저: 이번 방문에만 적용 */ }
      if (ctx) out.gain.setTargetAtTime(muted ? 0 : 1, now(), 0.05);
    },
    // 처음엔 소리 장치를 만들고, 그 뒤로는(다시 뽑기·앱 복귀) 깨우고 멈춘 음악을 다시 튼다.
    async start() {
      if (muted) return;
      if (!ctx) {
        ctx = makeCtx();
        out = ctx.createGain(); out.connect(ctx.destination);
        sfxBus = ctx.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(out);
        music = ctx.createGain(); music.connect(out);
        const echo = ctx.createDelay(1), fb = ctx.createGain();
        echo.delayTime.value = 0.42; fb.gain.value = 0.35;
        music.connect(echo); echo.connect(fb); fb.connect(echo); echo.connect(out);
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      await ctx.resume();
      if (playing) return;
      playing = true;
      music.gain.cancelScheduledValues(now());
      music.gain.setValueAtTime(0.0001, now());
      music.gain.linearRampToValueAtTime(MUSIC_LEVEL, now() + 3);
      loopPad();
      later(loopBowl, 1500);
    },
    get playing() { return playing; },
    fadeOut(ms = 2500) {
      if (!ctx || !playing) return;
      playing = false;
      timers.forEach(clearTimeout); timers = [];  // 새 음은 더 만들지 않고, 울리던 음은 페이드로 사라진다
      music.gain.cancelScheduledValues(now());
      music.gain.setValueAtTime(music.gain.value, now());
      music.gain.linearRampToValueAtTime(0.0001, now() + ms / 1000);
    },
    // 반복 타이머 정리(페이지를 떠날 때·테스트 종료 시)
    stop() { timers.forEach(clearTimeout); timers = []; playing = false; },
    sfx(name) {
      if (muted || !ctx || !SFX[name]) return;
      SFX[name](now() + 0.01);
    },
  };
  return api;
}
