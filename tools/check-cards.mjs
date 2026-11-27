// 카드 문장 파일(content/cards/<id>.json) 형식·말투 검사.
// 사용: node tools/check-cards.mjs [파일...]  (없으면 content/cards 전부) — 문제가 있으면 종료 코드 1
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cardById } from '../public/js/taro/cards.js';

export const CONTENT_KEYS = ['general', 'love', 'reunion', 'gunghap', 'money', 'career', 'exam', 'life'];
export const FORBIDDEN = ['가상 인물', '재미와 참고용', '적중률', '과학적으로 증명', '100%', '반드시 이루어'];
const LEANS = ['yes', 'no', 'wait'];

export const sentences = s => String(s).split(/(?<=[.?!])\s*/).map(x => x.trim()).filter(Boolean);
const len = s => [...String(s)].length;

// 손님에게 보이는 문장 하나(또는 여러 문장)의 금지어·말투·마크다운 검사
export function checkText(str) {
  const s = String(str ?? '');
  const out = [];
  for (const w of FORBIDDEN) if (s.includes(w)) out.push(`금지어: ${w}`);
  if (s.includes('**') || /(^|\n)\s*#/.test(s) || /\[[^\]]*\]\([^)]*\)/.test(s)) out.push('마크다운');
  for (const sen of sentences(s)) {
    const core = sen.replace(/[.?!…~"'”’)\]\s]+$/u, '');
    const last = core.slice(-1);
    const ok = last === '요' || (last === '다' && core.slice(-2, -1) === '니');
    if (!ok) out.push(`말투: ${sen.slice(-12)}`);
  }
  return out;
}

function checkBlock(b, path, out) {
  if (!b || typeof b !== 'object') { out.push(`${path}: 없음`); return; }
  if (typeof b.line !== 'string' || len(b.line) < 15 || len(b.line) > 70) out.push(`${path}.line: 길이`);
  else for (const p of checkText(b.line)) out.push(`${path}.line: ${p}`);
  if (!Array.isArray(b.detail) || b.detail.length < 2 || b.detail.length > 3) out.push(`${path}.detail: 문단 2~3개여야 함`);
  else b.detail.forEach((d, i) => {
    if (typeof d !== 'string' || len(d) < 60 || len(d) > 260) out.push(`${path}.detail[${i}]: 길이`);
    else if (sentences(d).length > 3) out.push(`${path}.detail[${i}]: 문장 3개 이하`);
    for (const p of checkText(d)) out.push(`${path}.detail[${i}]: ${p}`);
  });
  if (typeof b.advice !== 'string' || len(b.advice) < 10 || len(b.advice) > 70) out.push(`${path}.advice: 길이`);
  else for (const p of checkText(b.advice)) out.push(`${path}.advice: ${p}`);
}

export function checkCard(obj, id) {
  const out = [];
  if (!obj || obj.id !== id || !cardById(id)) out.push(`id: ${id}`);
  const lines = [];
  for (const side of ['upright', 'reversed']) {
    const o = obj?.[side];
    if (!o) { out.push(`${side}: 없음`); continue; }
    const kw = o.keywords;
    if (!Array.isArray(kw) || kw.length !== 3 || kw.some(k => typeof k !== 'string' || !k.trim())) out.push(`${side}.keywords: 3개여야 함`);
    else for (const k of kw) for (const w of FORBIDDEN) if (k.includes(w)) out.push(`${side}.keywords: 금지어: ${w}`);
    if (!o.yesno || !LEANS.includes(o.yesno.lean)) out.push(`${side}.yesno.lean: yes·no·wait 중 하나`);
    if (typeof o.yesno?.line !== 'string' || len(o.yesno.line) < 15 || len(o.yesno.line) > 70) out.push(`${side}.yesno.line: 길이`);
    else for (const p of checkText(o.yesno.line)) out.push(`${side}.yesno.line: ${p}`);
    for (const k of CONTENT_KEYS) {
      checkBlock(o[k], `${side}.${k}`, out);
      if (typeof o[k]?.line === 'string') lines.push(o[k].line.trim());
    }
  }
  const seen = new Set();
  for (const l of lines) { if (seen.has(l)) out.push(`line 중복: ${l}`); seen.add(l); }
  return out;
}

export const CONTENT_DIR = fileURLToPath(new URL('../content/cards/', import.meta.url));
export const contentFiles = () => existsSync(CONTENT_DIR)
  ? readdirSync(CONTENT_DIR).filter(f => f.endsWith('.json')).sort().map(f => join(CONTENT_DIR, f)) : [];

// 파일 하나 읽어 검사. JSON 깨짐도 문제로 돌려준다.
export function checkFile(file) {
  const id = basename(file, '.json');
  try { const obj = JSON.parse(readFileSync(file, 'utf8')); return { id, obj, problems: checkCard(obj, id) }; }
  catch (e) { return { id, obj: null, problems: [`JSON: ${e.message}`] }; }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = process.argv.length > 2 ? process.argv.slice(2) : contentFiles();
  let bad = 0;
  for (const f of files) {
    const { id, problems } = checkFile(f);
    if (problems.length) { bad++; console.log(`✗ ${id}`); for (const p of problems) console.log(`   ${p}`); }
  }
  console.log(`${files.length}장 검사, 문제 ${bad}장`);
  process.exit(bad ? 1 : 0);
}
