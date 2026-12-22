import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function reply(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store"
    }
  });
}

export async function GET(request) {
  try {
    const token = request.headers.get("authorization");

    if (!token?.startsWith("Bearer ")) {
      return reply({ error: "Nicht angemeldet" }, 401);
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !key) {
      return reply({ error: "Server configuration missing" }, 500);
    }

    const supabase = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });

    const { data, error } =
      await supabase.auth.getUser(token.slice(7));

    if (error || !data?.user) {
      return reply({ error: "Nicht angemeldet" }, 401);
    }

    const { data: admin, error: adminError } =
      await supabase
        .from("super_admins")
        .select("user_id")
        .eq("user_id", data.user.id)
        .maybeSingle();

    if (adminError) {
      return reply({ error: "Prüfung fehlgeschlagen" }, 500);
    }

    if (!admin) {
      return reply({ error: "Kein Zugriff" }, 403);
    }

    const { data: restaurants, error: restaurantError } =
      await supabase
        .from("restaurants")
        .select("id, name, slug, active, created_at")
        .order("created_at", { ascending: false });

    if (restaurantError) {
      return reply({
        error: "Restaurants konnten nicht geladen werden"
      }, 500);
    }

    return reply({
      success: true,
      restaurants: restaurants || []
    });

  } catch {
    return reply({ error: "Interner Serverfehler" }, 500);
  }
}
