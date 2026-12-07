import { authed, cors, fail, json } from "../_shared/mod.ts";

// Receives only a client-side SHA-256 fingerprint of the PIN. The server stores a keyed
// HMAC of it (key = PIN_HASH_SECRET) so stolen DB rows can't be brute-forced offline.
async function hmacHex(key: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const a = await authed(req);
  if (!a) return json({ ok: false, error: "Not signed in." }, 401);

  const { network_id, hash } = await req.json().catch(() => ({}));
  if (!/^[a-f0-9]{64}$/i.test(String(hash ?? ""))) return fail("Bad PIN fingerprint.");

  const { data: net } = await a.admin.from("networks").select("id,is_active,ussd_template").eq("id", network_id).maybeSingle();
  if (!net || !net.is_active || !net.ussd_template.includes("{PIN}")) return fail("That network is not set up. Ask an admin to configure it.");

  const secret = Deno.env.get("PIN_HASH_SECRET");
  if (!secret) return json({ ok: false, error: "Server is not configured." }, 500);

  const { data, error } = await a.admin.from("transactions")
    .insert({ user_id: a.user.id, network_id: net.id, pin_hash: await hmacHex(secret, String(hash).toLowerCase()) })
    .select("id").single();
  if (error) {
    if (error.code === "23505") return fail("This voucher was already used or is pending. Check Activity.");
    return json({ ok: false, error: "Could not start." }, 500);
  }
  return json({ ok: true, id: data.id });
});
