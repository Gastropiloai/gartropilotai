"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  {
    auth: {
      storageKey: "gastropilot-display-auth",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false
    }
  }
);

export default function Abholmonitor() {
  const [slug, setSlug] = useState("");
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState("");
  const [connection, setConnection] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    const currentSlug = new URLSearchParams(
      window.location.search
    ).get("slug")?.trim();

    setSlug(currentSlug || "");

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setLoading(false);
    });

    const { data: { subscription } } =
      supabase.auth.onAuthStateChange(
        (event, newSession) => {
          if (!active) return;
          setSession(newSession);
          if (!newSession) {
            setOrders([]);
            setConnection(false);
          }
        }
      );

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session || !slug) return;

    let active = true;
    let timer;

    setOrders([]);
    setConnection(false);

    async function refreshOrders() {
      try {
        const { data, error } = await supabase
         .rpc("get_display_orders_v2", {
            p_slug: slug
          });

        if (!active) return;
        if (error) throw error;

        setOrders(data || []);
        setConnection(true);
        setError("");
      } catch {
        if (active) {
          setConnection(false);
          setOrders([]);
          setError(
            "Verbindung nicht verfügbar."
          );
        }
      } finally {
        if (active) {
          timer = setTimeout(
            refreshOrders, 3000
          );
        }
      }
    }

    refreshOrders();

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [session?.user?.id, slug]);

  async function login(event) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setError("");

    try {
      const { error } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        });

      if (error) throw error;

      setPassword("");
    } catch {
      setError("Anmeldung fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    const { error } =
      await supabase.auth.signOut({
        scope: "local"
      });

    if (error) {
      setError("Abmeldung fehlgeschlagen.");
    } else {
      setOrders([]);
      setConnection(false);
      setSession(null);
    }
  }

  async function fullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement
          .requestFullscreen();
      }
    } catch {
      setError("Vollbild nicht verfügbar.");
    }
  }

  const pageStyle = {
    minHeight: "100vh",
    background: "#0f172a",
    color: "#ffffff",
    padding: 24,
    boxSizing: "border-box",
    fontFamily: "Arial, sans-serif"
  };

  const buttonStyle = {
    background: "#334155",
    color: "white",
    border: "none",
    borderRadius: 10,
    padding: "14px 20px",
    fontSize: 16,
    cursor: "pointer"
  };

  const inputStyle = {
    width: "100%",
    padding: 15,
    marginBottom: 15,
    boxSizing: "border-box",
    borderRadius: 8,
    border: "1px solid #64748b",
    fontSize: 18,
    background: "white",
    color: "#111827"
  };

  if (loading) {
    return (
      <main style={pageStyle}>
        <h2>Abholmonitor wird geladen...</h2>
      </main>
    );
  }

  if (!slug) {
    return (
      <main style={pageStyle}>
        <h2>Kein Restaurant ausgewählt.</h2>
      </main>
    );
  }

  if (!session) {
    return (
      <main style={pageStyle}>
        <form
          onSubmit={login}
          style={{
            maxWidth: 420,
            margin: "10vh auto",
            background: "#1e293b",
            padding: 30,
            borderRadius: 16
          }}
        >
          <h1>GastroPilot AI</h1>
          <h2>Abholmonitor</h2>
          <p>Bitte mit dem Bildschirmkonto anmelden.</p>

          <input
            type="email"
            placeholder="E-Mail"
            value={email}
            onChange={e => setEmail(e.target.value)}
            style={inputStyle}
            required
          />

          <input
            type="password"
            placeholder="Passwort"
            value={password}
            onChange={e => setPassword(e.target.value)}
            style={inputStyle}
            required
          />

          <button
            type="submit"
            disabled={busy}
            style={{
              ...buttonStyle,
              background: "#15803d",
              width: "100%"
            }}
          >
            {busy ? "Bitte warten..." : "Anmelden"}
          </button>

          {error && (
            <p style={{ color: "#fca5a5" }}>
              {error}
            </p>
          )}
        </form>
      </main>
    );
  }

  const preparing = orders.filter(
    order => order.status === "In Zubereitung"
  );

  const ready = orders.filter(
    order => order.status === "Abholbereit"
  );

  const columns = [
    {
      title: "In Zubereitung",
      color: "#eab308",
      textColor: "#111827",
      orders: preparing
    },
    {
      title: "Abholbereit",
      color: "#16a34a",
      textColor: "#ffffff",
      orders: ready
    }
  ];

  return (
    <main style={pageStyle}>
      <header style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 15,
        marginBottom: 30
      }}>
        <div>
          <h1 style={{ margin: 0 }}>
            GastroPilot AI
          </h1>
          <p style={{
            color: connection
              ? "#4ade80"
              : "#fca5a5"
          }}>
            {connection
              ? "● Automatisch verbunden"
              : "● Verbindung wird geprüft"}
          </p>
        </div>

        <div style={{
          display: "flex",
          gap: 10
        }}>
          <button
            style={buttonStyle}
            onClick={fullscreen}
          >
            Vollbild
          </button>

          <button
            style={buttonStyle}
            onClick={logout}
          >
            Abmelden
          </button>
        </div>
      </header>

      <h2 style={{
        textAlign: "center",
        fontSize: "clamp(28px, 4vw, 56px)"
      }}>
        Ihre Bestellung
      </h2>

      {error && (
        <p style={{
          textAlign: "center",
          color: "#fca5a5"
        }}>
          {error}
        </p>
      )}

      <div style={{
        display: "grid",
        gridTemplateColumns:
          "repeat(2, minmax(0, 1fr))",
        gap: 20
      }}>
        {columns.map(column => (
          <section
            key={column.title}
            style={{
              background: "#1e293b",
              borderRadius: 16,
              minHeight: "60vh",
              overflow: "hidden"
            }}
          >
            <h2 style={{
              background: column.color,
              color: column.textColor,
              margin: 0,
              padding: 24,
              textAlign: "center",
              fontSize: "clamp(20px, 3vw, 44px)"
            }}>
              {column.title}
            </h2>

            <div style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(100px, 1fr))",
              gap: 16,
              padding: 24
            }}>
              {column.orders.map(order => (
                <div
                  key={order.order_number}
                  style={{
                    border: `3px solid ${column.color}`,
                    borderRadius: 12,
                    color: column.color,
                    background: "#0f172a",
                    padding: "24px 8px",
                    textAlign: "center",
                    fontSize:
                      "clamp(40px, 6vw, 100px)",
                    fontWeight: "bold"
                  }}
                >
              {order.order_number}

<div style={{
  fontSize: "clamp(18px, 2.5vw, 36px)",
  color: "#ffffff",
  marginTop: 10,
  fontWeight: "bold"
}}>
  {order.order_type === "Im Laden"
    ? (order.table_number
        ? `Für Tisch ${order.table_number}`
        : "Tischservice")
    : "Zum Abholen"}
</div>
                </div>
              ))}
            </div>

            {column.orders.length === 0 && (
              <p style={{
                textAlign: "center",
                color: "#94a3b8",
                fontSize: 20
              }}>
                {connection
                  ? "Keine Bestellungen"
                  : "Bitte warten..."}
              </p>
            )}
          </section>
        ))}
      </div>

      <footer style={{
        textAlign: "center",
        marginTop: 30,
        fontSize: 24
      }}>
        Vielen Dank für Ihre Bestellung!
      </footer>
    </main>
  );
}
