import { createClient } from "@supabase/supabase-js";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message, status = 400) {
  return Response.json(
    { error: message },
    {
      status,
      headers: { "Cache-Control": "no-store" }
    }
  );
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
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) return false;

  const date = new Date(value + "T00:00:00Z");

  return !isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function berlinMidnight(value) {
  const utc = new Date(value + "T00:00:00Z");

  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    timeZoneName: "longOffset"
  });

  let result = utc;

  for (let i = 0; i < 3; i++) {
    const offset = formatter
      .formatToParts(result)
      .find(p => p.type === "timeZoneName")
      .value.replace("GMT", "") || "+00:00";

    result = new Date(value + "T00:00:00" + offset);
  }

  return result;
}

function money(value) {
  return Number(value || 0).toLocaleString("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + " EUR";
}

export async function POST(request) {
  try {
    const token = request.headers
      .get("authorization")
      ?.match(/^Bearer (.+)$/i)?.[1];

    if (!token) {
      return fail("Nicht angemeldet.", 401);
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !key) {
      return fail("Server configuration missing.", 500);
    }

    const supabase = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });

    const { data: auth, error: authError } =
      await supabase.auth.getUser(token);

    if (authError || !auth?.user) {
      return fail("Nicht angemeldet.", 401);
    }

    const { data: admin, error: adminError } =
      await supabase
        .from("super_admins")
        .select("user_id")
        .eq("user_id", auth.user.id)
        .maybeSingle();

    if (adminError) {
      console.error("PDF Admin Prüfung:", adminError);
      return fail("Berechtigungsprüfung fehlgeschlagen.", 500);
    }

    if (!admin) {
      return fail("Keine Super-Admin-Berechtigung.", 403);
    }

    const body = await request.json().catch(() => null);

    if (!body) {
      return fail("Ungültige Anfrage.");
    }

    const { restaurant_id, from, to } = body;

    if (
      typeof restaurant_id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(restaurant_id)
    ) {
      return fail("Ungültiges Restaurant.");
    }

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
      minimum.getUTCMonth() + 1,
      0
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

    const { data: restaurant, error: restaurantError } =
      await supabase
        .from("restaurants")
        .select("id, name, slug")
        .eq("id", restaurant_id)
        .maybeSingle();

    if (restaurantError) {
      console.error("PDF Restaurant:", restaurantError);
      return fail("Restaurant konnte nicht geladen werden.", 500);
    }

    if (!restaurant) {
      return fail("Restaurant nicht gefunden.", 404);
    }

    const orders = [];
    let lastId = null;

    while (true) {
      let query = supabase
        .from("orders")
        .select(
          "id, created_at, order_type, status, items, total_amount, delivery_fee, archived_at"
        )
        .eq("restaurant_id", restaurant_id)
        .gte("created_at", start)
        .lt("created_at", end)
        .order("id", { ascending: true })
        .limit(500);

      if (lastId !== null) {
        query = query.gt("id", lastId);
      }

      const { data, error } = await query;

      if (error) {
        console.error("PDF Bestellungen:", error);
        return fail("Bestellungen konnten nicht geladen werden.", 500);
      }

      if (!data?.length) break;

      orders.push(...data);

      if (orders.length > 10000) {
        return fail("Bitte einen kürzeren Zeitraum auswählen.");
      }

      lastId = data[data.length - 1].id;
    }

    const completed = orders.filter(
      o => o.status === "Abgeschlossen"
    );

    const active = orders.filter(
      o => !o.archived_at &&
        o.status !== "Abgeschlossen"
    );

    const archived = orders.filter(
      o => o.archived_at
    );

    const revenue = completed.reduce(
      (sum, o) =>
        sum + Math.round(Number(o.total_amount || 0) * 100),
      0
    ) / 100;

    const deliveryFees = completed.reduce(
      (sum, o) =>
        sum + Math.round(Number(o.delivery_fee || 0) * 100),
      0
    ) / 100;

    const pdf = await PDFDocument.create();

    const font = await pdf.embedFont(
      StandardFonts.Helvetica
    );

    const bold = await pdf.embedFont(
      StandardFonts.HelveticaBold
    );

    let page;
    let y;

    function newPage() {
      page = pdf.addPage([595, 842]);
      y = 800;

      page.drawText("GastroPilot AI", {
        x: 40,
        y,
        size: 22,
        font: bold,
        color: rgb(0.08, 0.4, 0.2)
      });

      y -= 30;

      page.drawText("Super Admin - Statistikbericht", {
        x: 40,
        y,
        size: 13,
        font
      });

      y -= 35;
    }

    function line(text, size = 11, strong = false) {
      const selectedFont = strong ? bold : font;

      const safe = Array.from(
        String(text ?? "").replace(/[\r\n\t]/g, " ")
      ).map(char => {
        try {
          selectedFont.encodeText(char);
          return char;
        } catch {
          return "?";
        }
      }).join("");

      let part = "";

      function draw(value) {
        if (y < 45) newPage();

        page.drawText(value, {
          x: 40,
          y,
          size,
          font: selectedFont
        });

        y -= size + 6;
      }

      for (const char of safe) {
        if (
          selectedFont.widthOfTextAtSize(
            part + char, size
          ) > 515
        ) {
          draw(part);
          part = "";
        }

        part += char;
      }

      draw(part);
    }

    newPage();

    line("Restaurant: " + restaurant.name, 16, true);
    line("Zeitraum: " + from + " bis " + to);

    y -= 15;

    line("Bestellstatistik", 15, true);
    line("Bestellungen insgesamt: " + orders.length);
    line("Aktiv: " + active.length);
    line("Abgeschlossen: " + completed.length);
    line("Archiviert: " + archived.length);

    y -= 10;

    line("Bestellwert abgeschlossen:", 12, true);
    line(money(revenue), 19, true);
    line("Davon Liefergebühren: " + money(deliveryFees));

    y -= 20;

    line("Detaillierte Bestellübersicht", 14, true);

    if (orders.length === 0) {
      line("Keine Bestellungen im ausgewählten Zeitraum.");
    }

    for (const order of orders) {
      if (y < 130) newPage();

      y -= 12;

      line("Bestellung #" + order.id, 13, true);

      line(
        new Date(order.created_at).toLocaleString(
          "de-DE",
          { timeZone: "Europe/Berlin" }
        )
      );

      line("Bestellart: " + order.order_type);
      line("Status: " + order.status);

      line(
        "Archiviert: " +
        (order.archived_at ? "Ja" : "Nein")
      );

      for (const item of Array.isArray(order.items)
        ? order.items : []) {
        line(
          item.quantity + " x " +
          item.name + " - " +
          money(item.price) + " pro Stück"
        );
      }

      line("Liefergebühr: " + money(order.delivery_fee));

      line(
        "Gesamt: " + money(order.total_amount),
        12,
        true
      );
    }

    const pages = pdf.getPages();

    pages.forEach((p, index) => {
      p.drawText(
        `GastroPilot AI | Seite ${index + 1} / ${pages.length}`,
        {
          x: 40,
          y: 22,
          size: 9,
          font,
          color: rgb(0.4, 0.4, 0.4)
        }
      );
    });

    const bytes = await pdf.save();

    const filename = String(
      restaurant.slug || restaurant_id
    ).replace(/[^a-zA-Z0-9_-]/g, "_");

    return new Response(bytes, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition":
          `attachment; filename="Statistik_${filename}_${from}_${to}.pdf"`,
        "Cache-Control": "private, no-store"
      }
    });

  } catch (error) {
    console.error("Super Admin PDF:", error);

    return fail(
      "Statistik-PDF konnte nicht erstellt werden.",
      500
    );
  }
}
