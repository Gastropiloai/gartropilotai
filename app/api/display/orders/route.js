import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function antwort(body, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Vary": "Cookie"
    }
  });
}

export async function GET(request) {
  try {
    const token = request.cookies.get(
      "__Host-gastropilot_display"
    )?.value;

    if (!token || !/^[0-9a-f]{64}$/.test(token)) {
      return antwort({
        error: "Gerät nicht verbunden."
      }, 401);
    }

    const url =
      process.env.SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL;

    const key =
      process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !key) {
      return antwort({
        error: "Server nicht konfiguriert."
      }, 500);
    }

    const supabase = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });

    const { data, error } = await supabase.rpc(
      "get_kitchen_device_orders",
      { p_token: token }
    );

    if (error) {
      if (
        error.message === "Ungültige Gerätesitzung" ||
        error.message === "Keine Berechtigung"
      ) {
        return antwort({
          error: "Gerätesitzung ungültig."
        }, 401);
      }

      return antwort({
        error: "Bestellungen konnten nicht geladen werden."
      }, 500);
    }

    if (!data?.restaurant || !Array.isArray(data.orders)) {
      return antwort({
        error: "Ungültige Serverantwort."
      }, 500);
    }

    return antwort(data);

  } catch {
    return antwort({
      error: "Serverfehler."
    }, 500);
  }
}
