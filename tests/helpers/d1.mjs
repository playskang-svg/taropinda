// 테스트용 D1 흉내: node:sqlite 메모리 DB에 schema.sql을 깔고 D1과 같은 모양의 API를 준다.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const SCHEMA = readFileSync(new URL('../../schema.sql', import.meta.url), 'utf8');

class Stmt {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...args) { return new Stmt(this.db, this.sql, args); }
  async first(col) {
    const row = this.db.prepare(this.sql).get(...this.args);
    if (!row) return null;
    return col ? row[col] : { ...row };
  }
  async all() { return { results: this.db.prepare(this.sql).all(...this.args).map(r => ({ ...r })) }; }
  async run() { const r = this.db.prepare(this.sql).run(...this.args); return { meta: { changes: Number(r.changes) } }; }
}

export function makeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  return {
    raw: db,
    prepare: (sql) => new Stmt(db, sql),
    // 진짜 D1 batch처럼 문장마다 { results } (INSERT여도 실행된다)
    batch: async (stmts) => Promise.all(stmts.map(s => s.all())),
  };
}

export function makeEnv(over = {}) {
  return {
    DB: makeD1(),
    ASSETS: { fetch: async () => new Response('asset') },
    SESSION_SECRET: 'test-secret',
    ...over,
  };
}
