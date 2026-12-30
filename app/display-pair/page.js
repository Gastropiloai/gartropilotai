"use client";

import { useEffect, useState } from "react";

async function getDisplayTarget() {
  const response = await fetch("/api/display/session", {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store"
  });

  if (response.status === 401) {
    return null;
  }

  const data = await response.json();

  if (!response.ok || data.success !== true) {
    throw new Error(
      data.error || "Geräteprüfung fehlgeschlagen."
    );
  }

  if (data.device_type === "kitchen") {
    return "/kueche";
  }

  if (data.device_type === "pickup") {
    return "/abholmonitor";
  }

  throw new Error("Unbekannter Gerätetyp.");
}

export default function DisplayPairPage() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [checking, setChecking] = useState(true);
  const [needsPairing, setNeedsPairing] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function checkSession() {
      try {
        const target = await getDisplayTarget();

        if (cancelled) return;

        if (target) {
          setSuccess(true);
          window.location.replace(target);
          return;
        }

        setNeedsPairing(true);

      } catch (err) {
        if (!cancelled) {
          setError(err.message);
        }
      } finally {
        if (!cancelled) {
          setChecking(false);
        }
      }
    }

    checkSession();

    return () => {
      cancelled = true;
    };
  }, []);

  async function connect(event) {
    event.preventDefault();

    if (busy || success || checking || !needsPairing) {
      return;
    }

    const value = code.trim().toUpperCase();

    if (!/^[0-9A-F]{16}$/.test(value)) {
      setError("Bitte gültigen Kopplungscode eingeben.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/display/pair", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ code: value })
      });

      const data = await response.json();

      if (!response.ok || data.success !== true) {
        throw new Error(
          data.error || "Verbindung fehlgeschlagen."
        );
      }

      setSuccess(true);
      setNeedsPairing(false);
      setCode("");

      const target = await getDisplayTarget();

      if (!target) {
        throw new Error(
          "Gerätesitzung konnte nicht bestätigt werden."
        );
      }

      window.location.replace(target);

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{
      minHeight: "100vh",
      background: "#0f172a",
      color: "#ffffff",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: 24,
      boxSizing: "border-box",
      fontFamily: "Arial, sans-serif"
    }}>
      <section style={{
        width: "100%",
        maxWidth: 460,
        background: "#1e293b",
        padding: 28,
        borderRadius: 16,
        boxSizing: "border-box"
      }}>
        <h1>GastroPilot AI</h1>
        <h2>Gerät verbinden</h2>

        {checking && (
          <p role="status">
            Gerätesitzung wird geprüft...
          </p>
        )}

        {!checking && !success && needsPairing && (
          <form onSubmit={connect}>
            <p>
              Bitte geben Sie den Kopplungscode ein.
            </p>

            <input
              type="text"
              aria-label="Kopplungscode"
              value={code}
              onChange={event =>
                setCode(event.target.value.toUpperCase())
              }
              maxLength={16}
              placeholder="Kopplungscode"
              autoComplete="off"
              spellCheck={false}
              disabled={busy}
              required
              style={{
                width: "100%",
                padding: 16,
                fontSize: 22,
                borderRadius: 8,
                boxSizing: "border-box",
                marginBottom: 16
              }}
            />

            <button
              type="submit"
              disabled={busy}
              style={{
                width: "100%",
                padding: 16,
                background: "#16a34a",
                color: "#ffffff",
                border: 0,
                borderRadius: 8,
                fontSize: 20,
                cursor: "pointer"
              }}
            >
              {busy ? "Verbindung läuft..." : "Verbinden"}
            </button>
          </form>
        )}

        {success && !error && (
          <div role="status">
            <h3 style={{ color: "#4ade80" }}>
              Gerät erfolgreich verbunden!
            </h3>
            <p>Bildschirm wird geöffnet...</p>
          </div>
        )}

        {error && (
          <div>
            <p role="alert" style={{ color: "#fca5a5" }}>
              {error}
            </p>

            {!needsPairing && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  width: "100%",
                  padding: 16,
                  background: "#2563eb",
                  color: "#ffffff",
                  border: 0,
                  borderRadius: 8,
                  fontSize: 18,
                  cursor: "pointer"
                }}
              >
                Erneut prüfen
              </button>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
