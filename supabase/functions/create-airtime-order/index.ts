import { airtimeTemplateValid, authed, cors, fail, json, normalizePhone } from "../_shared/mod.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const a = await authed(req);
  if (!a) return json({ ok: false, error: "Not signed in." }, 401);

  const b = await req.json().catch(() => ({}));
  const name = String(b.recipient_name ?? "").trim().slice(0, 60);
  const phone = normalizePhone(b.phone);
  const raw = String(b.amount ?? "").trim();
  if (!name) return fail("Enter the recipient name.");
  if (!phone) return fail("Enter a valid Zimbabwe mobile number.");
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(raw)) return fail("Enter a valid amount in USD.");
  const [w, f = ""] = raw.split(".");
  const cents = parseInt(w, 10) * 100 + parseInt(f.padEnd(2, "0"), 10);
  if (cents <= 0) return fail("Enter a valid amount in USD.");

  const { data: net } = await a.admin.from("networks").select("id,airtime_template").eq("id", b.network_id).maybeSingle();
  if (!net || !airtimeTemplateValid(net.airtime_template)) return fail("That network is not set up for direct airtime.");

  let recipientId: number | null = null;
  if (b.recipient_id) {
    const { data: r } = await a.admin.from("recipients").select("id").eq("id", b.recipient_id).eq("user_id", a.user.id).maybeSingle();
    recipientId = r?.id ?? null;
  } else if (b.save_recipient) {
    const { data, error } = await a.admin.from("recipients")
      .upsert({ user_id: a.user.id, recipient_name: name, phone, is_favorite: !!b.favorite }, { onConflict: "user_id,phone" })
      .select("id").single();
    if (error) return fail("Could not save the recipient.");
    recipientId = data.id;
  }

  const { data, error } = await a.admin.from("airtime_orders").insert({
    user_id: a.user.id, network_id: net.id, recipient_id: recipientId,
    recipient_name: name, phone, amount_cents: cents,
  }).select("id").single();
  if (error) return json({ ok: false, error: "Could not create the order." }, 500);
  return json({ ok: true, id: data.id });
});
