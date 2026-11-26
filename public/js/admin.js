// 관리자 화면: /api/admin/stats를 30초마다 다시 읽는다. 로그인 안 됐으면 비밀번호 폼
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var PLAN = { t3: '3장', t5: '5장', celtic: '켈틱 크로스', pack3: '3개 묶음' };
  var STATE = { paid: '결제', pending: '대기', canceled: '취소' };
  var won = function (n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; };
  var time = function (s) { return s ? new Date(s).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var rows = function (list, cols, empty) {
    if (!list.length) return '<tr><td colspan="' + cols + '" class="muted">' + empty + '</td></tr>';
    return list.join('');
  };

  function render(s) {
    $('today').textContent = s.orders.today.count + '건 · ' + won(s.orders.today.sum);
    $('d7').textContent = s.orders.d7.count + '건 · ' + won(s.orders.d7.sum);
    $('orders').innerHTML = rows(s.orders.recent.map(function (o) {
      return '<tr class="' + (o.test ? 'test' : '') + '"><td>' + time(o.created_at) + '</td><td>' + esc(PLAN[o.plan_id] || o.plan_id) + '</td><td class="' + esc(o.state) + '">' + esc(STATE[o.state] || o.state) + (o.test ? ' (테스트)' : '') + '</td><td>' + won(o.price) + '</td><td>' + esc(o.id) + '</td></tr>';
    }), 5, '아직 주문이 없습니다.');
    $('traffic').innerHTML = rows(s.traffic.bySrc.map(function (t) {
      return '<tr><td>' + esc(t.src) + '</td><td>' + t.n + '</td></tr>';
    }), 2, '아직 방문 기록이 없습니다.');
    $('logins').innerHTML = rows(s.logins.map(function (l) {
      return '<tr><td>' + time(l.at) + '</td><td>' + esc(l.name || '-') + '</td><td>' + esc(l.provider) + '</td><td>' + esc(l.country || '') + '</td></tr>';
    }), 4, '아직 로그인 기록이 없습니다.');
    $('at').textContent = time(new Date().toISOString()) + ' 기준';
  }

  function load() {
    fetch('/api/admin/stats', { credentials: 'same-origin' }).then(function (r) {
      if (r.status === 401) { $('view').hidden = true; $('login').hidden = false; return null; }
      return r.json();
    }).then(function (s) {
      if (!s) return;
      $('login').hidden = true; $('view').hidden = false;
      render(s);
    }).catch(function () { $('at').textContent = '불러오지 못했습니다. 잠시 뒤 다시 시도합니다.'; });
  }

  $('login').addEventListener('submit', function (e) {
    e.preventDefault();
    $('err').textContent = '';
    fetch('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: $('pw').value }) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) { if (x.ok) { $('pw').value = ''; load(); } else $('err').textContent = x.j.error || '들어가지 못했습니다.'; });
  });

  load();
  setInterval(function () { if (!document.hidden && !$('view').hidden) load(); }, 30000);
})();
