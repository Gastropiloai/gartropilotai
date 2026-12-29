import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function json(data, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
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
      return json({
        error: "Gerätesitzung ungültig."
      }, 401);
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false
        }
      }
    );

    const { data, error } = await supabase.rpc(
      "get_pickup_device_orders",
      {
        p_token: token
      }
    );

    if (error) {
      if (
        error.message === "Ungültige Gerätesitzung" ||
        error.message === "Keine Berechtigung"
      ) {
        return json({
          error: "Gerätesitzung ungültig."
        }, 401);
      }

      return json({
        error: "Bestellungen konnten nicht geladen werden."
      }, 500);
    }

    if (!data?.restaurant || !Array.isArray(data.orders)) {
      return json({
        error: "Ungültige Serverantwort."
      }, 500);
    }

    return json(data);

  } catch {
    return json({
      error: "Interner Serverfehler."
    }, 500);
  }
}
