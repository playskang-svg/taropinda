// 서버 뽑기 API. 실패하거나 응답이 늦으면 던지고, 의식 화면은 로컬 섞기로 이어 간다(정적 미리보기도 이 길).
export function createApi({ timeoutMs = 6000, search = typeof location !== 'undefined' ? location.search : '' } = {}) {
  // 테스트 결제 키(?test=)는 페이지 주소에서 그대로 넘긴다
  const testKey = new URLSearchParams(search).get('test');
  const testQ = testKey ? `?test=${encodeURIComponent(testKey)}` : '';
  async function post(path, body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || `${path} ${r.status}`);
      return await r.json();
    } finally { clearTimeout(timer); }
  }
  return {
    start: (genre, question) => post('/api/draw', { genre, question }),
    order: drawId => post(`/api/order${testQ}`, { drawId }),
    mockpay: (id, key) => post(`/api/order/${encodeURIComponent(id)}/mockpay?k=${encodeURIComponent(key)}`, {}),
    picks: async (id, picks) => (await post(`/api/draw/${encodeURIComponent(id)}/picks`, { picks })).reading,
    owner: async () => {
      try { const r = await fetch('/api/auth/me'); return r.ok ? !!(await r.json()).owner : false; } catch { return false; }
    },
  };
}

export const httpApi = createApi();
