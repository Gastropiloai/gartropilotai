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
export async function POST(request) {
  try {
    const token = request.headers.get("authorization");

    if (!token?.startsWith("Bearer ")) {
      return reply({ error: "Nicht angemeldet" }, 401);
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !key) {
      return reply({
        error: "Server configuration missing"
      }, 500);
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
      return reply({
        error: "Prüfung fehlgeschlagen"
      }, 500);
    }

    if (!admin) {
      return reply({ error: "Kein Zugriff" }, 403);
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return reply({
        error: "Ungültige Eingabedaten"
      }, 400);
    }

    const name =
      typeof body?.name === "string"
        ? body.name.trim()
        : "";

    const slug =
      typeof body?.slug === "string"
        ? body.slug.trim().toLowerCase()
        : "";

    if (!name || name.length > 120) {
      return reply({
        error: "Ungültiger Restaurantname"
      }, 400);
    }

    if (
      !slug ||
      slug.length > 80 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
    ) {
      return reply({
        error: "Ungültiger Slug"
      }, 400);
    }

    const { data: existing, error: checkError } =
      await supabase
        .from("restaurants")
        .select("id")
        .eq("slug", slug)
        .maybeSingle();

    if (checkError) {
      return reply({
        error: "Slug-Prüfung fehlgeschlagen"
      }, 500);
    }

    if (existing) {
      return reply({
        error: "Dieser Slug ist bereits vergeben"
      }, 409);
    }

    const { data: restaurant, error: insertError } =
      await supabase
        .from("restaurants")
        .insert({
          name,
          slug,
          active: false
        })
        .select("id, name, slug, active, created_at")
        .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return reply({
          error: "Restaurant bereits vorhanden"
        }, 409);
      }

      return reply({
        error: "Restaurant konnte nicht erstellt werden"
      }, 500);
    }

    return reply({
      success: true,
      restaurant
    }, 201);

  } catch {
    return reply({
      error: "Interner Serverfehler"
    }, 500);
  }
}
export async function PATCH(request) {
  try {
    const token = request.headers.get("authorization");

    if (!token?.startsWith("Bearer ")) {
      return reply({ error: "Nicht angemeldet" }, 401);
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !key) {
      return reply({
        error: "Server configuration missing"
      }, 500);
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
      return reply({
        error: "Prüfung fehlgeschlagen"
      }, 500);
    }

    if (!admin) {
      return reply({ error: "Kein Zugriff" }, 403);
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return reply({
        error: "Ungültige Eingabedaten"
      }, 400);
    }

    const id = body?.id;
    const active = body?.active;

    if (
      typeof id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ||
      typeof active !== "boolean"
    ) {
      return reply({
        error: "Ungültige Restaurantdaten"
      }, 400);
    }

    const { data: restaurant, error: updateError } =
      await supabase
        .from("restaurants")
        .update({ active })
        .eq("id", id)
        .select("id, name, slug, active, created_at")
        .maybeSingle();

    if (updateError) {
      return reply({
        error: "Status konnte nicht geändert werden"
      }, 500);
    }

    if (!restaurant) {
      return reply({
        error: "Restaurant nicht gefunden"
      }, 404);
    }

    return reply({
      success: true,
      restaurant
    });

  } catch {
    return reply({
      error: "Interner Serverfehler"
    }, 500);
  }
}
