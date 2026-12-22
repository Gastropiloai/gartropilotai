import { createClient } from "@supabase/supabase-js";
import { POST as pruefeLiefergebiet } from "../liefergebiet/route";

export const runtime = "nodejs";

const produkte = new Map([
  [1, ["Döner Hähnchen groß", 750]],
  [2, ["Döner Kalb groß", 800]],
  [3, ["Döner Gemischt groß", 800]],
  [4, ["Döner Hähnchen mini", 500]],
  [5, ["Lahmacun", 700]],
  [6, ["Lahmacun mit Dönerfleisch", 900]],
  [7, ["Pizza Margherita", 800]],
  [8, ["Pizza Salami", 900]],
  [9, ["Pizza Tonno", 950]],
  [10, ["Pizza Döner", 1000]],
  [11, ["Cola 0,33 l", 250]],
  [12, ["Fanta 0,33 l", 250]],
  [13, ["Sprite 0,33 l", 250]],
  [14, ["Ayran", 200]]
]);

function fehler(error, status = 400) {
  return Response.json({ error }, { status });
}

export async function POST(request) {
  try {
    const body = await request.json();

    if (!body || typeof body !== "object") {
      return fehler("Ungültige Bestellung.");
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
      body.items.length > 14
    ) {
      return fehler("Ungültiger Warenkorb.");
    }

    let warenwert = 0;
    const items = [];
    const ids = new Set();

    for (const item of body.items) {
      if (!item || typeof item !== "object") {
        return fehler("Ungültiges Produkt.");
      }

      const produkt = produkte.get(item.id);
      const menge = item.quantity;

      if (
        !produkt ||
        ids.has(item.id) ||
        !Number.isInteger(menge) ||
        menge < 1 ||
        menge > 99
      ) {
        return fehler("Ungültiges Produkt oder Menge.");
      }

      ids.add(item.id);

      const [name, preis] = produkt;

      warenwert += preis * menge;

      items.push({
        id: item.id,
        name,
        quantity: menge,
        price: preis / 100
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
      if (warenwert < 2000) {
        return fehler("Mindestbestellwert: 20 Euro.");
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
            adresse: lieferadresse
          })
        })
      );

      const ergebnis = await pruefung.json();

      if (!pruefung.ok) {
        return fehler(
          "Lieferadresse konnte nicht geprüft werden.",
          pruefung.status === 503 ? 503 : 422
        );
      }

      const km = ergebnis.entfernungKm;

      if (
        ergebnis.lieferbar !== true ||
        !Number.isFinite(km) ||
        km < 0 ||
        km > 7
      ) {
        return fehler("Adresse außerhalb des Liefergebiets.");
      }

      if (km <= 2) liefergebuehr = 200;
      else if (km <= 4) liefergebuehr = 300;
      else if (km <= 5) liefergebuehr = 400;
      else liefergebuehr = 500;
    }

    const gesamtpreis = (warenwert + liefergebuehr) / 100;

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

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return fehler("Datenbank nicht konfiguriert.", 500);
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data: restaurant, error: restaurantError } =
      await supabase
        .from("restaurants")
        .select("id")
        .eq("slug", "doener-point")
        .eq("active", true)
        .single();

    if (restaurantError || !restaurant) {
      return fehler("Restaurant nicht verfügbar.", 503);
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
