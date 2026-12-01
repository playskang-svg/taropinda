// 선생님 인사 음성 재생기. 버튼을 눌러야만 나오고(누르기 전에는 파일도 받지 않는다), 한 번에 하나만 나온다.
// onChange(true) 는 나오기 시작했을 때, onChange(false) 는 멈췄거나 끝났거나 재생이 막혔을 때 불린다.
export function createHello({ make = src => new Audio(src) } = {}) {
  let audio = null, src = '', onChange = null, seq = 0;

  function stop() {
    seq++; // 아직 시작 중인 재생이 뒤늦게 "나오는 중"으로 알리지 않게
    if (!audio) return;
    audio.pause();
    const cb = onChange;
    audio = null; src = ''; onChange = null;
    cb?.(false);
  }

  return {
    stop,
    // 같은 음성을 다시 누르면 멈추고, 다른 음성을 누르면 앞의 것을 멈춘 뒤 새로 튼다
    toggle(url, cb) {
      const same = audio && src === url;
      stop();
      if (same) return;
      const a = make(url), my = seq;
      audio = a; src = url; onChange = cb;
      const done = () => {
        if (my !== seq) return;
        audio = null; src = ''; onChange = null;
        cb?.(false);
      };
      a.onended = done;
      a.play().then(() => { if (my === seq) cb?.(true); }, done);
    },
  };
}
