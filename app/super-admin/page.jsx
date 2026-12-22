"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export default function SuperAdminPage() {
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState("");
  const [restaurants, setRestaurants] = useState([]);
  const [restaurantLoading, setRestaurantLoading] = useState(false);
  const [restaurantError, setRestaurantError] = useState("");
  const [showRestaurants, setShowRestaurants] = useState(false);

  useEffect(() => {
    let active = true;

    async function checkAccess() {
      try {
        const { data, error: sessionError } =
          await supabase.auth.getSession();

        if (!active) return;

        if (sessionError || !data.session) {
          window.location.replace("/super-admin/login");
          return;
        }

        const response = await fetch("/api/super-admin", {
          headers: {
            Authorization: `Bearer ${data.session.access_token}`
          },
          cache: "no-store"
        });

        const result = await response.json();

        if (!active) return;

        if (!response.ok || result.authorized !== true) {
          setError(result.error || "Kein Zugriff");
          return;
        }

        setAuthorized(true);
      } catch {
        if (active) setError("Verbindung fehlgeschlagen");
      } finally {
        if (active) setLoading(false);
      }
    }

    checkAccess();

    const { data: { subscription } } =
      supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_OUT") {
          active = false;
          setAuthorized(false);
          setRestaurants([]);
          window.location.replace("/super-admin/login");
        }
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function loadRestaurants() {
    setShowRestaurants(true);
    setRestaurantLoading(true);
    setRestaurantError("");
    setRestaurants([]);

    try {
      const { data, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !data.session) {
        window.location.replace("/super-admin/login");
        return;
      }

      const response = await fetch(
        "/api/super-admin/restaurants",
        {
          headers: {
            Authorization: `Bearer ${data.session.access_token}`
          },
          cache: "no-store"
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        window.location.replace("/super-admin/login");
        return;
      }

      if (response.status === 403) {
        setAuthorized(false);
        setError("Kein Zugriff");
        return;
      }

      if (!response.ok || result.success !== true) {
        setRestaurantError(
          result.error || "Restaurants konnten nicht geladen werden"
        );
        return;
      }

      setRestaurants(result.restaurants || []);

    } catch {
      setRestaurantError("Verbindung fehlgeschlagen");
    } finally {
      setRestaurantLoading(false);
    }
  }

  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setError("Abmeldung fehlgeschlagen");
      return;
    }

    setAuthorized(false);
    setRestaurants([]);
    window.location.replace("/super-admin/login");
  }

  if (loading) {
    return <p>Zugriff wird geprüft...</p>;
  }

  if (!authorized) {
    return <p>{error || "Kein Zugriff"}</p>;
  }

  return (
    <main style={{
      minHeight: "100vh",
      background: "#f1f5f9",
      padding: "30px",
      fontFamily: "Arial, sans-serif",
      color: "#0f172a"
    }}>
      <div style={{
        background: "#0f172a",
        color: "white",
        padding: "25px",
        borderRadius: "16px"
      }}>
        <h1>GastroPilot AI</h1>
        <h2>Super Admin Dashboard</h2>
        <p>Willkommen in der zentralen Verwaltung.</p>

        <button onClick={logout}>
          Abmelden
        </button>

        {error && <p>{error}</p>}
      </div>

      <div style={{
        display: "grid",
        gridTemplateColumns:
          "repeat(auto-fit, minmax(220px, 1fr))",
        gap: "20px",
        marginTop: "25px"
      }}>
        {[
          "Restaurants verwalten",
          "Restaurant hinzufügen",
          "Benutzer verwalten",
          "Abonnements",
          "Statistiken",
          "Systemeinstellungen"
        ].map((item) => (
          <section key={item} style={{
            background: "white",
            padding: "25px",
            borderRadius: "14px",
            boxShadow: "0 4px 12px #00000010"
          }}>
            <h3>{item}</h3>

            {item === "Restaurants verwalten" ? (
              <button
                onClick={loadRestaurants}
                disabled={restaurantLoading}
                style={buttonStyle}
              >
                Restaurants anzeigen
              </button>
            ) : (
              <p>In Vorbereitung</p>
            )}
          </section>
        ))}
      </div>

      {showRestaurants && (
        <section style={{
          background: "white",
          padding: "25px",
          borderRadius: "14px",
          marginTop: "25px"
        }}>
          <h2>Restaurantübersicht</h2>

          <button
            onClick={loadRestaurants}
            disabled={restaurantLoading}
            style={buttonStyle}
          >
            Aktualisieren
          </button>

          {restaurantLoading ? (
            <p>Restaurants werden geladen...</p>
          ) : restaurantError ? (
            <p style={{ color: "#dc2626" }}>
              {restaurantError}
            </p>
          ) : (
            <>
              <p>Restaurants: {restaurants.length}</p>

              {restaurants.length === 0 ? (
                <p>Keine Restaurants vorhanden.</p>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    textAlign: "left"
                  }}>
                    <thead>
                      <tr>
                        <th style={cellStyle}>Restaurant</th>
                        <th style={cellStyle}>Slug</th>
                        <th style={cellStyle}>Status</th>
                        <th style={cellStyle}>Erstellt am</th>
                      </tr>
                    </thead>

                    <tbody>
                      {restaurants.map((restaurant) => (
                        <tr key={restaurant.id}>
                          <td style={cellStyle}>
                            {restaurant.name}
                          </td>

                          <td style={cellStyle}>
                            {restaurant.slug}
                          </td>

                          <td style={{
                            ...cellStyle,
                            color: restaurant.active
                              ? "#15803d"
                              : "#dc2626"
                          }}>
                            {restaurant.active
                              ? "Aktiv"
                              : "Inaktiv"}
                          </td>

                          <td style={cellStyle}>
                            {restaurant.created_at
                              ? new Date(
                                  restaurant.created_at
                                ).toLocaleDateString("de-DE")
                              : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}

const buttonStyle = {
  background: "#2563eb",
  color: "white",
  border: "none",
  padding: "12px 18px",
  borderRadius: "8px",
  cursor: "pointer"
};

const cellStyle = {
  padding: "14px",
  borderBottom: "1px solid #e2e8f0"
};
