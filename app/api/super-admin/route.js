import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

export async function GET(request) {
  const token = request.headers.get("authorization");

  if (!token?.startsWith("Bearer ")) {
    return Response.json(
      { error: "Nicht angemeldet" },
      { status: 401 }
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    return Response.json(
      { error: "Server configuration missing" },
      { status: 500 }
    );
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
    return Response.json(
      { error: "Nicht angemeldet" },
      { status: 401 }
    );
  }

  const { data: admin, error: adminError } =
    await supabase
      .from("super_admins")
      .select("user_id")
      .eq("user_id", data.user.id)
      .maybeSingle();

  if (adminError) {
    return Response.json(
      { error: "Prüfung fehlgeschlagen" },
      { status: 500 }
    );
  }

  if (!admin) {
    return Response.json(
      { error: "Kein Zugriff" },
      { status: 403 }
    );
  }

  return Response.json({ authorized: true });
}
