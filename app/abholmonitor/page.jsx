"use client";

import { useEffect, useState } from "react";

export default function Abholmonitor() {
  const [orders, setOrders] = useState([]);
  const [restaurant, setRestaurant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connection, setConnection] = useState(false);

  useEffect(() => {
    let active = true;
    let timer;
    const controller = new AbortController();

    async function refreshOrders() {
      try {
        const response = await fetch(
          "/api/display/pickup",
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
            signal: controller.signal
          }
        );

        if (!active) return;

        if (
          response.status === 401 ||
          response.status === 403
        ) {
          setOrders([]);
          setRestaurant(null);
          setConnection(false);
          active = false;
          window.location.replace("/display-pair");
          return;
        }

        const data = await response.json();

        if (!active) return;

        if (
          !response.ok ||
          !data.restaurant ||
          !Array.isArray(data.orders)
        ) {
          throw new Error("Verbindung nicht verfügbar.");
        }

        setRestaurant(data.restaurant);

        setOrders(
          data.orders.filter(
            order =>
              ["Abholung", "Im Laden"].includes(
                order.order_type
              ) &&
              ["In Zubereitung", "Abholbereit"].includes(
                order.status
              )
          )
        );

        setConnection(true);
        setError("");

      } catch {
        if (active) {
          setOrders([]);
          setRestaurant(null);
          setConnection(false);
          setError("Verbindung nicht verfügbar.");
        }
      } finally {
        if (active) {
          setLoading(false);
          timer = setTimeout(refreshOrders, 3000);
        }
      }
    }

    refreshOrders();

    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  async function fullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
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

  const columns = [
    {
      title: "In Zubereitung",
      color: "#eab308",
      textColor: "#111827",
      orders: orders.filter(
        order => order.status === "In Zubereitung"
      )
    },
    {
      title: "Abholbereit",
      color: "#16a34a",
      textColor: "#ffffff",
      orders: orders.filter(
        order => order.status === "Abholbereit"
      )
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

          {restaurant && (
            <h2 style={{ margin: "8px 0" }}>
              {restaurant.name}
            </h2>
          )}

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

        <button
          style={buttonStyle}
          onClick={fullscreen}
        >
          Vollbild
        </button>

      </header>

      <h2 style={{
        textAlign: "center",
        fontSize: "clamp(28px, 4vw, 56px)"
      }}>
        Ihre Bestellung
      </h2>

      {loading && (
        <p style={{ textAlign: "center" }}>
          Abholmonitor wird geladen...
        </p>
      )}

      {error && (
        <p role="alert" style={{
          textAlign: "center",
          color: "#fca5a5"
        }}>
          {error}
        </p>
      )}

      {!loading && !connection && (
        <p style={{ textAlign: "center" }}>
          <a
            href="/display-pair"
            style={{ color: "#ffffff" }}
          >
            Zur Gerätekopplung
          </a>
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
                    fontSize: "clamp(40px, 6vw, 100px)",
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
                      ? (
                        order.table_number != null
                          ? `Für Tisch ${order.table_number}`
                          : "Tischservice"
                      )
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
