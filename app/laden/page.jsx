
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const RESTAURANT_ID =
  "81b53a90-8608-4913-9548-727fc64c08a5";

export default function Laden() {
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadMenu() {
      try {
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

        const [categoryResult, itemResult] =
          await Promise.all([
            supabase
              .from("menu_categories")
              .select("id, name")
              .eq("restaurant_id", RESTAURANT_ID)
              .eq("active", true)
              .order("name"),

            supabase
              .from("menu_items")
              .select("id, category_id, name, price")
              .eq("restaurant_id", RESTAURANT_ID)
              .eq("active", true)
              .order("name")
          ]);

        if (categoryResult.error)
          throw categoryResult.error;

        if (itemResult.error)
          throw itemResult.error;

        setCategories(categoryResult.data || []);
        setItems(itemResult.data || []);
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
        <h2>Deneme Restaurant</h2>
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
                <strong>{item.name}</strong>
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
