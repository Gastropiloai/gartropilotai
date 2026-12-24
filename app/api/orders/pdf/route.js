import { createClient } from "@supabase/supabase-js";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export const runtime = "nodejs";

function fail(message, status = 400) {
  return Response.json({ error: message }, { status });
}

function dateKey(date) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(date);
}

function validDate(value) {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const d = new Date(value + "T00:00:00Z");
  return !isNaN(d.getTime()) &&
    d.toISOString().slice(0, 10) === value;
}

function berlinMidnight(value) {
  const utc = new Date(value + "T00:00:00Z");
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    timeZoneName: "longOffset"
  }).formatToParts(utc);

  const offset = parts.find(
    p => p.type === "timeZoneName"
  ).value.replace("GMT", "") || "+00:00";

  return new Date(value + "T00:00:00" + offset);
}

function money(value) {
  return Number(value || 0).toFixed(2)
    .replace(".", ",") + " EUR";
}

export async function POST(request) {
  try {
    const token = request.headers
      .get("authorization")?.match(/^Bearer (.+)$/i)?.[1];

    if (!token) {
      return fail("Nicht angemeldet.", 401);
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        global: {
          headers: { Authorization: `Bearer ${token}` }
        },
        auth: {
          persistSession: false,
          autoRefreshToken: false
        }
      }
    );

    const { data: auth, error: authError } =
      await supabase.auth.getUser(token);

    if (authError || !auth?.user) {
      return fail("Keine Berechtigung.", 401);
    }

    const { data: membership, error: membershipError } =
      await supabase
        .from("restaurant_users")
        .select("restaurant_id, restaurants(name)")
        .eq("user_id", auth.user.id)
        .maybeSingle();

    if (membershipError || !membership?.restaurant_id) {
      return fail("Restaurant nicht zugeordnet.", 403);
    }

    const { from, to } = await request.json();

    if (!validDate(from) || !validDate(to) || from > to) {
      return fail("Ungültiger Zeitraum.");
    }

    const today = dateKey(new Date());
    const minimum = new Date(today + "T00:00:00Z");
    const day = minimum.getUTCDate();

    minimum.setUTCDate(1);
    minimum.setUTCMonth(minimum.getUTCMonth() - 3);

    const lastDay = new Date(Date.UTC(
      minimum.getUTCFullYear(),
      minimum.getUTCMonth() + 1, 0
    )).getUTCDate();

    minimum.setUTCDate(Math.min(day, lastDay));

    const earliest = minimum.toISOString().slice(0, 10);

    if (from < earliest || to > today) {
      return fail("Maximal die letzten 3 Monate erlaubt.");
    }

    const nextDay = new Date(to + "T00:00:00Z");
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);

    const start = berlinMidnight(from).toISOString();
    const end = berlinMidnight(
      nextDay.toISOString().slice(0, 10)
    ).toISOString();

    const orders = [];
    let lastId = null;

    while (true) {
      let query = supabase
        .from("orders")
        .select("id, created_at, order_type, items, total_amount, status, archived_at")
        .eq("restaurant_id", membership.restaurant_id)
        .gte("created_at", start)
        .lt("created_at", end)
        .order("id", { ascending: true })
        .limit(500);

      if (lastId !== null) {
        query = query.gt("id", lastId);
      }

      const { data, error } = await query;

      if (error) throw error;
      if (!data?.length) break;

      orders.push(...data);
      lastId = data[data.length - 1].id;
    }

    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

    let page;
    let y;

    function newPage() {
      page = pdf.addPage([595, 842]);
      y = 800;

      page.drawText("GastroPilot AI", {
        x: 40, y, size: 20, font: bold,
        color: rgb(0.08, 0.4, 0.2)
      });

      y -= 35;
    }

    function line(text, size = 11, strong = false) {
      const selectedFont = strong ? bold : font;

      const safe = Array.from(String(text ?? ""))
        .map(c => {
          try {
            selectedFont.encodeText(c);
            return c;
          } catch {
            return "?";
          }
        }).join("");

      let part = "";

      function draw(value) {
        if (y < 45) newPage();

        page.drawText(value, {
          x: 40, y, size, font: selectedFont
        });

        y -= size + 6;
      }

      for (const char of safe) {
        if (selectedFont.widthOfTextAtSize(
          part + char, size
        ) > 515) {
          draw(part);
          part = "";
        }
        part += char;
      }

      draw(part);
    }

    newPage();

    line("Restaurant: " +
      (membership.restaurants?.name || "Restaurant"), 15, true);

    line("Bestellübersicht", 14, true);
    line("Zeitraum: " + from + " bis " + to);
    line("Bestellungen insgesamt: " + orders.length);

    let completedTotal = 0;

    for (const order of orders) {
      y -= 12;

      line("Bestellung #" + order.id, 13, true);

      line(new Date(order.created_at).toLocaleString(
        "de-DE", { timeZone: "Europe/Berlin" }
      ));

      line("Art: " + order.order_type);
      line("Status: " + order.status);

      if (order.archived_at) {
        line("Archiviert: Ja");
      }

      for (const item of Array.isArray(order.items)
        ? order.items : []) {

        line(
          item.quantity + " x " +
          item.name + " - " + money(item.price) +
          " pro Stück"
        );
      }

      line("Bestellwert: " + money(order.total_amount),
        11, true);

      if (order.status === "Abgeschlossen") {
        completedTotal += Number(order.total_amount || 0);
      }
    }

    y -= 20;

    line("Gesamtwert abgeschlossener Bestellungen:",
      12, true);

    line(money(completedTotal), 16, true);

    const bytes = await pdf.save();

    return new Response(bytes, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition":
          `attachment; filename="Bestellungen_${from}_${to}.pdf"`,
        "Cache-Control": "private, no-store"
      }
    });

  } catch (error) {
    console.error("PDF export:", error);
    return fail("PDF konnte nicht erstellt werden.", 500);
  }
}
