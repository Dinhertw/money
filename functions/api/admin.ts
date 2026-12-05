interface Env {
  DB: D1Database;
  MASTER_KEY?: string; // Cloudflare Pages 環境變數設定最高管理密碼，預設為 0000
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Admin-Key",
  "Content-Type": "application/json; charset=utf-8",
};

function jsonRes(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: cors });
}

export const onRequestOptions: PagesFunction = async () => new Response(null, { headers: cors });

function checkAuth(request: Request, env: Env): boolean {
  const key = request.headers.get("X-Admin-Key") || "";
  const validKey = env.MASTER_KEY || "0000";
  return key === validKey;
}

// ==========================================
// GET /api/admin?sheet=xxx
// 讀取：所有帳本清單 + 指定帳本明細 + 指定帳本公告
// ==========================================
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!checkAuth(request, env)) {
    return jsonRes({ status: "error", message: "後台管理密碼錯誤" }, 401);
  }

  try {
    const url = new URL(request.url);
    const targetSheet = url.searchParams.get("sheet") || "";

    const { results: ledgers } = await env.DB.prepare(
      "SELECT sheet_name, title, password FROM ledgers ORDER BY sheet_name ASC"
    ).all();

    const activeSheet = targetSheet || (ledgers[0]?.sheet_name as string) || "default";

    const { results: records } = await env.DB.prepare(
      "SELECT uuid AS id, date, type, amount, note, created_at AS updated_at FROM records WHERE sheet_name = ? ORDER BY date DESC, created_at DESC"
    ).bind(activeSheet).all();

    const { results: rawAnnouncements } = await env.DB.prepare(
      "SELECT content, type, hidden FROM announcements WHERE sheet_name = ? ORDER BY sort_order ASC, id ASC"
    ).bind(activeSheet).all();

    return jsonRes({
      status: "success",
      ledgers,
      activeSheet,
      records,
      announcements: rawAnnouncements.map((a) => ({
        content: a.content,
        type: a.type,
        hidden: Boolean(a.hidden),
      })),
    });
  } catch (err: any) {
    return jsonRes({ status: "error", message: err.message }, 500);
  }
};

// ==========================================
// POST /api/admin
// 處理：登入、帳本管理、Jspreadsheet 整表同步、公告管理
// ==========================================
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!checkAuth(request, env)) {
    return jsonRes({ status: "error", message: "後台管理密碼錯誤" }, 401);
  }

  try {
    const body: any = await request.json();
    const { action } = body;

    if (action === "login") {
      return jsonRes({ status: "success" });
    }

    // 1. 新增或更新帳本
    if (action === "upsertLedger") {
      const { sheet_name, title, password } = body;
      if (!sheet_name || !password) {
        return jsonRes({ status: "error", message: "帳本代號與密碼不可為空" });
      }
      await env.DB.prepare(
        `INSERT INTO ledgers (sheet_name, title, password) VALUES (?, ?, ?)
         ON CONFLICT(sheet_name) DO UPDATE SET title = excluded.title, password = excluded.password`
      ).bind(sheet_name.trim(), (title || sheet_name).trim(), password.trim()).run();

      return jsonRes({ status: "success" });
    }

    // 2. 刪除帳本
    if (action === "deleteLedger") {
      const { sheet_name } = body;
      if (!sheet_name) return jsonRes({ status: "error", message: "缺少帳本代號" });

      await env.DB.batch([
        env.DB.prepare("DELETE FROM records WHERE sheet_name = ?").bind(sheet_name),
        env.DB.prepare("DELETE FROM announcements WHERE sheet_name = ?").bind(sheet_name),
        env.DB.prepare("DELETE FROM preset_notes WHERE sheet_name = ?").bind(sheet_name),
        env.DB.prepare("DELETE FROM ledgers WHERE sheet_name = ?").bind(sheet_name),
      ]);

      return jsonRes({ status: "success" });
    }

    // 3. Jspreadsheet CE 整表資料同步 (比對新增、修改與刪除)
    if (action === "syncSheet") {
      const { sheet_name, rows = [] } = body;
      if (!sheet_name) return jsonRes({ status: "error", message: "未指定帳本" });

      const { results: existingRows } = await env.DB.prepare(
        "SELECT uuid, date, type, amount, note, created_at FROM records WHERE sheet_name = ?"
      ).bind(sheet_name).all();

      const existingMap = new Map<string, any>();
      existingRows.forEach((r) => existingMap.set(String(r.uuid), r));

      const incomingIds = new Set<string>();
      const statements: D1PreparedStatement[] = [];
      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 19);

      for (const r of rows) {
        const id = String(r.id || "").trim() || Math.random().toString(36).substring(2, 10);
        const date = String(r.date || "").trim();
        const type = String(r.type || "借錢").trim();
        const amount = Number(r.amount) || 0;
        const note = String(r.note || "").trim();

        // 略過完全空白的列
        if (!date && amount === 0 && !note) continue;

        incomingIds.add(id);
        const old = existingMap.get(id);

        if (!old) {
          // 新增列
          statements.push(
            env.DB.prepare(
              "INSERT INTO records (uuid, sheet_name, date, type, amount, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
            ).bind(id, sheet_name, date || nowStr.substring(0, 10), type, amount, note, nowStr)
          );
        } else if (
          old.date !== date ||
          old.type !== type ||
          Number(old.amount) !== amount ||
          (old.note || "") !== note
        ) {
          // 有變動才更新並刷新 updated_at
          statements.push(
            env.DB.prepare(
              "UPDATE records SET date = ?, type = ?, amount = ?, note = ?, created_at = ? WHERE uuid = ? AND sheet_name = ?"
            ).bind(date, type, amount, note, nowStr, id, sheet_name)
          );
        }
      }

      // 刪除在試算表中被移除的列
      for (const oldId of existingMap.keys()) {
        if (!incomingIds.has(oldId)) {
          statements.push(
            env.DB.prepare("DELETE FROM records WHERE uuid = ? AND sheet_name = ?").bind(oldId, sheet_name)
          );
        }
      }

      if (statements.length > 0) {
        await env.DB.batch(statements);
      }

      return jsonRes({ status: "success", affected: statements.length });
    }

    // 4. 更新系統公告
    if (action === "updateAnnouncements") {
      const { sheet_name, announcements = [] } = body;
      if (!sheet_name) return jsonRes({ status: "error", message: "未指定帳本" });

      const statements: D1PreparedStatement[] = [
        env.DB.prepare("DELETE FROM announcements WHERE sheet_name = ?").bind(sheet_name),
      ];

      announcements.forEach((ann: any, index: number) => {
        if (ann.content && ann.content.trim() !== "") {
          statements.push(
            env.DB.prepare(
              "INSERT INTO announcements (sheet_name, content, type, hidden, sort_order) VALUES (?, ?, ?, ?, ?)"
            ).bind(sheet_name, ann.content.trim(), ann.type || "info", ann.hidden ? 1 : 0, index)
          );
        }
      });

      await env.DB.batch(statements);
      return jsonRes({ status: "success" });
    }

    return jsonRes({ status: "error", message: "未知的操作" });
  } catch (err: any) {
    return jsonRes({ status: "error", message: err.message }, 500);
  }
};
