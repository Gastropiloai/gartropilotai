import { createClient } from "@supabase/supabase-js";
import { POST as pruefeLiefergebiet } from "../liefergebiet/route";

export const runtime = "nodejs";

function fehler(error, status = 400) {
  return Response.json({ error }, { status });
}

export async function POST(request) {
  try {
    const body = await request.json();

    if (!body || typeof body !== "object") {
      return fehler("Ungültige Bestellung.");
    }

    const slug = body.slug;

    if (
      typeof slug !== "string" ||
      !/^[a-z0-9-]{1,100}$/.test(slug)
    ) {
      return fehler("Ungültiges Restaurant.");
    }

    const art = body.order_type;

    if (!["Abholung", "Lieferung", "Im Laden"].includes(art)) {
      return fehler("Ungültige Bestellart.");
    }

    if (
      typeof body.customer_name !== "string" ||
      !body.customer_name.trim() ||
      body.customer_name.length > 150 ||
      typeof body.customer_phone !== "string" ||
      !body.customer_phone.trim() ||
      body.customer_phone.length > 50
    ) {
      return fehler("Ungültige Kundendaten.");
    }

    if (
      !Array.isArray(body.items) ||
      body.items.length === 0 ||
      body.items.length > 100
    ) {
      return fehler("Ungültiger Warenkorb.");
    }

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return fehler("Datenbank nicht konfiguriert.", 500);
    }

    const supabase = createClient(
      supabaseUrl,
      supabaseKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false
        }
      }
    );

    const { data: restaurant, error: restaurantError } =
      await supabase
        .from("restaurants")
        .select("id, delivery_enabled, min_order_amount")
        .eq("slug", slug)
        .eq("active", true)
        .maybeSingle();

    if (restaurantError) throw restaurantError;

    if (!restaurant) {
      return fehler("Restaurant nicht verfügbar.", 404);
    }

   const ids = new Set();
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

for (const item of body.items) {
  if (
    !item ||
    typeof item.id !== "string" ||
    !uuidPattern.test(item.id) ||
    !Number.isInteger(item.quantity) ||
    item.quantity < 1 ||
    item.quantity > 99
  ) {
    return fehler("Ungültiges Produkt oder Menge.");
  }

  const optionIds = item.option_ids === undefined
    ? []
    : item.option_ids;

  if (
    !Array.isArray(optionIds) ||
    optionIds.length > 100 ||
    optionIds.some(id =>
      typeof id !== "string" || !uuidPattern.test(id)
    ) ||
    new Set(optionIds.map(id => id.toLowerCase())).size
      !== optionIds.length
  ) {
    return fehler("Ungültige Produktoptionen.");
  }

  ids.add(item.id.toLowerCase());
}

    const { data: produkte, error: produktError } =
      await supabase
        .from("menu_items")
        .select("id, name, price, category_id")
        .eq("restaurant_id", restaurant.id)
        .eq("active", true)
        .in("id", [...ids]);

    if (produktError) throw produktError;

    if (!produkte || produkte.length !== ids.size) {
      return fehler("Ein Produkt ist nicht verfügbar.", 409);
    }

  const { data: menu, error: menuError } =
  await supabase.rpc("get_public_menu", {
    p_slug: slug
  });

if (menuError) throw menuError;

if (
  !menu?.restaurant ||
  menu.restaurant.id !== restaurant.id ||
  !Array.isArray(menu.items)
) {
  return fehler("Speisekarte nicht verfügbar.", 409);
}

const produktMap = new Map(
  menu.items.map(p => [String(p.id).toLowerCase(), p])
);

let warenwert = 0;
const items = [];

