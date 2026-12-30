import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(data, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Vary": "Authorization"
    }
  });
}

export async function GET(request) {
  try {
    const token = request.headers.get("authorization");

    if (!token?.startsWith("Bearer ")) {
      return json({ error: "Nicht angemeldet" }, 401);
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !key) {
      return json({
        error: "Server nicht konfiguriert"
      }, 500);
    }

    const supabase = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });

    const { data: auth, error: authError } =
      await supabase.auth.getUser(token.slice(7));

    if (authError || !auth?.user) {
      return json({ error: "Nicht angemeldet" }, 401);
    }

    const { data: admin, error: adminError } =
      await supabase
        .from("super_admins")
        .select("user_id")
        .eq("user_id", auth.user.id)
        .maybeSingle();

    if (adminError) {
      return json({
        error: "Prüfung fehlgeschlagen"
      }, 500);
    }

    if (!admin) {
      return json({ error: "Kein Zugriff" }, 403);
    }

    const restaurantId = new URL(request.url)
      .searchParams.get("restaurant_id");

    if (
      !restaurantId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(restaurantId)
    ) {
      return json({
        error: "Ungültige Restaurant-ID"
      }, 400);
    }

    const { data: restaurant, error: restaurantError } =
      await supabase
        .from("restaurants")
        .select("id, name, active")
        .eq("id", restaurantId)
        .maybeSingle();

    if (restaurantError) {
      return json({
        error: "Restaurant konnte nicht geladen werden"
      }, 500);
    }

    if (!restaurant) {
      return json({
        error: "Restaurant nicht gefunden"
      }, 404);
    }

    const { data: modules, error: moduleError } =
      await supabase
        .from("restaurant_modules")
        .select("module_key, enabled, screen_limit")
        .eq("restaurant_id", restaurantId)
        .order("module_key");

    if (moduleError) {
      return json({
        error: "Lizenzen konnten nicht geladen werden"
      }, 500);
    }

    const licenses = await Promise.all(
      ["kitchen", "pickup"].map(async (moduleKey) => {
        const module = (modules || []).find(
          m => m.module_key === moduleKey
        );

        const { count, error } = await supabase
          .from("display_devices")
          .select("*", {
            count: "exact",
            head: true
          })
          .eq("restaurant_id", restaurantId)
          .eq("device_type", moduleKey)
          .eq("active", true);

        if (error || count === null) {
          throw new Error("Device count failed");
        }

        const limit = module?.screen_limit ?? 0;
        const enabled = module?.enabled === true;

        return {
          module_key: moduleKey,
          configured: !!module,
          enabled,
          screen_limit: limit,
          used_screens: count,
          remaining_screens: enabled
            ? Math.max(0, limit - count)
            : 0
        };
      })
    );

    return json({
      success: true,
      restaurant,
      licenses
    });

  } catch {
    return json({
      error: "Interner Serverfehler"
    }, 500);
  }
}
