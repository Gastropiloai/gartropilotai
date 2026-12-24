import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function reply(body, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store"
    }
  });
}

async function authorize(request) {
  const token = request.headers.get("authorization");

  if (!token?.startsWith("Bearer ")) {
    return {
      response: reply({ error: "Nicht angemeldet" }, 401)
    };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    return {
      response: reply({ error: "Server configuration missing" }, 500)
    };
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
    return {
      response: reply({ error: "Nicht angemeldet" }, 401)
    };
  }

  const { data: admin, error: adminError } =
    await supabase
      .from("super_admins")
      .select("user_id")
      .eq("user_id", data.user.id)
      .maybeSingle();

  if (adminError) {
    return {
      response: reply({ error: "Prüfung fehlgeschlagen" }, 500)
    };
  }

  if (!admin) {
    return {
      response: reply({ error: "Kein Zugriff" }, 403)
    };
  }

  return { supabase };
}

export async function GET(request) {
  try {
    const auth = await authorize(request);

    if (auth.response) return auth.response;

    const supabase = auth.supabase;

    const page = Number(
      new URL(request.url).searchParams.get("page") || "1"
    );

    if (!Number.isSafeInteger(page) || page < 1) {
      return reply({ error: "Ungültige Seite" }, 400);
    }

    const perPage = 100;

    const { data, error } =
      await supabase.auth.admin.listUsers({
        page,
        perPage
      });

    if (error) {
      return reply({
        error: "Benutzer konnten nicht geladen werden"
      }, 500);
    }

    const users = (data.users || []).map(user => ({
      id: user.id,
      email: user.email,
      created_at: user.created_at,
      last_sign_in_at: user.last_sign_in_at
    }));

    const ids = users.map(user => user.id);

    let memberships = [];

    if (ids.length > 0) {
      const result = await supabase
        .from("restaurant_users")
        .select("user_id, restaurant_id, role")
        .in("user_id", ids)
        .limit(1000);

      if (result.error) {
        return reply({
          error: "Berechtigungen konnten nicht geladen werden"
        }, 500);
      }

      memberships = result.data || [];
    }

    return reply({
      success: true,
      users: users.map(user => ({
        ...user,
        memberships: memberships.filter(
          membership => membership.user_id === user.id
        )
      })),
      page,
      perPage,
      hasMore: users.length === perPage
    });

  } catch {
    return reply({
      error: "Interner Serverfehler"
    }, 500);
  }
}
