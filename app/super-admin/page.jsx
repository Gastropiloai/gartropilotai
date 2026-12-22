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

  useEffect(() => {
    async function checkAccess() {
      try {
        const { data, error: sessionError } =
          await supabase.auth.getSession();

        if (sessionError || !data.session) {
          window.location.replace("/login");
          return;
        }

        const response = await fetch("/api/super-admin", {
          headers: {
            Authorization: `Bearer ${data.session.access_token}`
          },
          cache: "no-store"
        });

        const result = await response.json();

        if (!response.ok || result.authorized !== true) {
          setError(result.error || "Kein Zugriff");
          return;
        }

        setAuthorized(true);
      } catch {
        setError("Verbindung fehlgeschlagen");
      } finally {
        setLoading(false);
      }
    }

    checkAccess();

    const { data: { subscription } } =
      supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_OUT") {
          setAuthorized(false);
          window.location.replace("/login");
        }
      });

    return () => subscription.unsubscribe();
  }, []);

  async function logout() {
    const { error } = await supabase.auth.signOut();
    if (error) {
      setError("Abmeldung fehlgeschlagen");
      return;
    }
    setAuthorized(false);
    window.location.replace("/login");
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
            <p>In Vorbereitung</p>
          </section>
        ))}
      </div>
    </main>
  );
}
