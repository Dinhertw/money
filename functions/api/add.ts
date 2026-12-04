import { Env, jsonResponse, onRequestOptions } from "./_utils";

export { onRequestOptions };

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body: any = await request.json();
    const sheetName = body.sheet || "default";
    const { uuid, date, type, amount, note } = body;

    if (!uuid || !date || !type || Number(amount) <= 0) {
      return jsonResponse({ status: "error", message: "欄位資料不完整" });
    }

    const ledger = await env.DB.prepare(
      "SELECT sheet_name FROM ledgers WHERE sheet_name = ?"
    ).bind(sheetName).first();

    if (!ledger) {
      return jsonResponse({ status: "error", message: "帳本不存在" });
    }

    await env.DB.prepare(
      "INSERT INTO records (uuid, sheet_name, date, type, amount, note) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(uuid, sheetName, date, type, Number(amount), note || "").run();

    return jsonResponse({ status: "success" });
  } catch (err: any) {
    return jsonResponse({ status: "error", message: err.message }, 500);
  }
};
