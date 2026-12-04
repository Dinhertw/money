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

    const announcements = body.announcements || [];
    const statements: D1PreparedStatement[] = [
      env.DB.prepare("DELETE FROM announcements WHERE sheet_name = ?").bind(sheetName),
    ];

    announcements.forEach((ann: any, index: number) => {
      statements.push(
        env.DB.prepare(
          "INSERT INTO announcements (sheet_name, content, type, hidden, sort_order) VALUES (?, ?, ?, ?, ?)"
        ).bind(sheetName, ann.content, ann.type || "info", ann.hidden ? 1 : 0, index)
      );
    });

    await env.DB.batch(statements);

    return jsonResponse({ status: "success" });
  } catch (err: any) {
    return jsonResponse({ status: "error", message: err.message }, 500);
  }
};
