// 부채꼴 배치. 좌표는 카드 중심(px), rot은 도(deg).
// 세로 화면: 화면 아래 큰 원의 윗부분에 걸친 아치, offset(도)로 돌려 약 26장만 보인다.
// 가로 화면: 한 줄 얕은 아치로 78장을 모두 보여 준다.

export function cardSize(viewW, viewH) {
  const w = Math.min(110, viewW * 0.21, viewH * 0.2);
  return { w, h: w * 1.5 };
}

const PORTRAIT_VISIBLE = 26;
const MARGIN = 8;

export function fanLayout({ count, viewW, viewH, offset = 0 }) {
  const { w, h } = cardSize(viewW, viewH);
  const r = Math.hypot(w, h) / 2; // 회전해도 들어가는 반경
  const cx = viewW / 2;

  if (viewW < viewH) {
    const R = viewW * 1.1;
    const alpha = Math.asin((viewW / 2 - r - MARGIN) / R); // 보이는 반각(rad)
    const step = (2 * alpha) / (PORTRAIT_VISIBLE - 1);
    const yTop = viewH - r - MARGIN - R * (1 - Math.cos(alpha));
    const cy = yTop + R;
    const off = (offset * Math.PI) / 180;
    return Array.from({ length: count }, (_, i) => {
      const t = (i - (count - 1) / 2) * step + off;
      const p = { x: cx + R * Math.sin(t), y: cy - R * Math.cos(t), rot: (t * 180) / Math.PI };
      return Math.abs(t) > alpha + 1e-9 ? { ...p, hidden: true } : p;
    });
  }

  const base = viewH - r - MARGIN;
  const sag = Math.min(30, base - r - MARGIN);
  return Array.from({ length: count }, (_, i) => {
    const u = count > 1 ? (i / (count - 1)) * 2 - 1 : 0;
    return { x: cx + u * (viewW / 2 - r - MARGIN), y: base - sag * (1 - u * u), rot: u * 12 };
  });
}

// 배열 자리 격자. top~bottom 세로 영역 안에 자리 카드와 아래 이름표(34px)를 넣는다.
// 6칸 이상은 좁은 화면에서 5칸씩 2줄, 넓은 화면(700px 이상)은 한 줄.
const SLOT_GAP = 10, LABEL_H = 34, SIDE = 12;
export function slotLayout({ need, viewW, top, bottom }) {
  const cols = need <= 5 || viewW >= 700 ? need : 5;
  const rows = Math.ceil(need / cols);
  const byW = (viewW - SIDE * 2 - SLOT_GAP * (cols - 1)) / cols;
  const byH = (bottom - top - rows * LABEL_H - SLOT_GAP * (rows - 1)) / rows / 1.5;
  const w = Math.max(24, Math.min(120, byW, byH)), h = w * 1.5;
  const gridH = rows * (h + LABEL_H) + SLOT_GAP * (rows - 1);
  const y0 = top + (bottom - top - gridH) / 2;
  const centers = Array.from({ length: need }, (_, i) => {
    const row = Math.floor(i / cols), inRow = Math.min(cols, need - row * cols), col = i - row * cols;
    const rowW = inRow * w + SLOT_GAP * (inRow - 1);
    return { x: (viewW - rowW) / 2 + col * (w + SLOT_GAP) + w / 2, y: y0 + row * (h + LABEL_H + SLOT_GAP) + h / 2 };
  });
  return { w, h, centers };
}

export function timings(reducedMotion) {
  return reducedMotion ? { shuffle: 400, flyTo: 120, flip: 200 } : { shuffle: 2000, flyTo: 450, flip: 700 };
}
