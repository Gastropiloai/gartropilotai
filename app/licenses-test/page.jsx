"use client";

import { useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export default function LicensesTestPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  async function runTest() {
    setLoading(true);
    setResult(null);

    try {
      const { data, error } =
        await supabase.auth.getSession();

      if (error || !data?.session) {
        setResult({
          message: "Keine aktive Anmeldung"
        });
        return;
      }

      const response = await fetch(
        "/api/super-admin/licenses?restaurant_id=81b53a90-8608-4913-9548-727fc64c08a5",
        {
          method: "GET",
          headers: {
            Authorization:
              `Bearer ${data.session.access_token}`
          },
          cache: "no-store",
          redirect: "error"
        }
      );

      const body = await response.json();

      setResult({
        user: data.session.user.email,
        status: response.status,
        response: body
      });

    } catch {
      setResult({
        message: "Test fehlgeschlagen"
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{
      maxWidth: 800,
      margin: "40px auto",
      padding: 25,
      fontFamily: "Arial, sans-serif"
    }}>
      <h1>GastroPilot AI</h1>
      <h2>Lizenz API – Sicherheitstest</h2>

      <p>Restaurant: Deneme</p>
      <p>Nur lesender Zugriff – keine Änderungen.</p>

      <button
        onClick={runTest}
        disabled={loading}
        style={{
          background: "#2563eb",
          color: "white",
          padding: "14px 24px",
          border: "none",
          borderRadius: 8,
          cursor: "pointer"
        }}
      >
        {loading ? "Wird geprüft..." : "Lizenz API testen"}
      </button>

      {result && (
        <pre style={{
          background: "#f1f5f9",
          padding: 20,
          borderRadius: 8,
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere"
        }}>
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </main>
  );
}
