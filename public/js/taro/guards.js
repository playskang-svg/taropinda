// 터치 입력 보호: 빠른 두 번 탭과 드래그 직후 click이 의도치 않은 동작이 되지 않게 한다.
export const TAP_LOCK_MS = 150;
export const DRAG_CLICK_MS = 350;

// 고른 카드가 자리에 도착(flyTo)하고 TAP_LOCK_MS가 지나야 그 카드의 다음 탭(되돌리기·뒤집기)을 받는다.
export const settled = (pickedAt, now, flyTo) => now - pickedAt >= flyTo + TAP_LOCK_MS;

// 드래그가 끝난 직후의 click은 손가락을 뗀 동작이므로 고르기로 치지 않는다.
export const clickAfterDrag = (dragEndAt, now) => now - dragEndAt <= DRAG_CLICK_MS;
