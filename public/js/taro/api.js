// 서버 뽑기 API. 실패하면 던지고, 의식 화면은 로컬 섞기로 이어 간다(정적 미리보기도 이 길).
async function post(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${path} ${r.status}`);
  return r.json();
}

export const httpApi = {
  start: (genre, question) => post('/api/draw', { genre, question }),
  picks: async (id, picks) => (await post(`/api/draw/${encodeURIComponent(id)}/picks`, { picks })).reading,
  owner: async () => {
    try { const r = await fetch('/api/auth/me'); return r.ok ? !!(await r.json()).owner : false; } catch { return false; }
  },
};
