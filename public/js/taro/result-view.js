// 무료 풀이 결과 판(HTML 문자열). 의식 화면이 카드를 다 뒤집은 뒤 아래에 띄운다.
import { paidTitles } from './genres.js';
import { crossHtml } from './family.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const won = n => `${Number(n).toLocaleString('ko-KR')}원`;
const LEAN = { yes: '예 쪽으로 기울어요', no: '아니오 쪽으로 기울어요', wait: '조금 더 지켜보세요' };

export function resultHtml({ reading, genre, plan, owner, drawId, question = '' }) {
  const again = '<button type="button" class="again">다시 뽑기</button>';
  if (!reading) return `<div class="r-empty"><p>풀이는 잠시 뒤 다시 열어 주세요.</p>${again}</div>`;
  const cards = reading.cards.map(c => `<li class="r-card">
  <div class="r-head"><b>${esc(c.ko)}</b><span class="${c.reversed ? 'rev' : ''}">${esc(c.roleLabel)} · ${c.reversed ? '역방향' : '정방향'}</span></div>
  <ul class="r-kw">${c.keywords.map(k => `<li>${esc(k)}</li>`).join('')}</ul>
  <p>${esc(c.line)}</p></li>`).join('');
  // 예·아니오로 답하기 어려운 물음이면 기울기 앞에 가볍게 보라는 안내(note)가 온다
  const yesno = reading.yesno ? `${reading.yesno.note ? `<p class="r-soft">${esc(reading.yesno.note)}</p>` : ''}<p class="r-lean r-${esc(reading.yesno.lean)}"><b>${LEAN[reading.yesno.lean] || ''}</b> ${esc(reading.yesno.line)}</p>` : '';
  // 유료 장르: 선생님 목차는 보이고 본문은 흐리게 가린 미리보기 + 결제 버튼(서버 뽑기 id 가 있을 때만).
  // 위기 표현으로 돌봄 문장을 보일 때(reading.care)는 유료 풀이를 권하지 않는다
  const paid = plan && drawId && !reading.care ? `<div class="r-lock" aria-hidden="true"><ol>${paidTitles(genre).map(t => `<li><b>${esc(t)}</b><span>카드와 질문에 맞춘 ${esc(genre.teacher)} 선생님의 자세한 풀이가 이어져요.</span></li>`).join('')}</ol></div>
  <button type="button" class="paid" data-order="${esc(drawId)}">${esc(genre.teacher)} 선생님 상세 풀이 열기 ${won(plan.price)}</button>
  <p class="r-note" data-pay-msg role="status"></p>` : '';
  const preview = owner && drawId ? `<a class="r-preview" href="/reading/${encodeURIComponent(drawId)}/preview" target="_blank" rel="noopener">상세 풀이 미리보기(운영자)</a>` : '';
  // 적은 고민을 풀이 위에 다시 보여 준다
  const q = String(question).trim();
  return `<h2 class="r-title">${esc(genre.label)} 풀이</h2>
${q ? `<p class="r-q">${esc(q)}</p>` : ''}${yesno}<p class="r-sum">${esc(reading.summary)}</p>
<ol class="r-cards">${cards}</ol>
${paid}${preview}${reading.care ? '' : crossHtml(genre.id)}${again}`;
}
