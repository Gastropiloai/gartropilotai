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

function GPIcon({name}) {
 const paths = {
 overview:"M3 10l9-7 9 7v11h-6v-7H9v7H3z",
 orders:"M2 3h3l3 13h11l3-10H6 M9 21h.01 M19 21h.01",
 menu:"M3 4h6l3 3 3-3h6v16h-6l-3 2-3-2H3z M12 7v15",
 analytics:"M4 20V12 M10 20V8 M16 20V4 M22 20H2",
 devices:"M2 4h20v14H2z M12 18v4 M7 22h10",
 settings:"M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2 M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10",
 users:"M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M4 22v-3a8 8 0 0 1 16 0v3",
 profile:"M3 9h18v12H3z M2 9l3-6h14l3 6 M9 21v-7h6v7",
 support:"M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20 M9 8a3 3 0 1 1 4 3c-1 1-1 2-1 3 M12 18h.01",
 bell:"M4 18h16l-2-4V9a6 6 0 0 0-12 0v5z M10 21h4",
 chef:"M6 14a5 5 0 1 1 3-9 5 5 0 0 1 9 1 5 5 0 0 1 0 9v6H6z M6 17h12"
 };
 return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] || paths.support}/></svg>;
}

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
    <section>
      <div className="gp-title"><div><h1>Geräteverwaltung</h1><p>Verwalten Sie Ihre TV- und Monitor-Geräte und erstellen Sie Kopplungscodes.</p></div><button onClick={() => run("refresh")} disabled={busy}>Geräte aktualisieren</button></div>
      <div className="gp-grid">
        <div className="gp-card"><h3>Ihre Bildschirm-Lizenz</h3><strong className="gp-number">{busy || error ? "–" : devices.filter(d => d.active).length}</strong> aktivierte Geräte<p>Lizenzlimit noch nicht angebunden</p></div>
        <div className="gp-card"><h3>Registrierte Bildschirm-Typen</h3><p>Küchenbildschirm: {busy || error ? "–" : devices.filter(d => d.device_type === "kitchen").length}</p><p>Weitere Bildschirm-Typen: {busy || error ? "–" : devices.filter(d => d.device_type !== "kitchen").length}</p></div>
      </div>
      <div className="gp-card gp-table"><h3>Ihre Geräte ({busy || error ? "–" : devices.length})</h3>
      {error && <p role="alert" style={{color:"#b91c1c"}}>{error}</p>}
      {busy && <p>Bitte warten...</p>}
      {!busy && !error && !devices.length && <p>Keine Geräte vorhanden.</p>}
      <table><thead><tr><th>Gerätename</th><th>Typ</th><th>Status</th><th>Letzte Aktivität</th><th>Aktionen</th></tr></thead><tbody>
      {devices.map(device => <tr key={device.id}><td><GPIcon name="devices"/> <strong>{device.device_name}</strong></td><td>{device.device_type === "kitchen" ? "Küchenbildschirm" : device.device_type}</td><td><span className={device.active ? "gp-green" : ""}>{device.active ? "Aktiviert" : "Nicht gekoppelt"}</span></td><td>{device.last_seen_at ? new Date(device.last_seen_at).toLocaleString("de-DE") : "–"}</td><td><div className="gp-actions">{!device.active && <button disabled={busy} onClick={() => run("pair",device)}>Kopplungscode erstellen</button>}<button className="gp-danger" disabled={busy} onClick={() => run("revoke",device)}>Zugriff entziehen</button></div></td></tr>)}
      </tbody></table></div>
      {code && <div className="gp-overlay"><div className="gp-dialog" role="dialog" aria-modal="true" aria-label="Kopplungscode"><h2>Kopplungscode erstellen</h2><p>Für {code.name}: auf dem Bildschirm unter /display-pair eingeben. Nicht weitergeben.</p><strong className="gp-code">{code.value}</strong><p>5 Minuten gültig · Einmalig verwendbar</p><button onClick={() => setCode(null)}>Schließen</button></div></div>}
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
    <main className="gp-shell">
      <aside className="gp-sidebar">
        <div className="gp-brand"><GPIcon name="chef"/><strong>GastroPilot <span>AI</span></strong></div>
        <p className="gp-tagline">Bestell-, Küchen- & Managementsystem</p>
        <nav>{menuItems.filter(item => restaurantRole === "admin" || !["devices","settings","users","profile"].includes(item.id)).map(item => (
          <button key={item.id} type="button" aria-current={activeSection === item.id ? "page" : undefined} className={activeSection === item.id ? "gp-selected" : ""} onClick={() => setActiveSection(item.id)}><GPIcon name={item.id}/>{item.label}{item.id === "orders" && orders.some(o => o.status === "Neu") && <span className="gp-badge">{orders.filter(o => o.status === "Neu").length}</span>}</button>
        ))}</nav>
      </aside>
      <div className="gp-work">
        <header className="gp-header">
          <div className="gp-identity">{logoUrl ? <img src={logoUrl} alt={`${restaurantName} Logo`}/> : <GPIcon name="profile"/>}<div><strong>{restaurantName}</strong><small>{restaurantRole === "admin" ? "Restaurant Admin" : "Restaurant Mitarbeiter"}</small></div></div>
          <div className="gp-actions"><button className="gp-plain" aria-label="Neue Bestellungen anzeigen" onClick={() => setActiveSection("orders")}><GPIcon name="bell"/>{orders.filter(o => o.status === "Neu").length || ""}</button><details><summary>{restaurantName}</summary><p>{userEmail}</p><button onClick={logout}>Abmelden</button></details></div>
        </header>
        <div className="gp-content">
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
    <div className="gp-title"><h2>Bestellverwaltung</h2><div className="gp-actions"><button onClick={() => loadOrders(restaurantId)} disabled={loading || busy}>Aktualisieren</button><button className="gp-danger" onClick={resetOrders} disabled={loading || busy}>Bestellungen zurücksetzen</button></div></div>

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
{activeSection === "profile" && restaurantRole === "admin" && <section className="gp-card"><h1>Restaurant-Profil</h1><p>{restaurantName}</p>{restaurantRole === "admin" && (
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
</section>}
{activeSection === "menu" && <section className="gp-card"><h1>Speisekarte</h1><a className="gp-link" href="/admin/menu">Speisekarte verwalten</a></section>}
{activeSection === "settings" && restaurantRole === "admin" && <section className="gp-card"><h1>Einstellungen</h1><a className="gp-link" href="/admin/settings">Restaurant-Einstellungen öffnen</a></section>}
{["analytics","users","support"].includes(activeSection) && <section className="gp-card"><h1>{menuItems.find(i => i.id === activeSection)?.label}</h1><p>Dieses Modul ist noch nicht verfügbar.</p></section>}
        </div>
      </div>
      <style jsx global>{`
        .gp-shell{min-height:100vh;background:#f4f6f8;color:#172033;font:16px Arial,sans-serif;display:grid;grid-template-columns:286px minmax(0,1fr);margin:-8px}
        .gp-shell *{box-sizing:border-box}
        .gp-sidebar{background:#111827;color:white;padding:22px 10px;position:sticky;top:0;height:100vh;overflow:auto}
        .gp-brand{display:flex;align-items:center;gap:10px;padding:0 10px;font-size:25px;white-space:nowrap}
        .gp-brand svg{width:38px;height:38px;flex-shrink:0}.gp-brand span{color:#22a34a}
        .gp-tagline{font-size:12px;text-align:center;margin:5px 0 30px;color:#e2e8f0}
        .gp-sidebar nav{display:flex;flex-direction:column;gap:5px;min-height:calc(100% - 100px)}
        .gp-sidebar nav button{display:flex;align-items:center;gap:16px;width:100%;padding:14px 16px;text-align:left;color:white;background:transparent;border:0;border-radius:9px;font:inherit;cursor:pointer}
        .gp-sidebar nav button:last-child{margin-top:auto;border-top:1px solid #344052}
        .gp-sidebar nav button:hover,.gp-sidebar nav .gp-selected{background:#15803d}
        .gp-badge{margin-left:auto;background:#dc2626;border-radius:20px;padding:3px 8px}
        .gp-work{min-width:0}.gp-header{min-height:80px;background:white;border-bottom:1px solid #dbe0e6;padding:10px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px}
        .gp-identity{display:flex;align-items:center;gap:14px}.gp-identity img{width:56px;height:56px;object-fit:contain;border-radius:50%}.gp-identity strong{font-size:25px}.gp-identity small{display:block;margin-top:4px;color:#475569}
        .gp-content{padding:24px 26px}.gp-content h1{font-size:30px;margin:0 0 8px}.gp-content h2{margin-top:0}.gp-content p{line-height:1.45}
        .gp-title{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:20px}.gp-title p{margin:4px 0;color:#475569}
        .gp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px;margin-bottom:16px}
        .gp-card{background:white;border:1px solid #d8dee5;border-radius:12px;padding:20px;margin-bottom:16px;box-shadow:0 2px 5px #00000008}.gp-card h3{margin-top:0}.gp-number{font-size:30px;color:#15803d}
        .gp-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.gp-content button,.gp-header button,.gp-link{background:#087d27;color:white;border:0;border-radius:8px;padding:10px 14px;font:inherit;cursor:pointer;text-decoration:none}.gp-content button:disabled{opacity:.5;cursor:not-allowed}
        .gp-content .gp-danger{background:white;color:#b91c1c;border:1px solid #b91c1c}.gp-header .gp-plain{background:transparent;color:#172033;display:flex;align-items:center;gap:5px}.gp-header details{position:relative}.gp-header details[open]{background:white;padding:10px;border:1px solid #ddd;border-radius:8px}.gp-header summary{cursor:pointer}
        .gp-table{overflow-x:auto;padding:0}.gp-table h3,.gp-table>p{padding:16px;margin:0}.gp-table table{width:100%;border-collapse:collapse;text-align:left}.gp-table th{background:#edf0f4}.gp-table th,.gp-table td{padding:14px;border-top:1px solid #e2e8f0}.gp-table td svg{vertical-align:middle}.gp-green{color:#15803d;font-weight:bold}
        .gp-overlay{position:fixed;inset:0;z-index:200;background:#0005;display:grid;place-items:center;padding:16px}.gp-dialog{background:white;border-radius:14px;padding:26px;max-width:540px;width:100%;box-shadow:0 12px 40px #0003}.gp-code{display:block;background:#dcfce7;padding:16px;font-size:24px;overflow-wrap:anywhere;border-radius:8px}
        @media(max-width:850px){.gp-shell{grid-template-columns:1fr}.gp-sidebar{position:static;height:auto}.gp-sidebar nav{display:flex;flex-direction:row;overflow:auto;min-height:0}.gp-sidebar nav button{width:auto;white-space:nowrap}.gp-sidebar nav button:last-child{margin-top:0;border:0}.gp-tagline{margin-bottom:10px}.gp-header,.gp-title{flex-wrap:wrap}.gp-content{padding:16px}}
      `}</style>
    </main>
  );
}
