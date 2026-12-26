// Supabase Edge Function: admin-users
// Customer ka password reset (naya password set karna, ya recovery link banana).
// Sirf admins table wale users chala sakte hain.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Not logged in" }, 401);
    const { data: who, error: whoErr } = await admin.auth.getUser(token);
    if (whoErr || !who?.user) return json({ error: "Not logged in" }, 401);

    const { data: isAdmin } = await admin.from("admins").select("user_id").eq("user_id", who.user.id).maybeSingle();
    if (!isAdmin) return json({ error: "Admins only" }, 403);

    const body = await req.json().catch(() => ({}));
    const userId = String(body.user_id ?? "");
    if (!userId) return json({ error: "user_id required" }, 400);

    if (body.action === "set_password") {
      const password = String(body.password ?? "");
      if (password.length < 6) return json({ error: "Password must be at least 6 characters" }, 400);
      const { error } = await admin.auth.admin.updateUserById(userId, { password });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (body.action === "recovery_link") {
      const { data: u, error: uErr } = await admin.auth.admin.getUserById(userId);
      if (uErr || !u?.user) return json({ error: "Customer not found" }, 404);
      if (!u.user.email) return json({ error: "This customer has no email. Set a new password instead." }, 400);
      const { data, error } = await admin.auth.admin.generateLink({
        type: "recovery",
        email: u.user.email,
        options: body.redirect_to ? { redirectTo: String(body.redirect_to) } : undefined,
      });
      if (error) return json({ error: error.message }, 400);
      return json({ link: data.properties?.action_link });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: (e as Error)?.message ?? String(e) }, 500);
  }
});
