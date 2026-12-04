import { Env, jsonResponse, onRequestOptions, verifyAdmin } from "./_utils";

export { onRequestOptions };

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body: any = await request.json();
    const sheetName = body.sheet || "default";

    const auth = await verifyAdmin(env.DB, sheetName, body.password);
    if (!auth.ok) {
      return jsonResponse({ status: "error", message: auth.message });
    }

    const changes = body.changes || [];
    const statements: D1PreparedStatement[] = [];

    for (const item of changes) {
      if (item.action === "delete") {
        statements.push(
          env.DB.prepare("DELETE FROM records WHERE uuid = ? AND sheet_name = ?")
            .bind(item.uuid, sheetName)
        );
      } else if (item.action === "edit" && item.record) {
        statements.push(
          env.DB.prepare(
            "UPDATE records SET date = ?, type = ?, amount = ?, note = ? WHERE uuid = ? AND sheet_name = ?"
          ).bind(
            item.record.date,
            item.record.type,
            Number(item.record.amount),
            item.record.note || "",
            item.uuid,
            sheetName
          )
        );
      }
    }

    if (statements.length > 0) {
      await env.DB.batch(statements);
    }

    return jsonResponse({ status: "success" });
  } catch (err: any) {
    return jsonResponse({ status: "error", message: err.message }, 500);
  }
};
