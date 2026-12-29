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
export async function POST(request) {
  try {
    const origin = request.headers.get("origin");

    if (!origin || origin !== new URL(request.url).origin) {
      return antwort({ error: "Kein Zugriff." }, 403);
    }

    const token = request.cookies.get(
      "__Host-gastropilot_display"
    )?.value;

    if (!token || !/^[0-9a-f]{64}$/.test(token)) {
      return antwort({
        error: "Gerät nicht verbunden."
      }, 401);
    }

    const contentType =
      request.headers.get("content-type") || "";

    if (contentType.split(";")[0].trim().toLowerCase() !== "application/json") {
      return antwort({
        error: "Ungültige Anfrage."
      }, 415);
    }

    const body = await request.json().catch(() => null);

    if (
      !body ||
      !Number.isSafeInteger(body.order_id) ||
      body.order_id <= 0 ||
      typeof body.current_status !== "string" ||
      typeof body.next_status !== "string"
    ) {
      return antwort({
        error: "Ungültige Bestelldaten."
      }, 400);
    }

    const transitions = {
      "Neu": "In Zubereitung",
      "In Zubereitung": "Abholbereit",
      "Abholbereit": "Abgeschlossen"
    };

    if (
      !Object.hasOwn(transitions, body.current_status) ||
      transitions[body.current_status] !== body.next_status
    ) {
      return antwort({
        error: "Ungültiger Statuswechsel."
      }, 400);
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
      "update_kitchen_device_order_status",
      {
        p_token: token,
        p_order_id: body.order_id,
        p_current_status: body.current_status,
        p_next_status: body.next_status
      }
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

      if (error.message === "Ungültiger Statuswechsel") {
        return antwort({
          error: "Ungültiger Statuswechsel."
        }, 400);
      }

      if (
        error.message ===
        "Bestellung nicht verfügbar oder Status geändert"
      ) {
        return antwort({
          error: "Bestellung nicht verfügbar oder Status geändert."
        }, 409);
      }

      return antwort({
        error: "Status konnte nicht geändert werden."
      }, 500);
    }

    return antwort({
      success: true,
      order: data
    });

  } catch {
    return antwort({
      error: "Serverfehler."
    }, 500);
  }
}
