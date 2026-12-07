import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
export const fail = (error: string) => json({ ok: false, error });

// Verifies the caller's JWT. Returns the user and a service-role client for writes.
export async function authed(req: Request) {
  const url = Deno.env.get("SUPABASE_URL")!;
  const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data, error } = await userClient.auth.getUser();
  if (error || !data.user) return null;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  return { user: data.user, admin };
}

export function normalizePhone(raw: string): string | null {
  let d = String(raw ?? "").replace(/[\s\-().]/g, "");
  if (d.startsWith("+263")) d = d.slice(4);
  else if (d.startsWith("00263")) d = d.slice(5);
  else if (d.startsWith("263")) d = d.slice(3);
  else if (d.startsWith("0")) d = d.slice(1);
  return /^7[1-9]\d{7}$/.test(d) ? "+263" + d : null;
}

export function airtimeTemplateValid(t: string): boolean {
  if (t.split("{PHONE}").length !== 2 || t.split("{AMOUNT}").length !== 2) return false;
  return /^[0-9*#+]*$/.test(t.replace("{PHONE}", "").replace("{AMOUNT}", ""));
}
