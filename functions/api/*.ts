export interface Env {
  DB: D1Database;
}

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8",
};

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders,
  });
}

// 統一處理所有 API 的 OPTIONS 預檢請求
export const onRequestOptions: PagesFunction = async () => {
  return new Response(null, { headers: corsHeaders });
};

// 驗證帳本是否存在與管理員密碼
export async function verifyAdmin(db: D1Database, sheetName: string, password?: string) {
  const ledger = await db
    .prepare("SELECT password FROM ledgers WHERE sheet_name = ?")
    .bind(sheetName)
    .first<{ password: string }>();

  if (!ledger) {
    return { ok: false, message: "帳本不存在" };
  }
  if (!password || password !== ledger.password) {
    return { ok: false, message: "密碼錯誤" };
  }
  return { ok: true };
}
