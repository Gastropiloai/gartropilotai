import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

function antwort(body, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store"
    }
  });
}

export async function POST(request) {
  try {
    const origin = request.headers.get("origin");

    if (!origin || origin !== new URL(request.url).origin) {
      return antwort({ error: "Kein Zugriff." }, 403);
    }

    const contentType =
      request.headers.get("content-type") || "";

    if (!contentType.startsWith("application/json")) {
      return antwort({ error: "Ungültige Anfrage." }, 415);
    }

    const body = await request.json().catch(() => null);

    if (!body || typeof body.code !== "string") {
      return antwort({
        error: "Ungültiger Kopplungscode."
      }, 400);
    }

    const code = body.code.trim().toUpperCase();

    if (!/^[0-9A-F]{16}$/.test(code)) {
      return antwort({
        error: "Ungültiger Kopplungscode."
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

    const { data: token, error } =
      await supabase.rpc("pair_display_device", {
        p_code: code
      });

    if (error) {
      if (error.message === "Ungültiger Kopplungscode") {
        return antwort({
          error: "Kopplungscode ungültig oder abgelaufen."
        }, 401);
      }

      return antwort({
        error: "Kopplung fehlgeschlagen."
      }, 500);
    }

    if (
      typeof token !== "string" ||
      !/^[0-9a-f]{64}$/.test(token)
    ) {
      return antwort({
        error: "Gerätesitzung konnte nicht erstellt werden."
      }, 500);
    }

    const response = antwort({
      success: true
    });

    response.cookies.set(
      "__Host-gastropilot_display",
      token,
      {
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        path: "/",
        maxAge: 90 * 24 * 60 * 60
      }
    );

    return response;

  } catch {
    return antwort({
      error: "Kopplung fehlgeschlagen."
    }, 500);
  }
}
