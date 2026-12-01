// 선생님 인사 음성 재생기. 버튼을 눌러야만 나오고(누르기 전에는 파일도 받지 않는다), 한 번에 하나만 나온다.
// onChange(true) 는 누른 즉시, onChange(false) 는 멈췄거나 끝났거나 재생이 막혔을 때 한 번 불린다.
export function createHello({ make = src => new Audio(src) } = {}) {
  let audio = null, src = '', onChange = null, seq = 0;

  function stop() {
    seq++; // 앞 음성의 뒤늦은 신호(끝·멈춤·오류)가 아무것도 바꾸지 않게
    if (!audio) return;
    const a = audio, cb = onChange;
    audio = null; src = ''; onChange = null;
    a.onended = a.onpause = a.onerror = null;
    a.pause();
    // 파일을 놓아준다: 멈춘 음성이 미디어 키·알림창으로 다시 나오지 않고, 받던 중이면 그만 받는다
    a.removeAttribute('src');
    a.load();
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
      // 누른 즉시 "나오는 중"으로 알린다: 파일을 받는 동안 다시 누르면 멈춤으로 읽혀야 한다
      cb?.(true);
      // 다 나왔을 때, 브라우저가 스스로 멈췄을 때(알림창·이어폰 버튼), 오류, 재생 거부 모두 같은 정리
      const done = () => { if (my === seq) stop(); };
      a.onended = a.onpause = a.onerror = done;
      a.play().catch(done);
    },
  };
}
