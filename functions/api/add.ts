import { Env, jsonResponse, onRequestOptions, verifyAdmin } from "./_utils";

export { onRequestOptions };

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body: any = await request.json();
    const sheetName = body.sheet || "default";
    const { password, uuid, date, type, amount, note } = body;

    if (!uuid || !date || !type || Number(amount) <= 0) {
      return jsonResponse({ status: "error", message: "欄位資料不完整" }, 400);
    }

    const auth = await verifyAdmin(env.DB, sheetName, password);
    if (!auth.ok) {
      return jsonResponse({ status: "error", message: auth.message }, 401);
    }

    await env.DB.prepare(
      "INSERT INTO records (uuid, sheet_name, date, type, amount, note) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(uuid, sheetName, date, type, Number(amount), note || "").run();

    return jsonResponse({ status: "success" });
  } catch (err: any) {
    return jsonResponse({ status: "error", message: err.message }, 500);
  }
};
