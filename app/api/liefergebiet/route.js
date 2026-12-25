import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

function fehler(error, status = 400) {
  return Response.json(
    { lieferbar: false, error },
    { status }
  );
}

async function koordinaten(adresse, apiKey) {
  const url = new URL(
    "https://api.heigit.org/pelias/v1/search"
  );

  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("text", adresse);
  url.searchParams.set("boundary.country", "DE");
  url.searchParams.set("size", "1");

  const response = await fetch(url, {
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error("Geocoding fehlgeschlagen");
  }

  const data = await response.json();
  const punkt =
    data.features?.[0]?.geometry?.coordinates;

  if (
    !Array.isArray(punkt) ||
    punkt.length !== 2 ||
    !punkt.every(Number.isFinite)
  ) {
    return null;
  }

  return punkt;
}

export async function POST(request) {
  try {
    const body = await request.json();

    if (!body || typeof body !== "object") {
      return fehler("Ungültige Anfrage.");
    }

    const adresse = body.adresse;

    const slug =
      body.slug === undefined
        ? "doener-point"
        : body.slug;

    if (
      typeof slug !== "string" ||
      !/^[a-z0-9-]{1,100}$/.test(slug)
    ) {
      return fehler("Ungültiges Restaurant.");
    }

    if (
      typeof adresse !== "string" ||
      adresse.trim().length < 8 ||
      adresse.length > 300
    ) {
      return fehler(
        "Bitte vollständige Lieferadresse eingeben."
      );
    }

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      throw new Error("Datenbank nicht konfiguriert");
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

    const { data: restaurant, error } =
      await supabase
        .from("restaurants")
        .select(`
          id,
          address,
          delivery_enabled,
          max_delivery_km,
          min_order_amount,
          delivery_fees
        `)
        .eq("slug", slug)
        .eq("active", true)
        .maybeSingle();

    if (error) throw error;

    if (!restaurant) {
      return fehler(
        "Restaurant nicht verfügbar.",
        404
      );
    }

    if (restaurant.delivery_enabled !== true) {
      return fehler(
        "Dieses Restaurant bietet keine Lieferung an.",
        422
      );
    }

    const maxKm = Number(
      restaurant.max_delivery_km
    );

    const minOrder = Number(
      restaurant.min_order_amount
    );

    if (
      typeof restaurant.address !== "string" ||
      !restaurant.address.trim() ||
      !Number.isFinite(maxKm) ||
      maxKm <= 0 ||
      restaurant.min_order_amount == null ||
      !Number.isFinite(minOrder) ||
      minOrder < 0
    ) {
      return fehler(
        "Lieferbedingungen nicht konfiguriert.",
        503
      );
    }

    const fees = restaurant.delivery_fees;

    if (
      !Array.isArray(fees) ||
      fees.length === 0 ||
      !fees.every(stufe =>
        stufe &&
        typeof stufe.max_km === "number" &&
        Number.isFinite(stufe.max_km) &&
        stufe.max_km > 0 &&
        typeof stufe.fee === "number" &&
        Number.isFinite(stufe.fee) &&
        stufe.fee >= 0
      )
    ) {
      return fehler(
        "Liefergebühren nicht konfiguriert.",
        503
      );
    }

    const apiKey =
      process.env.OPENROUTESERVICE_API_KEY;

    if (!apiKey) {
      throw new Error("API-Schlüssel fehlt");
    }

    const start = await koordinaten(
      restaurant.address,
      apiKey
    );

    const ziel = await koordinaten(
      adresse.trim(),
      apiKey
    );

    if (!start || !ziel) {
      return fehler(
        "Adresse konnte nicht gefunden werden.",
        422
      );
    }

    const response = await fetch(
      "https://api.heigit.org/openrouteservice/v2/directions/driving-car",
      {
        method: "POST",
        headers: {
          Authorization: apiKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          coordinates: [start, ziel]
        }),
        cache: "no-store"
      }
    );

    if (!response.ok) {
      throw new Error(
        "Routenberechnung fehlgeschlagen"
      );
    }

    const data = await response.json();
    const meter =
      data.routes?.[0]?.summary?.distance;

    if (
      !Number.isFinite(meter) ||
      meter < 0
    ) {
      throw new Error(
        "Keine Fahrstrecke gefunden"
      );
    }

    const kilometer = Number(
      (meter / 1000).toFixed(2)
    );

    const lieferbar = meter <= maxKm * 1000;

    let liefergebuehr = null;

    if (lieferbar) {
      const stufe = [...fees]
        .sort((a, b) => a.max_km - b.max_km)
        .find(
          stufe => meter <= stufe.max_km * 1000
        );

      if (!stufe) {
        return fehler(
          "Liefergebühr nicht konfiguriert.",
          503
        );
      }

      liefergebuehr = stufe.fee;
    }

    return Response.json({
      lieferbar,
      entfernungKm: kilometer,
      maximaleEntfernungKm: maxKm,
      mindestbestellwert: minOrder,
      liefergebuehr,
      nachricht: lieferbar
        ? "Lieferadresse liegt im Liefergebiet."
        : "Leider liegt die Adresse außerhalb unseres Liefergebiets."
    });

  } catch (error) {
    console.error(
      "Liefergebietsprüfung:",
      error.message
    );

    return fehler(
      "Liefergebiet konnte nicht geprüft werden.",
      503
    );
  }
}
