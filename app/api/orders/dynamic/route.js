import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const body = await request.json();

    if (
      typeof body?.slug !== "string" ||
      !body.slug.trim() ||
      body.order_type !== "Abholung" ||
      !Array.isArray(body.items) ||
      body.items.length === 0 ||
      body.items.length > 100
    ) {
      return Response.json(
        { error: "Ungültige Bestellung." },
        { status: 400 }
      );
    }

    const supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );

    const { data, error } = await supabase.rpc(
      "get_public_menu",
      { p_slug: body.slug.trim() }
    );

    if (error) throw error;

    if (!data?.restaurant) {
      return Response.json(
        { error: "Restaurant nicht verfügbar." },
        { status: 404 }
      );
    }

    const produkte = new Map(
      data.items.map(item => [item.id, item])
    );

    const ids = new Set();
    const items = [];
    let total = 0;

    for (const item of body.items) {
      const produkt = produkte.get(item?.id);
      const menge = item?.quantity;

      if (
        !produkt ||
        ids.has(item.id) ||
        !Number.isInteger(menge) ||
        menge < 1 ||
        menge > 99
      ) {
        return Response.json(
          { error: "Ungültiges Produkt oder Menge." },
          { status: 400 }
        );
      }

      const preis = Math.round(Number(produkt.price) * 100);

      if (!Number.isSafeInteger(preis) || preis < 0) {
        throw new Error("Ungültiger Preis");
      }

      ids.add(item.id);
      total += preis * menge;

      items.push({
        id: produkt.id,
        name: produkt.name,
        quantity: menge,
        price: preis / 100
      });
    }

    return Response.json({
      success: true,
      test: true,
      restaurant_id: data.restaurant.id,
      restaurant_name: data.restaurant.name,
      items,
      total_amount: total / 100
    });

  } catch {
    return Response.json(
      { error: "Bestellung konnte nicht geprüft werden." },
      { status: 500 }
    );
  }
}
