"use client";

import { useEffect, useState, useRef } from "react";
const columns = [
  {
    status: "Neu",
    color: "#dc2626",
    next: "In Zubereitung",
    button: "Zubereitung starten"
  },
  {
    status: "In Zubereitung",
    color: "#ca8a04",
    next: "Abholbereit",
    button: "Als bereit markieren"
  },
  {
    status: "Abholbereit",
    color: "#16a34a",
    next: "Abgeschlossen",
    button: "Abschließen"
  }
];

export default function KitchenPage() {
  const [orders, setOrders] = useState([]);
  const [restaurant, setRestaurant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [connection, setConnection] = useState("Verbindung...");
  const [sound, setSound] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const audioRef = useRef(null);
  const seenOrders = useRef(null);
  const refreshRef = useRef(null);

  function playSound() {
    const audio = audioRef.current;

    if (!audio || audio.state !== "running") return;

    const oscillator = audio.createOscillator();
    const gain = audio.createGain();

    oscillator.type = "sine";
    oscillator.frequency.value = 880;

    gain.gain.setValueAtTime(0.2, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      audio.currentTime + 0.7
    );

    oscillator.connect(gain);
    gain.connect(audio.destination);

    oscillator.start();
    oscillator.stop(audio.currentTime + 0.7);
  }

  async function enableSound() {
    try {
      const AudioContext =
        window.AudioContext || window.webkitAudioContext;

      if (!AudioContext) {
        throw new Error("Ton wird nicht unterstützt.");
      }

      if (!audioRef.current) {
        audioRef.current = new AudioContext();
      }

      await audioRef.current.resume();
      setSound(true);
      playSound();
    } catch {
      setActionError("Ton konnte nicht aktiviert werden.");
    }
  }

  useEffect(() => {
    let active = true;
    let running = false;
    const controller = new AbortController();

    async function refreshOrders() {
      if (!active || running) return;
      running = true;
      try {
        const response = await fetch("/api/display/orders", {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal
        });
        if (!active) return;
        if (response.status === 401 || response.status === 403) {
          setOrders([]);
          setRestaurant(null);
          window.location.replace("/display-pair");
          return;
        }
        const data = await response.json();
        if (!active) return;
        if (!response.ok) throw new Error(data.error || "Serverfehler.");
        if (!data.restaurant || !Array.isArray(data.orders)) {
          throw new Error("Ungültige Serverantwort.");
        }
        const rows = data.orders;
        if (seenOrders.current && rows.some(order =>
          order.status === "Neu" && !seenOrders.current.has(order.id)
        )) playSound();
        seenOrders.current = new Set(rows.map(order => order.id));
        setRestaurant(data.restaurant);
        setOrders(rows);
        setConnection("Automatische Aktualisierung");
        setError("");
      } catch (err) {
        if (active) {
          setOrders([]);
          setRestaurant(null);
          setConnection("Verbindung unterbrochen");
          setError(err.message);
        }
      } finally {
        running = false;
        if (active) setLoading(false);
      }
    }

    refreshRef.current = refreshOrders;
    refreshOrders();
    const timer = setInterval(refreshOrders, 5000);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
      refreshRef.current = null;
      if (audioRef.current) {
        audioRef.current.close().catch(() => {});
        audioRef.current = null;
      }
    };
  }, []);

  async function updateStatus(order, next) {
    if (busyRef.current || !restaurant || error ||
        order.restaurant_id !== restaurant.id) return;
    const column = columns.find(c => c.status === order.status);
    if (!column || column.next !== next) return;
    busyRef.current = true;
    setBusy(true);
    setActionError("");
    try {
      const response = await fetch("/api/display/orders", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: order.id,
          current_status: order.status,
          next_status: next
        })
      });
      if (response.status === 401 || response.status === 403) {
        setOrders([]);
        setRestaurant(null);
        window.location.replace("/display-pair");
        return;
      }
      const data = await response.json();
      if (!response.ok || data.success !== true ||
          data.order?.id !== order.id || data.order?.status !== next) {
        throw new Error(data.error || "Status konnte nicht geändert werden.");
      }
      setOrders(previous => previous.flatMap(item =>
        item.id !== order.id || item.status !== order.status ? [item] :
        next === "Abgeschlossen" ? [] : [{ ...item, status: next }]
      ));
    } catch (err) {
      setActionError(err.message);
    } finally {
      await refreshRef.current?.();
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function fullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setActionError("Vollbild wird nicht unterstützt.");
    }
  }

  const buttonStyle = {
    padding: "12px 18px",
    border: 0,
    borderRadius: 8,
    background: "#334155",
    color: "white",
    fontSize: 16,
    fontWeight: "bold",
    cursor: "pointer"
  };

  return (
    <main style={{
      minHeight: "100vh",
      background: "#0f172a",
      color: "#ffffff",
      padding: 20,
      boxSizing: "border-box",
      fontFamily: "Arial, sans-serif"
    }}>

      <header style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 16,
        marginBottom: 24
      }}>

        <div>
          <h1 style={{ margin: 0, fontSize: 32 }}>
            GastroPilot AI
          </h1>

          <h2 style={{ margin: "8px 0" }}>
            Küchenmonitor
            {restaurant && ` – ${restaurant.name}`}
          </h2>

          {restaurant && (
            <p style={{
              color: connection === "Live verbunden"
                ? "#4ade80"
                : "#facc15"
            }}>
              ● {connection}
            </p>
          )}
        </div>

        {restaurant && (
          <div style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 10
          }}>

            <button
              style={buttonStyle}
              onClick={enableSound}
            >
              {sound ? "🔔 Ton testen" : "🔔 Ton aktivieren"}
            </button>

            <button
              style={buttonStyle}
              onClick={fullscreen}
            >
              Vollbild
            </button>

            <button
              style={buttonStyle}
              onClick={() => refreshRef.current?.()}
            >
              Aktualisieren
            </button>



          </div>
        )}
      </header>

      {loading && (
        <p>Bestellungen werden geladen...</p>
      )}

      {(error || actionError) && (
        <p role="alert" style={{
          background: "#991b1b",
          padding: 16,
          borderRadius: 8
        }}>
          Fehler: {error || actionError}
        </p>
      )}

      {!restaurant && !loading && (
        <a href="/display-pair" style={{ color: "#ffffff" }}>
          Zur Gerätekopplung
        </a>
      )}

      {restaurant && !loading && !error && (
        <div className="kitchenGrid">

          {columns.map(column => {
            const list = orders.filter(
              order => order.status === column.status
            );

            return (
              <section key={column.status} style={{
                background: "#1e293b",
                borderRadius: 12,
                padding: 12,
                minWidth: 0
              }}>

                <h2 style={{
                  background: column.color,
                  color: "#ffffff",
                  borderRadius: 8,
                  padding: 16,
                  marginTop: 0,
                  textAlign: "center"
                }}>
                  {column.status} ({list.length})
                </h2>

                {list.length === 0 && (
                  <p style={{
                    textAlign: "center",
                    color: "#94a3b8"
                  }}>
                    Keine Bestellungen
                  </p>
                )}

                {list.map(order => (
                  <article key={order.id} style={{
                    background: "#ffffff",
                    color: "#111827",
                    borderRadius: 10,
                    borderLeft: `7px solid ${column.color}`,
                    padding: 18,
                    marginBottom: 14,
                    overflowWrap: "anywhere"
                  }}>

                    <h2 style={{
                      fontSize: 34,
                      margin: "0 0 10px"
                    }}>
                      #{order.id}
                    </h2>

                    <p style={{ fontSize: 18 }}>
                      {new Date(order.created_at)
                        .toLocaleString("de-DE")}
                    </p>

                    <strong style={{ fontSize: 22 }}>
                      {order.order_type}
                      {order.table_number
                        ? ` – Tisch ${order.table_number}`
                        : ""}
                    </strong>

                    <ul style={{
                      fontSize: 24,
                      fontWeight: "bold",
                      lineHeight: 1.6,
                      paddingLeft: 24
                    }}>
                      {Array.isArray(order.items) &&
                        order.items.map((item, index) => (
                         <li key={index} style={{ marginBottom: 12 }}>
  {item.quantity} × {item.name}
  {Array.isArray(item.options) &&
    item.options.map((option, optionIndex) => (
      <div
        key={optionIndex}
        style={{
          marginLeft: 16,
          marginTop: 4,
          fontSize: 20,
          fontWeight: 600,
          color: "#b45309"
        }}
      >
        + {option.name}
      </div>
    ))}
</li>
                        ))}
                    </ul>

                    {order.notes && (
                      <div style={{
                        background: "#fef3c7",
                        color: "#92400e",
                        padding: 12,
                        borderRadius: 8,
                        fontSize: 20,
                        marginBottom: 16
                      }}>
                        <strong>Hinweise:</strong>
                        <p>{order.notes}</p>
                      </div>
                    )}

                    <button

                      disabled={busy}
                      onClick={() => updateStatus(order, column.next)}
                      style={{
                        ...buttonStyle,
                        background: column.color,
                        width: "100%",
                        fontSize: 18,
                        opacity: busy ? 0.5 : 1
                      }}
                    >
                      {column.button}
                    </button>

                  </article>
                ))}

              </section>
            );
          })}

        </div>
      )}

      <style jsx>{`
        .kitchenGrid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
          align-items: start;
        }

        @media (max-width: 800px) {
          .kitchenGrid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

    </main>
  );
}
