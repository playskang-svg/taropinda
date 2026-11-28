// 선생님 인사 음성: 버튼을 눌러야 나온다. 다시 누르면 멈춘다.
let audio;
for (const b of document.querySelectorAll('[data-hello]')) {
  const label = b.textContent;
  b.addEventListener('click', () => {
    if (audio && !audio.paused) { audio.pause(); b.textContent = label; return; }
    audio = audio || new Audio(b.dataset.hello);
    audio.currentTime = 0;
    audio.onended = () => { b.textContent = label; };
    audio.play().then(() => { b.textContent = '■ 멈추기'; }).catch(() => { b.textContent = label; });
  });
}
