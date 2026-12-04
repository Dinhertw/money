-- 1. 帳本設定與管理員密碼表
CREATE TABLE IF NOT EXISTS ledgers (
  sheet_name TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '帳務管理系統',
  password TEXT NOT NULL
);

-- 2. 借還款明細表
CREATE TABLE IF NOT EXISTS records (
  uuid TEXT PRIMARY KEY,
  sheet_name TEXT NOT NULL,
  date TEXT NOT NULL,
  type TEXT NOT NULL,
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
  type TEXT NOT NULL DEFAULT 'info',
  hidden INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_announcements_sheet ON announcements(sheet_name);

-- 4. 預設常用備註表
CREATE TABLE IF NOT EXISTS preset_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sheet_name TEXT NOT NULL,
  note TEXT NOT NULL
);

-- ==========================================
-- 範例初始資料（部署後可依需求修改或刪除）
-- ==========================================
INSERT OR IGNORE INTO ledgers (sheet_name, title, password) 
VALUES ('default', '帳務管理系統', '1234');

INSERT OR IGNORE INTO preset_notes (sheet_name, note) 
VALUES ('default', '午餐費'), ('default', '飲料錢'), ('default', '轉帳'), ('default', '代購費'), ('default', '停車費');
