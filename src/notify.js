// 운영자 알림 메일 (사주 src/pages/notify.js:60-105에서 이식). 예외를 던지지 않고 notify_log에 남긴다.
import { BRAND, planById } from './brand.js';

const HINT = {
  no_binding: 'send_email 바인딩(NOTIFY_MAIL)이 없습니다. wrangler.toml의 [[send_email]]과 배포를 확인해 주세요.',
  no_address: '받는 주소(NOTIFY_TO)나 보내는 주소(NOTIFY_FROM)가 비어 있습니다.',
  E_RECIPIENT_NOT_ALLOWED: '받는 주소가 아직 확인되지 않았습니다. Cloudflare가 보낸 확인 메일의 링크를 눌러 주세요(대시보드 → Email Routing → Destination addresses).',
  E_SENDER_DOMAIN_NOT_CONFIGURED: '보내는 도메인의 메일 설정이 필요합니다. 대시보드 → Email에서 Email Routing이 켜져 있는지 확인해 주세요.',
};
const mask = (s) => s.replace(/^(.{2}).*(@.*)$/, '$1***$2');
const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`;

const rawMime = (from, to, subject, text) => {   // 옛 방식(EmailMessage)용 원문. 제목·본문은 UTF-8 base64
  const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
  const body = (b64(text).match(/.{1,76}/g) || []).join('\r\n');
  return [`From: =?UTF-8?B?${b64(BRAND.mailName + ' 알림')}?= <${from}>`, `To: <${to}>`, `Subject: =?UTF-8?B?${b64(subject)}?=`, `Message-ID: <${crypto.randomUUID()}@${from.split('@')[1]}>`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', body, ''].join('\r\n');
};

// 새 방식(글자 그대로 넘김)이 안 되는 실행 환경이면 옛 방식(EmailMessage)으로 한 번 더
async function viaBinding(binding, { from, to, subject, text }) {
  try { const r = await binding.send({ from: { email: from, name: BRAND.mailName + ' 알림' }, to, subject, text }); return r?.messageId || ''; }
  catch (e) {
    if (e?.code || !(e instanceof TypeError)) throw e;   // 메일 서비스가 돌려준 오류는 그대로(다시 보내지 않는다)
    const { EmailMessage } = await import('cloudflare:email');
    await binding.send(new EmailMessage(from, to, rawMime(from, to, subject, text)));
    return '';
  }
}

/** 한 통 보낸다. o: { kind, orderId } → { ok, to, id?, code?, error?, hint? } */
export async function sendNotify(env, { subject, text }, o = {}) {
  const to = String(env?.NOTIFY_TO || '').trim(), from = String(env?.NOTIFY_FROM || '').trim(), out = { ok: false, to: mask(to) };
  try {
    if (!to || !from) Object.assign(out, { code: 'no_address' });
    else if (!env.NOTIFY_MAIL) Object.assign(out, { code: 'no_binding' });
    else { out.id = await viaBinding(env.NOTIFY_MAIL, { from, to, subject, text }) || ''; out.ok = true; }
  } catch (e) { Object.assign(out, { code: String(e?.code || e?.name || 'error').slice(0, 60), error: String(e?.message || e).slice(0, 300) }); }
  if (!out.ok) out.hint = HINT[out.code] || '';
  const line = `[notify] ${out.ok ? 'sent' : 'failed'} ${o.kind || '-'} ${o.orderId || '-'} → ${out.to}${out.ok ? '' : ` (${out.code}${out.error ? ': ' + out.error : ''})`}`;
  out.ok ? console.log(line) : console.error(line);
  try {
    if (env?.DB) await env.DB.prepare('INSERT INTO notify_log (at, kind, order_id, subject, ok, error) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(new Date().toISOString(), String(o.kind || ''), String(o.orderId || ''), subject.slice(0, 200), out.ok ? 1 : 0, out.ok ? null : `${out.code}${out.error ? ': ' + out.error : ''}`.slice(0, 300)).run();
  } catch {}
  return out;
}

const KIND = { paid: '결제', refund: '환불', partial: '부분 취소', duplicate: '중복 결제 확인 필요' };

/** 주문 알림 하나. kind: paid·refund·partial. 테스트 주문은 보내지 않고 null */
export async function notifyOrder(env, kind, order, origin) {
  if (order.test) return null;
  const plan = planById(order.planId);
  const subject = `[${BRAND.name}] ${KIND[kind] || kind} ${won(order.price)} · ${plan?.label || order.planId}`;
  const text = [
    `${KIND[kind] || kind} 알림입니다.`,
    '',
    `상품: ${plan?.label || order.planId}`,
    `금액: ${won(order.price)}`,
    `주문: ${order.id}`,
    `주문 시각: ${order.createdAt}`,
    order.paidAt ? `결제 시각: ${order.paidAt}` : '',
    '',
    `관리자: ${origin}/admin`,
  ].filter((l, i, a) => l || a[i - 1]).join('\n');
  return sendNotify(env, { subject, text }, { kind, orderId: order.id });
}
