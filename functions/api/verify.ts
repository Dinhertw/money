import { Env, jsonResponse, onRequestOptions, verifyAdmin } from "./_utils";

export { onRequestOptions };

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body: any = await request.json();
    const auth = await verifyAdmin(env.DB, body.sheet || "default", body.password);

    if (!auth.ok) {
      return jsonResponse({ status: "error", message: auth.message });
    }
    return jsonResponse({ status: "success" });
  } catch (err: any) {
    return jsonResponse({ status: "error", message: err.message }, 500);
  }
};
