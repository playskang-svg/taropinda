-- 타로핀다 D1(taroai) 스키마. 모두 IF NOT EXISTS라 여러 번 실행해도 된다.
-- 로컬: npm run db:local / 원격: 배포 때 docs/stage2-setup.md 참고

CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, provider TEXT NOT NULL, provider_id TEXT, data TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS users_provider ON users (provider, provider_id) WHERE provider_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS login_log (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, provider TEXT, name TEXT, at TEXT NOT NULL, country TEXT);

CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, state TEXT NOT NULL, price INTEGER NOT NULL, mul_no TEXT, user_id TEXT, test INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, paid_at TEXT, data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS orders_mul_no ON orders (mul_no);
CREATE INDEX IF NOT EXISTS orders_user ON orders (user_id);

CREATE TABLE IF NOT EXISTS traffic_daily (day TEXT NOT NULL, src TEXT NOT NULL, medium TEXT NOT NULL DEFAULT '', page TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, src, medium, page));

CREATE TABLE IF NOT EXISTS notify_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, kind TEXT NOT NULL DEFAULT '', order_id TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL DEFAULT '', ok INTEGER NOT NULL DEFAULT 0, error TEXT);

-- 뽑기 기록: 섞은 순서(data.order)와 고른 카드(picks)는 한 번 정해지면 바뀌지 않는다. data.ai = 저장된 AI 총평
CREATE TABLE IF NOT EXISTS draws (id TEXT PRIMARY KEY, genre TEXT NOT NULL, deck TEXT NOT NULL, picks TEXT, question TEXT, user_id TEXT, created_at TEXT NOT NULL, data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS draws_user ON draws (user_id);
