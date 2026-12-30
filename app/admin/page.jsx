"use client";

import { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

const nextStatus = {
  Neu: "In Zubereitung",
  "In Zubereitung": "Abholbereit",
  Abholbereit: "Abgeschlossen"
};

function DeviceManagement() {
  const [devices, setDevices] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [code, setCode] = useState(null);

  async function loadDevices() {
    const { data, error } = await supabase.rpc("list_admin_display_devices");
    if (error) throw error;
    setDevices(data || []);
  }

  async function run(action, device) {
    if (busy) return;
    if (action === "revoke" && !window.confirm("Geräteverbindung wirklich trennen?")) return;
    setBusy(true);
    setError("");
    setCode(null);
    try {
      if (action === "pair") {
        const { data, error } = await supabase.rpc("create_display_pairing_code", { p_device_id: device.id });
        if (error) throw error;
        setCode({ value: data, name: device.device_name });
      } else if (action === "revoke") {
        const { data, error } = await supabase.rpc("revoke_display_device", { p_device_id: device.id });
        if (error) throw error;
        if (data !== true) throw new Error("Verbindung konnte nicht getrennt werden.");
      }
      await loadDevices();
    } catch (err) {
      setError(err.message || "Aktion fehlgeschlagen.");
      setDevices([]);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    run("refresh");
  }, []);

  useEffect(() => {
    if (!code) return;
    const timer = setTimeout(() => setCode(null), 300000);
    return () => clearTimeout(timer);
  }, [code]);

  const button = { background: "#166534", color: "white", border: 0, borderRadius: 8, padding: "10px 14px", margin: "4px 8px 4px 0" };
  return (
    <section style={{ border: "1px solid #ddd", borderRadius: 12, padding: 18, marginTop: 20 }}>
      <h2>Geräteverwaltung</h2>
      <button style={button} disabled={busy} onClick={() => run("refresh")}>Geräte aktualisieren</button>
      {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
      {busy && <p>Bitte warten...</p>}
      {!busy && !error && devices.length === 0 && <p>Keine Geräte vorhanden.</p>}
      {devices.map(device => (
        <article key={device.id} style={{ borderTop: "1px solid #ddd", padding: "12px 0" }}>
          <strong>{device.device_name}</strong>
          <p>{device.device_type === "kitchen" ? "Küchenmonitor" : device.device_type} – {device.active ? "Aktiviert" : "Nicht gekoppelt"}</p>
          <p>Zuletzt gesehen: {device.last_seen_at ? new Date(device.last_seen_at).toLocaleString("de-DE") : "–"}</p>
          {!device.active && <button style={button} disabled={busy} onClick={() => run("pair", device)}>Kopplungscode erstellen</button>}
          <button style={{ ...button, background: "#b91c1c" }} disabled={busy} onClick={() => run("revoke", device)}>Verbindung / Code widerrufen</button>
        </article>
      ))}
      {code && <div style={{ padding: 12, background: "#f0fdf4", overflowWrap: "anywhere" }}>
        <p>Kopplungscode für {code.name} (5 Minuten gültig, einmalig verwendbar):</p>
        <strong style={{ fontSize: 24 }}>{code.value}</strong>
        <p>Am Bildschirm unter /display-pair eingeben. Nicht weitergeben.</p>
        <button style={button} onClick={() => setCode(null)}>Code ausblenden</button>
      </div>}
    </section>
  );
}

export default function AdminPage() {
  const [activeSection, setActiveSection] = useState("overview");
  const menuItems = [
  { id: "overview", label: "Übersicht" },
  { id: "orders", label: "Bestellungen" },
  { id: "menu", label: "Speisekarte" },
  { id: "analytics", label: "Auswertungen" },
  { id: "devices", label: "Geräteverwaltung" },
  { id: "settings", label: "Einstellungen" },
  { id: "users", label: "Benutzer & Rollen" },
  { id: "profile", label: "Restaurant-Profil" },
  { id: "support", label: "Hilfe & Support" }
];
  const [orders, setOrders] = useState([]);
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [restaurantName, setRestaurantName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [restaurantId, setRestaurantId] = useState(null);
  const [logoUrl, setLogoUrl] = useState("");
  const [headerColor, setHeaderColor] = useState("#111827");
const [colorBusy, setColorBusy] = useState(false);
const [colorMessage, setColorMessage] = useState("");
  const [restaurantRole, setRestaurantRole] = useState("");
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState("");
  const [pdfFrom, setPdfFrom] = useState("");
  const [pdfTo, setPdfTo] = useState("");
  const [pdfLoading, setPdfLoading] = useState(false);

  async function loadOrders(id) {
    if (!id) {
      setOrders([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", id)
        .is("archived_at", null)
        .order("created_at", { ascending: false });

      if (error) throw error;

      setOrders(data || []);
    } catch (err) {
      setError(err.message);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        const { data, error } =
          await supabase.auth.getUser();

        if (!active) return;

        if (error || !data?.user) {
          window.location.replace("/login");
          return;
        }

        setUserEmail(data.user.email || "");

        const {
          data: membership,
          error: membershipError
        } = await supabase
          .from("restaurant_users")
          .select("restaurant_id, role, restaurants(name, logo_url, header_color))")
          .eq("user_id", data.user.id)
          .maybeSingle();

        if (!active) return;

        if (membershipError) throw membershipError;

        if (!membership?.restaurant_id) {
          setError("Kein Restaurant zugeordnet.");
          setLoading(false);
          return;
        }

        setRestaurantId(membership.restaurant_id);
        setRestaurantName(
          membership.restaurants?.name || "Restaurant"
        );
setLogoUrl(membership.restaurants?.logo_url || "");
        setHeaderColor(membership.restaurants?.header_color || "#111827");
setRestaurantRole(membership.role || "");
        setVerified(true);

        await loadOrders(membership.restaurant_id);

      } catch (err) {
        if (active) {
          setError(err.message);
          setLoading(false);
        }
      }
    }

    initialize();

    const { data: { subscription } } =
      supabase.auth.onAuthStateChange(event => {
        if (event === "SIGNED_OUT") {
          setOrders([]);
          setVerified(false);
          setRestaurantId(null);
          window.location.replace("/login");
        }
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);
useEffect(() => {
  if (!verified || !restaurantId || busy || loading) return;

  let active = true;
  let timer;

  async function refreshOrders() {
    try {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurantId)
        .is("archived_at", null)
        .order("created_at", { ascending: false });

      if (!active) return;
      if (error) throw error;

      setOrders(data || []);
    } catch (err) {
      if (active) setError(err.message);
    } finally {
      if (active) {
        timer = setTimeout(refreshOrders, 5000);
      }
    }
  }

  timer = setTimeout(refreshOrders, 5000);

  return () => {
    active = false;
    clearTimeout(timer);
  };
}, [verified, restaurantId, busy, loading]);
  async function downloadOrdersPDF() {
    if (!verified || !restaurantId || pdfLoading) return;

    if (!pdfFrom || !pdfTo || pdfFrom > pdfTo) {
      setError("Bitte einen gültigen Zeitraum auswählen.");
      return;
    }

    setPdfLoading(true);
    setError("");

    try {
      const { data } = await supabase.auth.getSession();

      if (!data.session) {
        throw new Error("Bitte erneut anmelden.");
      }

      const response = await fetch("/api/orders/pdf", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`
        },
        body: JSON.stringify({
          from: pdfFrom,
          to: pdfTo
        })
      });

      if (!response.ok) {
        throw new Error("PDF konnte nicht erstellt werden.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `Bestellungen_${pdfFrom}_${pdfTo}.pdf`;
      link.click();

      setTimeout(() => URL.revokeObjectURL(url), 1000);

    } catch (err) {
      setError(err.message);
    } finally {
      setPdfLoading(false);
    }
  }

  async function resetOrders() {
    if (!verified || !restaurantId || busy) return;

    if (!window.confirm(
      "Abgeschlossene Bestellungen zurücksetzen?"
    )) return;

    setBusy(true);
    setError("");

    try {
      const { error } = await supabase.rpc(
        "archive_completed_orders",
        { p_restaurant_id: restaurantId }
      );

      if (error) throw error;

      await loadOrders(restaurantId);

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(order) {
    const status = nextStatus[order.status];

    if (
      !verified ||
      !restaurantId ||
      !status ||
      busy ||
      order.restaurant_id !== restaurantId
    ) return;

    setBusy(true);
    setError("");

    try {
      const { data, error } = await supabase
        .from("orders")
        .update({ status })
        .eq("id", order.id)
        .eq("restaurant_id", restaurantId)
        .eq("status", order.status)
        .is("archived_at", null)
        .select("id, status")
        .single();

      if (error) throw error;

      setOrders(previous =>
        previous.map(item =>
          item.id === data.id
            ? { ...item, status: data.status }
            : item
        )
      );

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
async function saveHeaderColor() {
    if (!verified || !restaurantId ||
        restaurantRole !== "admin" || colorBusy) return;

    setColorBusy(true);
    setColorMessage("");

    try {
        const { error } = await supabase.rpc(
            "set_restaurant_header_color",
            {
                p_restaurant_id: String(restaurantId),
                p_header_color: headerColor
            }
        );

        if (error) throw error;

        setColorMessage("Farbe erfolgreich gespeichert.");
    } catch (err) {
        setColorMessage("Fehler: " + err.message);
    } finally {
        setColorBusy(false);
    }
}
  async function uploadLogo(event) {
  const file = event.target.files?.[0];
  event.target.value = "";

  if (!file || !verified || !restaurantId ||
      restaurantRole !== "admin" || logoBusy) return;

  setLogoError("");

  const extensions = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp"
  };

  const extension = extensions[file.type];

  if (!extension) {
    setLogoError("Nur PNG, JPG und WebP erlaubt.");
    return;
  }

  if (file.size > 2 * 1024 * 1024) {
    setLogoError("Das Logo darf maximal 2 MB groß sein.");
    return;
  }

  setLogoBusy(true);

  try {
    const path =
      `${restaurantId}/${crypto.randomUUID()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from("restaurant-logos")
      .upload(path, file, {
        contentType: file.type,
        upsert: false
      });

    if (uploadError) throw uploadError;

    const { error: saveError } = await supabase.rpc(
      "set_restaurant_logo",
      {
        p_restaurant_id: String(restaurantId),
        p_logo_path: path
      }
    );

    if (saveError) throw saveError;

    const { data } = supabase.storage
      .from("restaurant-logos")
      .getPublicUrl(path);

    setLogoUrl(data.publicUrl);

  } catch (err) {
    setLogoError(err.message);
  } finally {
    setLogoBusy(false);
  }
}

async function removeLogo() {
  if (!verified || !restaurantId ||
      restaurantRole !== "admin" || logoBusy) return;

  if (!window.confirm("Restaurant-Logo entfernen?")) return;

  setLogoBusy(true);
  setLogoError("");

  try {
    const { error } = await supabase.rpc(
      "set_restaurant_logo",
      {
        p_restaurant_id: String(restaurantId),
        p_logo_path: null
      }
    );

    if (error) throw error;

    setLogoUrl("");

  } catch (err) {
    setLogoError(err.message);
  } finally {
    setLogoBusy(false);
  }
}
  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setError(error.message);
    } else {
      window.location.replace("/login");
    }
  }

  function money(value) {
    return Number(value || 0).toLocaleString("de-DE", {
      style: "currency",
      currency: "EUR"
    });
  }

  if (!verified) {
    return (
      <main style={{ padding: 24 }}>
        {error ? (
          <>
            <p style={{ color: "red" }}>{error}</p>
            <button onClick={logout}>Abmelden</button>
          </>
        ) : (
          <p>Anmeldung wird geprüft...</p>
        )}
      </main>
    );
  }

  return (
  <main style={{
  marginLeft: 260,
  padding: 24,
  minHeight: "100vh",
  background: "#f4f6f8",
  color: "#172033",
  fontFamily: "Arial, sans-serif",
  boxSizing: "border-box"
}}>
<aside
  style={{
    position: "fixed",
    top: 0,
    left: 0,
    bottom: 0,
    width: 260,
    background: "#111827",
    color: "#ffffff",
    padding: "24px 12px",
    boxSizing: "border-box",
    overflowY: "auto",
    zIndex: 100
  }}
>
  <div style={{ padding: "0 12px 28px" }}>
    <h2 style={{ margin: 0, fontSize: 25 }}>
      GastroPilot{" "}
      <span style={{ color: "#22c55e" }}>AI</span>
    </h2>

    <p style={{ fontSize: 11, color: "#cbd5e1" }}>
      Bestell-, Küchen- & Managementsystem
    </p>
  </div>

  <nav>
    {menuItems
      .filter(item =>
        restaurantRole === "admin" ||
        !["devices", "settings", "users", "profile"].includes(item.id)
      )
      .map(item => (
        <button
          key={item.id}
          type="button"
          onClick={() => setActiveSection(item.id)}
          style={{
            display: "block",
            width: "100%",
            padding: "15px 14px",
            marginBottom: 6,
            border: "none",
            borderRadius: 8,
            textAlign: "left",
            fontSize: 16,
            fontWeight: 500,
            cursor: "pointer",
            color: "#ffffff",
            background:
              activeSection === item.id
                ? "#15803d"
                : "transparent"
          }}
        >
          {item.label}
        </button>
      ))}
  </nav>
</aside>
      <header className="adminHeader">
        <div className="restaurantInfo">
        <div style={{
  display: "flex",
  alignItems: "center",
  gap: 14
}}>
  {logoUrl && (
    <img
      src={logoUrl}
      alt={`${restaurantName} Logo`}
      style={{
        width: 58,
        height: 58,
        objectFit: "contain",
        borderRadius: "50%"
      }}
    />
  )}

  <div>
    <h2 style={{
      margin: 0,
      fontSize: 26,
      fontWeight: 700
    }}>
      {restaurantName}
    </h2>

    <p style={{
      margin: "4px 0 0",
      fontSize: 14,
      color: "#64748b"
    }}>
      {restaurantRole === "admin"
        ? "Restaurant Admin"
        : "Restaurant Mitarbeiter"}
    </p>
  </div>
</div>

{restaurantRole === "admin" && (
  <div style={{ marginTop: 10 }}>
    <label
      style={{
        display: "inline-block",
        background: "#166534",
        color: "white",
        padding: "8px 12px",
        borderRadius: 6,
        cursor: logoBusy ? "not-allowed" : "pointer",
        fontSize: 13
      }}
    >
      {logoBusy
        ? "Bitte warten..."
        : logoUrl
          ? "Logo ändern"
          : "Logo hochladen"}

      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={uploadLogo}
        disabled={logoBusy}
        style={{ display: "none" }}
      />
    </label>

    {logoUrl && (
      <button
        type="button"
        onClick={removeLogo}
        disabled={logoBusy}
        style={{
          background: "#b91c1c",
          color: "white",
          border: "none",
          borderRadius: 6,
          padding: "8px 12px",
          marginLeft: 6,
          cursor: "pointer"
        }}
      >
        Logo entfernen
      </button>
    )}

    {logoError && (
      <p role="alert" style={{ color: "red" }}>
        {logoError}
      </p>
    )}
  </div>
)}
          {restaurantRole === "admin" && (
    <div style={{ marginTop: 15 }}>
        <label>
            Hintergrundfarbe
            <input
                type="color"
                value={headerColor}
                disabled={colorBusy}
                onChange={e => {
                    setHeaderColor(e.target.value);
                    setColorMessage("");
                }}
                style={{
                    marginLeft: 10,
                    cursor: "pointer"
                }}
            />
        </label>

        <button
            type="button"
            onClick={saveHeaderColor}
            disabled={colorBusy}
            style={{
                background: "#166534",
                color: "white",
                border: "none",
                borderRadius: 6,
                padding: "8px 12px",
                marginLeft: 8,
                cursor: "pointer"
            }}
        >
            {colorBusy ? "Bitte warten..." : "Farbe speichern"}
        </button>

        {colorMessage && (
            <p role="status">{colorMessage}</p>
        )}
    </div>
)}
          <p>Angemeldet als: {userEmail}</p>
        </div>
        <div className="orderCounter" aria-live="polite">
          <div>Bestellungen</div>
          <strong>{orders.length}</strong>
        </div>
        <div className="adminActions">
          <a href="/admin/menu" className="menuButton">
            Speisekarte verwalten
          </a>
        {restaurantRole === "admin" && (
  <a href="/admin/settings" className="menuButton">
    Restaurant-Einstellungen
  </a>
)}
          <button className="refreshButton"
            onClick={() => loadOrders(restaurantId)}
            disabled={loading || busy || !restaurantId}>
            Aktualisieren
          </button>
          <button className="logoutButton" onClick={logout}>
            Abmelden
          </button>
          <button className="resetButton" onClick={resetOrders}
            disabled={loading || busy || !restaurantId}>
            Bestellungen zurücksetzen
          </button>
        </div>
        <style jsx>{`
          .adminHeader {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 20px;
  padding: 16px 24px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  margin-bottom: 24px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.04);
}
          .restaurantInfo { min-width: 0; overflow-wrap: anywhere; }
          .restaurantInfo h1 { font-size: 28px; margin: 0 0 10px; }
          .restaurantInfo h2 { font-size: 20px; margin: 0; }
          .restaurantInfo p { font-size: 12px; }
          .orderCounter { text-align: center; font-size: 24px; font-weight: bold; }
          .orderCounter strong { display: block; font-size: 64px; color: #166534; }
          .adminActions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
          .adminActions button, .adminActions a {
            display: flex; align-items: center; justify-content: center;
            padding: 12px 8px; border: none; border-radius: 8px;
            color: white; font-size: 13px; font-weight: bold;
            text-align: center; text-decoration: none; cursor: pointer;
            overflow-wrap: anywhere; min-height: 44px; box-sizing: border-box;
          }
          .menuButton { background: #166534; }
          .refreshButton { background: #2563eb; }
          .logoutButton { background: #475569; }
          .resetButton { background: #b91c1c; }
          .adminActions button:disabled { opacity: .5; cursor: not-allowed; }
          @media (max-width: 760px) {
            .adminHeader { grid-template-columns: 1fr; text-align: center; }
          }
        `}</style>
      </header>
{activeSection === "overview" && (
  <section>
    <h1 style={{ fontSize: 28, marginBottom: 8 }}>
      Übersicht
    </h1>

    <p style={{ color: "#64748b" }}>
      Willkommen, {restaurantName}!
    </p>

    {error ? (
      <p role="alert">Fehler: {error}</p>
    ) : loading ? (
      <p>Bestellungen werden geladen...</p>
    ) : (
      <div style={{
        display: "grid",
        gridTemplateColumns:
          "repeat(auto-fit, minmax(180px, 1fr))",
        gap: 20,
        marginTop: 24
      }}>
        {[
          {
            label: "Neue Bestellungen",
            value: orders.filter(o =>
              o.status === "Neu").length,
            color: "#2563eb"
          },
          {
            label: "In Zubereitung",
            value: orders.filter(o =>
              o.status === "In Zubereitung").length,
            color: "#d97706"
          },
          {
            label: "Abholbereit",
            value: orders.filter(o =>
              o.status === "Abholbereit").length,
            color: "#16a34a"
          },
          {
            label: "Abgeschlossen",
            value: orders.filter(o =>
              o.status === "Abgeschlossen").length,
            color: "#64748b"
          }
        ].map(card => (
          <div key={card.label} style={{
            background: "#ffffff",
            padding: 24,
            borderRadius: 12,
            border: "1px solid #e2e8f0",
            boxShadow: "0 2px 6px rgba(0,0,0,0.04)"
          }}>
            <p style={{ color: "#64748b" }}>
              {card.label}
            </p>
            <strong style={{
              fontSize: 36,
              color: card.color
            }}>
              {card.value}
            </strong>
          </div>
        ))}
      </div>
    )}
  </section>
)}
     {activeSection === "devices" && restaurantRole === "admin" && (
  <DeviceManagement key={restaurantId} />
)}
    {activeSection === "orders" && (
  <>
    <h2>Bestellverwaltung</h2>

      <div style={{
        marginTop: 20,
        padding: 15,
        border: "1px solid #ddd",
        borderRadius: 8
      }}>

        <h3>Bestellungen als PDF</h3>
        <p>Zeitraum: maximal die letzten 3 Monate</p>

        <label>Von: </label>
        <input
          type="date"
          value={pdfFrom}
          onChange={e => setPdfFrom(e.target.value)}
        />

        <label> Bis: </label>
        <input
          type="date"
          value={pdfTo}
          onChange={e => setPdfTo(e.target.value)}
        />

        <button
          onClick={downloadOrdersPDF}
          disabled={
            pdfLoading ||
            !restaurantId ||
            !pdfFrom ||
            !pdfTo
          }
          style={{
            marginLeft: 10,
            background: "#166534",
            color: "white",
            padding: "10px 15px",
            borderRadius: 8,
            border: "none"
          }}
        >
          {pdfLoading
            ? "PDF wird erstellt..."
            : "PDF herunterladen"}
        </button>

      </div>

      {error && (
        <p role="alert" style={{ color: "red" }}>
          Fehler: {error}
        </p>
      )}

      {loading && <p>Bestellungen werden geladen...</p>}

      {!loading && !error && orders.length === 0 && (
        <p>Keine Bestellungen vorhanden.</p>
      )}

      {orders.map(order => (
        <section key={order.id} style={{
          border: "1px solid #ddd",
          borderRadius: 12,
          padding: 18,
          marginTop: 16,
          background: "#fafafa",
          color: "#172033"
        }}>

          <h3>Bestellung #{order.id}</h3>

          <p>
            {new Date(order.created_at)
              .toLocaleString("de-DE")}
          </p>

          <p>
            <strong>{order.order_type}</strong>

            {order.table_number &&
              ` – Tisch ${order.table_number}`}
          </p>

          {order.customer_name && (
            <p>Kunde: {order.customer_name}</p>
          )}

          {order.customer_phone && (
            <p>Telefon: {order.customer_phone}</p>
          )}

          {order.order_type === "Lieferung" && (
            <div style={{
              background: "#dcfce7",
              color: "#14532d",
              padding: 12,
              borderRadius: 8,
              marginBottom: 15
            }}>
              <strong>Lieferadresse</strong>

              <p>
                {order.delivery_address ||
                  "Keine Adresse hinterlegt"}
              </p>

              <p>
                Liefergebühr: {money(order.delivery_fee)}
              </p>
            </div>
          )}

          <ul>
            {Array.isArray(order.items) &&
              order.items.map((item, index) => (
               <li key={index}>
  {item.quantity} × {item.name}
  {Array.isArray(item.options) &&
    item.options.map((option, optionIndex) => (
      <div
        key={optionIndex}
        style={{
          marginLeft: 16,
          fontSize: 14,
          color: "#475569"
        }}
      >
        + {option.name}
        {Number(option.extra_price) > 0 &&
          ` (${money(option.extra_price)})`}
      </div>
    ))}
</li>
              ))}
          </ul>

          {order.notes && (
            <p>Hinweise: {order.notes}</p>
          )}

          <p>
            <strong>
              Gesamt: {money(order.total_amount)}
            </strong>
          </p>

          <p>
            <strong>Status: {order.status}</strong>
          </p>

          {nextStatus[order.status] && (
            <button
              disabled={busy}
              onClick={() => updateStatus(order)}
              style={{
                padding: "12px 18px",
                background: "#166534",
                color: "white",
                border: "none",
                borderRadius: 8,
                cursor: "pointer"
              }}
            >
              {order.status === "Neu"
                ? "Zubereitung starten"
                : order.status === "In Zubereitung"
                ? "Als bereit markieren"
                : "Abschließen"}
            </button>
          )}

        </section>
      ))}
  </>
)}
    </main>
  );
}
