-- 1. 帳本設定表 (取代原本試算表的不同分頁與設定)
CREATE TABLE IF NOT EXISTS ledgers (
  sheet_name TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  password TEXT NOT NULL
);

-- 2. 借還款明細表
CREATE TABLE IF NOT EXISTS records (
  uuid TEXT PRIMARY KEY,
  sheet_name TEXT NOT NULL,
  date TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('借錢', '還錢')),
  amount INTEGER NOT NULL,
  note TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_records_sheet ON records(sheet_name);

-- 3. 系統公告表
CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sheet_name TEXT NOT NULL,
  content TEXT NOT NULL,
  type TEXT DEFAULT 'info',
  hidden INTEGER DEFAULT 0,
  sort_order INTEGER DEFAULT 0
);

-- 4. 預設備註表
CREATE TABLE IF NOT EXISTS preset_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sheet_name TEXT NOT NULL,
  note TEXT NOT NULL
);

-- 初始化一組預設帳本供測試 (網址加上 ?load=demo&edit=1 即可測試)
INSERT OR IGNORE INTO ledgers (sheet_name, title, password) 
VALUES ('demo', '帳務管理系統 (測試帳本)', '1234');

INSERT OR IGNORE INTO preset_notes (sheet_name, note) 
VALUES ('demo', '午餐費'), ('demo', '飲料錢'), ('demo', '轉帳'), ('demo', '代購費'), ('demo', '停車費');

INSERT OR IGNORE INTO announcements (sheet_name, content, type, hidden, sort_order) 
VALUES ('demo', '已成功遷移至 Cloudflare D1 高速資料庫！', 'info', 0, 0);
