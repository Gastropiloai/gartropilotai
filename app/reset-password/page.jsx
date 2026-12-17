"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: false,
      detectSessionInUrl: true,
      flowType: "implicit",
    },
  }
);

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [message, setMessage] = useState("");
  const [mode, setMode] = useState("checking");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(
      window.location.hash.substring(1)
    );

    const { data } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === "PASSWORD_RECOVERY" && session) {
          setMode("reset");
          setMessage("");
        }
      }
    );

    supabase.auth.getSession().then(({ data }) => {
      if (params.get("error")) {
        setMessage("Link ungültig oder abgelaufen.");
        setMode("request");
      } else if (
        data.session &&
        params.get("type") === "recovery"
      ) {
        setMode("reset");
      } else {
        setMode((old) =>
          old === "checking" ? "request" : old
        );
      }
    });

    return () => data.subscription.unsubscribe();
  }, []);

  async function sendLink(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      const { error } =
        await supabase.auth.resetPasswordForEmail(
          email.trim(),
          {
            redirectTo:
              window.location.origin + "/reset-password",
          }
        );

      setMessage(
        error
          ? "Versand fehlgeschlagen. Bitte später versuchen."
          : "Bitte prüfen Sie Ihr E-Mail-Postfach."
      );
    } catch {
      setMessage("Verbindungsfehler.");
    } finally {
      setLoading(false);
    }
  }

  async function savePassword(e) {
    e.preventDefault();

    if (password !== repeat) {
      setMessage("Die Passwörter stimmen nicht überein.");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password,
      });

      if (error) {
        setMessage("Passwort konnte nicht geändert werden.");
        return;
      }

      setPassword("");
      setRepeat("");
      setMode("success");
      setMessage("Passwort erfolgreich geändert!");
      await supabase.auth.signOut();
    } catch {
      setMessage("Verbindungsfehler. Bitte erneut prüfen.");
    } finally {
      setLoading(false);
    }
  }

  const inputStyle = {
    width: "100%",
    padding: 14,
    marginBottom: 15,
    borderRadius: 8,
    border: "1px solid #ccc",
    boxSizing: "border-box",
    fontSize: 16,
  };

  const buttonStyle = {
    width: "100%",
    padding: 15,
    background: "#166534",
    color: "white",
    border: "none",
    borderRadius: 8,
    fontSize: 16,
    cursor: "pointer",
  };

  return (
    <main
      style={{
        maxWidth: 420,
        margin: "80px auto",
        padding: 25,
        fontFamily: "Arial, sans-serif",
      }}
    >
      <h1>GastroPilot AI</h1>
      <h2>Passwort zurücksetzen</h2>

      {mode === "checking" && <p>Bitte warten...</p>}

      {mode === "request" && (
        <form onSubmit={sendLink}>
          <input
            type="email"
            placeholder="E-Mail-Adresse"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={inputStyle}
            required
          />

          <button style={buttonStyle} disabled={loading}>
            {loading ? "Bitte warten..." : "Link senden"}
          </button>
        </form>
      )}

      {mode === "reset" && (
        <form onSubmit={savePassword}>
          <input
            type="password"
            placeholder="Neues Passwort"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            style={inputStyle}
            required
          />

          <input
            type="password"
            placeholder="Passwort wiederholen"
            autoComplete="new-password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            minLength={8}
            style={inputStyle}
            required
          />

          <button style={buttonStyle} disabled={loading}>
            {loading ? "Bitte warten..." : "Passwort speichern"}
          </button>
        </form>
      )}

      {message && <p role="status">{message}</p>}

      <p>
        <a href="/login">Zurück zum Login</a>
      </p>
    </main>
  );
}
