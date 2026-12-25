"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

export default function Laden() {
  const [restaurant, setRestaurant] = useState(null);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadMenu() {
      try {
        const slug = new URLSearchParams(
          window.location.search
        ).get("slug")?.trim();

        if (!slug) {
          setError("Kein Restaurant ausgewählt.");
          return;
        }

        const supabase = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
          {
            auth: {
              persistSession: false,
              autoRefreshToken: false,
              detectSessionInUrl: false
            }
          }
        );

        const { data, error: menuError } =
          await supabase.rpc("get_public_menu", {
            p_slug: slug
          });

        if (menuError) throw menuError;

        if (!data?.restaurant) {
          setError("Restaurant derzeit nicht verfügbar.");
          return;
        }

        setRestaurant(data.restaurant);
        setCategories(data.categories || []);
        setItems(data.items || []);
      } catch (err) {
        setError("Speisekarte konnte nicht geladen werden.");
      } finally {
        setLoading(false);
      }
    }

    loadMenu();
  }, []);
  return (
    <main style={{
      maxWidth: 900,
      margin: "auto",
      padding: 20,
      fontFamily: "Arial, sans-serif"
    }}>
      <header style={{
        background: "#111827",
        color: "white",
        padding: 24,
        borderRadius: 16
      }}>
        <h1>GastroPilot AI</h1>
        <h2>{restaurant?.name || "Restaurant"}</h2>
        <p>Digitale Speisekarte</p>
      </header>

      {loading && <p>Speisekarte wird geladen...</p>}

      {error && (
        <p style={{ color: "red" }}>{error}</p>
      )}

      {!loading && !error && items.length === 0 && (
        <p>Keine aktiven Produkte vorhanden.</p>
      )}

      {!loading && !error && categories.map(category => (
        <section key={category.id}>
          <h2>{category.name}</h2>

          {items
            .filter(item => item.category_id === category.id)
            .map(item => (
              <div key={item.id} style={{
                padding: 18,
                marginBottom: 10,
                background: "#f1f5f9",
                color: "#172033",
                borderRadius: 12,
                display: "flex",
                justifyContent: "space-between",
                gap: 12
              }}>
                <div>
  <strong>{item.name}</strong>
  {item.description && (
    <div style={{
      fontSize: 13,
      color: "#64748b",
      marginTop: 5
    }}>
      {item.description}
    </div>
  )}
</div>
                <strong>
                  {Number(item.price).toLocaleString(
                    "de-DE",
                    {
                      style: "currency",
                      currency: "EUR"
                    }
                  )}
                </strong>
              </div>
            ))}
        </section>
      ))}

      <footer style={{ marginTop: 30 }}>
        GastroPilot AI – Testversion
        <p>Bestellungen sind noch nicht aktiviert.</p>
      </footer>
    </main>
  );
}
