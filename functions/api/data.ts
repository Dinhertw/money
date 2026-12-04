import { Env, jsonResponse, onRequestOptions } from "./_utils";

export { onRequestOptions };

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const url = new URL(request.url);
    const sheetName = url.searchParams.get("sheet") || "default";

    const ledger = await env.DB.prepare(
      "SELECT title FROM ledgers WHERE sheet_name = ?"
    ).bind(sheetName).first<{ title: string }>();

    if (!ledger) {
      return jsonResponse({
        status: "error",
        isNoSheetSpecified: true,
        message: `找不到帳本「${sheetName}」，請確認網址參數 ?load=帳本名稱 是否正確。`,
      });
    }

    const { results: history } = await env.DB.prepare(
      "SELECT uuid, date, type, amount, note FROM records WHERE sheet_name = ? ORDER BY date DESC, created_at DESC"
    ).bind(sheetName).all();

    const { results: rawAnnouncements } = await env.DB.prepare(
      "SELECT content, type, hidden FROM announcements WHERE sheet_name = ? ORDER BY sort_order ASC, id ASC"
    ).bind(sheetName).all();

    const { results: rawNotes } = await env.DB.prepare(
      "SELECT note FROM preset_notes WHERE sheet_name = ? ORDER BY id ASC"
    ).bind(sheetName).all();

    let totalOwed = 0;
    for (const item of history) {
      const amt = Number(item.amount) || 0;
      if (item.type === "還錢") totalOwed -= amt;
      else totalOwed += amt;
    }

    return jsonResponse({
      status: "success",
      title: ledger.title,
      totalOwed,
      history,
      announcements: rawAnnouncements.map((a) => ({ ...a, hidden: Boolean(a.hidden) })),
      presetNotes: rawNotes.map((n) => n.note),
    });
  } catch (err: any) {
    return jsonResponse({ status: "error", message: err.message }, 500);
  }
};
