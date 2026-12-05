interface Env {
  DB: D1Database;
  MASTER_KEY?: string; // 可在 Cloudflare Pages 環境變數設定最高管理密碼，預設為 0000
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

// 驗證後台最高權限密碼
function checkAuth(request: Request, env: Env): boolean {
  const key = request.headers.get("X-Admin-Key") || "";
  const validKey = env.MASTER_KEY || "0000";
  return key === validKey;
}

// ==========================================
// GET /api/admin?sheet=xxx
// 讀取所有帳本清單 + 指定帳本的所有資料列
// ==========================================
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!checkAuth(request, env)) {
    return jsonRes({ status: "error", message: "後台管理密碼錯誤" }, 401);
  }

  try {
    const url = new URL(request.url);
    const targetSheet = url.searchParams.get("sheet") || "";

    // 1. 取得所有帳本清單
    const { results: ledgers } = await env.DB.prepare(
      "SELECT sheet_name, title, password FROM ledgers ORDER BY sheet_name ASC"
    ).all();

    const activeSheet = targetSheet || (ledgers[0]?.sheet_name as string) || "default";

    // 2. 取得目前選取帳本的所有紀錄（對應：id, 日期, 類型, 金額, 備註, 更新時間）
    const { results: records } = await env.DB.prepare(
      "SELECT uuid AS id, date, type, amount, note, created_at AS updated_at FROM records WHERE sheet_name = ? ORDER BY date DESC, created_at DESC"
    ).bind(activeSheet).all();

    return jsonRes({
      status: "success",
      ledgers,
      activeSheet,
      records,
    });
  } catch (err: any) {
    return jsonRes({ status: "error", message: err.message }, 500);
  }
};

// ==========================================
// POST /api/admin
// 處理：建立/更新帳本、刪除帳本、表格批次增刪改
// ==========================================
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!checkAuth(request, env)) {
    return jsonRes({ status: "error", message: "後台管理密碼錯誤" }, 401);
  }

  try {
    const body: any = await request.json();
    const { action } = body;

    // 1. 驗證登入
    if (action === "login") {
      return jsonRes({ status: "success" });
    }

    // 2. 新增或更新帳本設定 (使用者建立)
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

    // 3. 刪除整個帳本及其所有明細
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

    // 4. 表格批次同步（新增列、修改列、刪除列）
    if (action === "saveTable") {
      const { sheet_name, creates = [], updates = [], deletes = [] } = body;
      if (!sheet_name) return jsonRes({ status: "error", message: "未指定帳本" });

      const statements: D1PreparedStatement[] = [];
      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 19);

      // 刪除
      for (const id of deletes) {
        statements.push(
          env.DB.prepare("DELETE FROM records WHERE uuid = ? AND sheet_name = ?").bind(id, sheet_name)
        );
      }

      // 更新（同時更新 created_at 作為最後更新時間）
      for (const row of updates) {
        statements.push(
          env.DB.prepare(
            "UPDATE records SET date = ?, type = ?, amount = ?, note = ?, created_at = ? WHERE uuid = ? AND sheet_name = ?"
          ).bind(row.date, row.type, Number(row.amount) || 0, row.note || "", nowStr, row.id, sheet_name)
        );
      }

      // 新增
      for (const row of creates) {
        const newId = row.id || Math.random().toString(36).substring(2, 10);
        statements.push(
          env.DB.prepare(
            "INSERT INTO records (uuid, sheet_name, date, type, amount, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
          ).bind(newId, sheet_name, row.date, row.type, Number(row.amount) || 0, row.note || "", nowStr)
        );
      }

      if (statements.length > 0) {
        await env.DB.batch(statements);
      }

      return jsonRes({ status: "success" });
    }

    return jsonRes({ status: "error", message: "未知的操作" });
  } catch (err: any) {
    return jsonRes({ status: "error", message: err.message }, 500);
  }
};