for (const item of body.items) {
  const produkt = produktMap.get(item.id.toLowerCase());

  if (!produkt || produkt.price == null) {
    return fehler("Produkt nicht verfügbar.", 409);
  }

  const grundpreis = Math.round(Number(produkt.price) * 100);

  if (!Number.isSafeInteger(grundpreis) || grundpreis < 0) {
    return fehler("Ungültiger Produktpreis.", 503);
  }

  const selectedIds = new Set(
    (item.option_ids || []).map(id => id.toLowerCase())
  );

  const selectedOptions = [];
  let aufpreis = 0;

  for (const group of produkt.option_groups || []) {
    let anzahl = 0;

    for (const option of group.options || []) {
      const optionId = String(option.id).toLowerCase();

      if (!selectedIds.has(optionId)) continue;

      const extra = Math.round(Number(option.extra_price) * 100);

      if (
        option.extra_price == null ||
        !Number.isSafeInteger(extra) ||
        extra < 0
      ) {
        return fehler("Ungültiger Optionspreis.", 503);
      }

      anzahl++;
      aufpreis += extra;

      selectedOptions.push({
        id: option.id,
        group_name: group.name,
        name: option.name,
        extra_price: extra / 100
      });

      selectedIds.delete(optionId);
    }

    if (
      anzahl < group.min_selections ||
      anzahl > group.max_selections
    ) {
      return fehler(
        `Ungültige Auswahl: ${group.name}.`
      );
    }
  }

  if (selectedIds.size > 0) {
    return fehler(
      "Eine Produktoption ist nicht verfügbar.",
      409
    );
  }

  const preis = grundpreis + aufpreis;

  warenwert += preis * item.quantity;

  if (!Number.isSafeInteger(warenwert)) {
    return fehler("Ungültiger Bestellwert.");
  }

  items.push({
    id: produkt.id,
    name: produkt.name,
    quantity: item.quantity,
    base_price: grundpreis / 100,
    price: preis / 100,
    options: selectedOptions
  });
}

    let liefergebuehr = 0;
    let lieferadresse = null;
    let tisch = null;

    if (art === "Im Laden") {
      tisch = body.table_number;

      if (
        !Number.isInteger(tisch) ||
        tisch < 1 ||
        tisch > 20
      ) {
        return fehler("Ungültige Tischnummer.");
      }
    }

    if (art === "Lieferung") {
      if (restaurant.delivery_enabled !== true) {
        return fehler("Dieses Restaurant bietet keine Lieferung an.");
      }

      const minimum = Math.round(
        Number(restaurant.min_order_amount) * 100
      );

      if (
        restaurant.min_order_amount == null ||
        !Number.isSafeInteger(minimum) ||
        minimum < 0
      ) {
        return fehler("Lieferbedingungen nicht konfiguriert.", 503);
      }

      if (warenwert < minimum) {
        return fehler(
          `Mindestbestellwert: ${(minimum / 100).toFixed(2)} Euro.`
        );
      }

      if (
        typeof body.delivery_address !== "string" ||
        body.delivery_address.trim().length < 8 ||
        body.delivery_address.length > 300
      ) {
        return fehler("Ungültige Lieferadresse.");
      }

      lieferadresse = body.delivery_address.trim();

      const pruefung = await pruefeLiefergebiet(
        new Request("http://localhost/api/liefergebiet", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            slug,
            adresse: lieferadresse
          })
        })
      );

      const ergebnis = await pruefung.json();

      if (!pruefung.ok) {
        return fehler(
          ergebnis.error || "Lieferadresse konnte nicht geprüft werden.",
          pruefung.status
        );
      }

      if (ergebnis.lieferbar !== true) {
        return fehler("Adresse außerhalb des Liefergebiets.");
      }

      if (
        typeof ergebnis.liefergebuehr !== "number" ||
        !Number.isFinite(ergebnis.liefergebuehr) ||
        ergebnis.liefergebuehr < 0
      ) {
        return fehler("Ungültige Liefergebühr.", 503);
      }

      liefergebuehr = Math.round(
        ergebnis.liefergebuehr * 100
      );
    }

    const gesamtpreis =
      (warenwert + liefergebuehr) / 100;

    if (
      typeof body.total_amount !== "number" ||
      !Number.isFinite(body.total_amount) ||
      Math.abs(body.total_amount - gesamtpreis) > 0.001
    ) {
      return fehler(
        "Bestellpreis hat sich geändert. Bitte erneut prüfen.",
        409
      );
    }

    const { data, error } = await supabase
      .from("orders")
      .insert([{
        restaurant_id: restaurant.id,
        order_type: art,
        table_number: tisch,
        items,
        total_amount: gesamtpreis,
        delivery_address: lieferadresse,
        delivery_fee: liefergebuehr / 100,
        status: "Neu",
        customer_name: body.customer_name.trim(),
        customer_phone: body.customer_phone.trim(),
        notes: typeof body.notes === "string"
          ? body.notes.trim().slice(0, 1000)
          : null
      }])
      .select("id")
      .single();

    if (error) throw error;

    return Response.json({
      success: true,
      order_id: data.id,
      total_amount: gesamtpreis,
      delivery_fee: liefergebuehr / 100
    });

  } catch (error) {
    console.error("Bestellfehler:", error);

    return fehler(
      "Bestellung konnte nicht gespeichert werden.",
      500
    );
  }
}
