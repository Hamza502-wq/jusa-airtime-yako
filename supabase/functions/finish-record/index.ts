import { authed, cors, fail, json } from "../_shared/mod.ts";

// Records the user-reported outcome of a voucher scan or airtime order.
// Only the owner's rows, and only while still processing/unknown. "successful" needs the network's text.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const a = await authed(req);
  if (!a) return json({ ok: false, error: "Not signed in." }, 401);

  const b = await req.json().catch(() => ({}));
  const status = String(b.status ?? "");
  const response = String(b.response ?? "").trim().slice(0, 1000);
  if (!["successful", "failed", "unknown"].includes(status)) return fail("Choose a result.");
  if (status === "successful" && !response) return fail("Paste or type the network confirmation before marking successful.");

  const patch: Record<string, unknown> = { status, network_response: response };
  let table = "airtime_orders";
  if (b.kind === "voucher") {
    table = "transactions";
    if (b.amount !== undefined && b.amount !== null && b.amount !== "") {
      const n = Number(b.amount);
      if (!(n >= 0 && n < 1e7)) return fail("Invalid amount.");
      patch.amount = n;
    }
  } else if (b.kind !== "airtime") return fail("Unknown record type.");

  const { data, error } = await a.admin.from(table).update(patch)
    .eq("id", b.id).eq("user_id", a.user.id).in("status", ["processing", "unknown"]).select("id");
  if (error) return json({ ok: false, error: "Could not save." }, 500);
  return data.length ? json({ ok: true }) : fail("This record is already finalised.");
});
