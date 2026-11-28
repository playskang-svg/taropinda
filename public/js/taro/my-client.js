// /my 비로그인: 이 기기에 남긴 주문(taro_orders)을 그려 준다. 결제 전 주문이면 풀이 주소가 "결제 확인 중"으로 열린다.
import { genreById } from './genres.js';
import { teacherOfGenre } from './teachers.js';

const box = document.querySelector('[data-local-orders]');
let list = [];
try { list = JSON.parse(localStorage.getItem('taro_orders') || '[]'); } catch {}
list = Array.isArray(list) ? list.filter(o => /^T[A-Za-z0-9]{21}$/.test(o?.id || '') && typeof o.key === 'string') : [];
if (box && list.length) {
  const ul = box.querySelector('ul');
  for (const o of list) {
    const g = genreById(o.genre), t = g && teacherOfGenre(g.id);
    const a = document.createElement('a');
    a.className = 'my-item';
    a.href = `/reading/${o.id}?k=${encodeURIComponent(o.key)}`;
    const b = document.createElement('b'), s = document.createElement('span'), em = document.createElement('em');
    b.textContent = g ? `${g.label} 풀이` : '타로 풀이';
    s.textContent = `${t ? `${t.name} 선생님 · ` : ''}${new Date(o.at || 0).toLocaleDateString('ko-KR')}`;
    em.textContent = '다시 보기 →';
    a.append(b, s, em);
    const li = document.createElement('li');
    li.append(a);
    ul.append(li);
  }
  box.hidden = false;
}
