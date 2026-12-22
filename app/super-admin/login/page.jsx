"use client";

import { useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export default function SuperAdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function login(e) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email,
          password
        });

      if (loginError || !data.session) {
        setError("Anmeldung fehlgeschlagen.");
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
        await supabase.auth.signOut({ scope: "local" });
        setError("Kein Super Admin Zugriff.");
        return;
      }

      window.location.replace("/super-admin");

    } catch {
      setError("Verbindung fehlgeschlagen.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "#0f172a",
      padding: "20px",
      fontFamily: "Arial, sans-serif"
    }}>
      <form onSubmit={login} style={{
        width: "100%",
        maxWidth: "400px",
        background: "white",
        color: "#0f172a",
        padding: "30px",
        borderRadius: "20px",
        boxSizing: "border-box"
      }}>
        <h1>GastroPilot AI</h1>
        <h2>Super Admin Login</h2>
        <p>Zentrale Systemverwaltung</p>

        <input
          type="email"
          placeholder="E-Mail-Adresse"
          autoComplete="username"
          aria-label="E-Mail-Adresse"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          style={inputStyle}
        />

        <input
          type="password"
          placeholder="Passwort"
          autoComplete="current-password"
          aria-label="Passwort"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          style={inputStyle}
        />

        {error && (
          <p role="alert" style={{ color: "#dc2626" }}>
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          style={{
            width: "100%",
            padding: "15px",
            background: "#2563eb",
            color: "white",
            border: "none",
            borderRadius: "10px",
            fontSize: "16px",
            cursor: "pointer"
          }}
        >
          {loading ? "Wird geprüft..." : "Anmelden"}
        </button>
      </form>
    </main>
  );
}

const inputStyle = {
  width: "100%",
  padding: "14px",
  marginBottom: "15px",
  border: "1px solid #cbd5e1",
  borderRadius: "10px",
  boxSizing: "border-box",
  fontSize: "16px"
};
