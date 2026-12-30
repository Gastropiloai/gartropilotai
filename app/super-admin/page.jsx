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
  const [restaurants, setRestaurants] = useState([]);
  const [restaurantLoading, setRestaurantLoading] = useState(false);
  const [restaurantError, setRestaurantError] = useState("");
  const [showRestaurants, setShowRestaurants] = useState(false);
const [showAddRestaurant, setShowAddRestaurant] = useState(false);
const [newName, setNewName] = useState("");
const [newSlug, setNewSlug] = useState("");
const [saving, setSaving] = useState(false);
const [addError, setAddError] = useState("");
const [addSuccess, setAddSuccess] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
const [statusError, setStatusError] = useState("");
  const [users, setUsers] = useState([]);
const [showUsers, setShowUsers] = useState(false);
const [usersLoading, setUsersLoading] = useState(false);
const [usersError, setUsersError] = useState("");
const [usersPage, setUsersPage] = useState(1);
const [usersHasMore, setUsersHasMore] = useState(false);
const [showAddUser, setShowAddUser] = useState(false);
const [inviteEmail, setInviteEmail] = useState("");
const [inviteRestaurantId, setInviteRestaurantId] = useState("");
const [inviteSaving, setInviteSaving] = useState(false);
const [inviteError, setInviteError] = useState("");
const [inviteSuccess, setInviteSuccess] = useState("");  
const [selectedRestaurantId, setSelectedRestaurantId] = useState("");
const [statistics, setStatistics] = useState(null);
const [showStatistics, setShowStatistics] = useState(false);
const [statisticsLoading, setStatisticsLoading] = useState(false);
const [statisticsError, setStatisticsError] = useState("");
const [pdfFrom, setPdfFrom] = useState("");
const [pdfTo, setPdfTo] = useState("");
const [pdfLoading, setPdfLoading] = useState(false);
const [pdfError, setPdfError] = useState("");
const [showLicenses, setShowLicenses] = useState(false);
const [licenseRestaurantId, setLicenseRestaurantId] = useState("");
const [licenses, setLicenses] = useState([]);
const [licensesLoading, setLicensesLoading] = useState(false);
const [licensesError, setLicensesError] = useState("");
  async function loadLicenses(restaurantId) {
  if (!authorized || licensesLoading) return;

  setLicenseRestaurantId(restaurantId);
  setLicenses([]);
  setLicensesError("");

  if (!restaurantId) return;

  setLicensesLoading(true);

  try {
    const { data, error } =
      await supabase.auth.getSession();

    if (error || !data.session) {
      window.location.replace("/super-admin/login");
      return;
    }

    const response = await fetch(
      `/api/super-admin/licenses?restaurant_id=${encodeURIComponent(restaurantId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${data.session.access_token}`
        },
        cache: "no-store"
      }
    );

    if (response.status === 401) {
      window.location.replace("/super-admin/login");
      return;
    }

    if (response.status === 403) {
      setAuthorized(false);
      setError("Kein Zugriff");
      return;
    }

    const result = await response.json();

    if (
      !response.ok ||
      result.success !== true ||
      !Array.isArray(result.licenses)
    ) {
      throw new Error(
        result.error || "Lizenzen konnten nicht geladen werden."
      );
    }

    setLicenses(result.licenses);

  } catch (err) {
    setLicensesError(err.message);
  } finally {
    setLicensesLoading(false);
  }
}
async function downloadStatisticsPDF() {
  if (!authorized || !selectedRestaurantId || pdfLoading) return;
  setPdfError("");
  if (!pdfFrom || !pdfTo || pdfFrom > pdfTo) {
    setPdfError("Bitte einen gültigen Zeitraum auswählen.");
    return;
  }
  setPdfLoading(true);
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) throw new Error("Bitte erneut anmelden.");
    const response = await fetch("/api/super-admin/statistics/pdf", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${data.session.access_token}`
      },
      body: JSON.stringify({ restaurant_id: selectedRestaurantId, from: pdfFrom, to: pdfTo })
    });
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      throw new Error(result?.error || "PDF konnte nicht erstellt werden.");
    }
    if (!response.headers.get("content-type")?.includes("application/pdf")) {
      throw new Error("Ungültige PDF-Antwort.");
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    const name = (restaurants.find(r => r.id === selectedRestaurantId)?.name || "Restaurant").replace(/[^a-zA-Z0-9_-]/g, "_");
    link.href = url;
    link.download = `Statistik_${name}_${pdfFrom}_${pdfTo}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (err) {
    setPdfError(err.message);
  } finally {
    setPdfLoading(false);
  }
}

  useEffect(() => {
    let active = true;

    async function checkAccess() {
      try {
        const { data, error: sessionError } =
          await supabase.auth.getSession();

        if (!active) return;

        if (sessionError || !data.session) {
          window.location.replace("/super-admin/login");
          return;
        }

        const response = await fetch("/api/super-admin", {
          headers: {
            Authorization: `Bearer ${data.session.access_token}`
          },
          cache: "no-store"
        });

        const result = await response.json();

        if (!active) return;

        if (!response.ok || result.authorized !== true) {
          setError(result.error || "Kein Zugriff");
          return;
        }

        setAuthorized(true);
      } catch {
        if (active) setError("Verbindung fehlgeschlagen");
      } finally {
        if (active) setLoading(false);
      }
    }

    checkAccess();

    const { data: { subscription } } =
      supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_OUT") {
          active = false;
          setAuthorized(false);
          setRestaurants([]);
          window.location.replace("/super-admin/login");
        }
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);
async function loadStatistics(restaurantId) {
  if (!authorized || !restaurantId) return;

  setStatisticsLoading(true);
  setStatisticsError("");
  setStatistics(null);

  try {
    const { data: allowed, error: accessError } =
      await supabase.rpc("is_super_admin");

    if (accessError || !allowed) {
      throw new Error("Keine Berechtigung");
    }

    const { data, error } = await supabase
      .from("orders")
      .select("id, status, total_amount, archived_at")
      .eq("restaurant_id", restaurantId);

    if (error) throw error;

    const orders = data || [];

    setStatistics({
      total: orders.length,
      active: orders.filter(o => !o.archived_at && o.status !== "Abgeschlossen").length,
      completed: orders.filter(o => o.status === "Abgeschlossen").length,
      archived: orders.filter(o => o.archived_at).length,
      revenue: orders
        .filter(o => o.status === "Abgeschlossen")
        .reduce((sum, o) => sum + Number(o.total_amount || 0), 0)
    });
  } catch (error) {
    setStatisticsError(error.message);
  } finally {
    setStatisticsLoading(false);
  }
}
  async function loadRestaurants() {
    setShowRestaurants(true);
    setRestaurantLoading(true);
    setRestaurantError("");
    setRestaurants([]);

    try {
      const { data, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !data.session) {
        window.location.replace("/super-admin/login");
        return;
      }

      const response = await fetch(
        "/api/super-admin/restaurants",
        {
          headers: {
            Authorization: `Bearer ${data.session.access_token}`
          },
          cache: "no-store"
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        window.location.replace("/super-admin/login");
        return;
      }

      if (response.status === 403) {
        setAuthorized(false);
        setError("Kein Zugriff");
        return;
      }

      if (!response.ok || result.success !== true) {
        setRestaurantError(
          result.error || "Restaurants konnten nicht geladen werden"
        );
        return;
      }

      setRestaurants(result.restaurants || []);

    } catch {
      setRestaurantError("Verbindung fehlgeschlagen");
    } finally {
      setRestaurantLoading(false);
    }
  }
async function addRestaurant(e) {
  e.preventDefault();

  if (saving) return;

  setSaving(true);
  setAddError("");
  setAddSuccess("");

  try {
    const { data, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError || !data.session) {
      window.location.replace("/super-admin/login");
      return;
    }

    const response = await fetch(
      "/api/super-admin/restaurants",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`
        },
        body: JSON.stringify({
          name: newName.trim(),
          slug: newSlug.trim().toLowerCase()
        })
      }
    );

    const result = await response.json();

    if (response.status === 401) {
      window.location.replace("/super-admin/login");
      return;
    }

    if (response.status === 403) {
      setAuthorized(false);
      setError("Kein Zugriff");
      return;
    }

    if (!response.ok || result.success !== true) {
      setAddError(
        result.error || "Restaurant konnte nicht erstellt werden"
      );
      return;
    }

    setAddSuccess("Restaurant erfolgreich erstellt.");
    setNewName("");
    setNewSlug("");

    await loadRestaurants();

  } catch {
    setAddError("Verbindung fehlgeschlagen");
  } finally {
    setSaving(false);
  }
}
  async function changeRestaurantStatus(restaurant) {
  if (updatingId !== null) return;

  const nextActive = !restaurant.active;

  const confirmed = window.confirm(
    `${restaurant.name} wirklich ${
      nextActive ? "aktivieren" : "deaktivieren"
    }?`
  );

  if (!confirmed) return;

  setUpdatingId(restaurant.id);
  setStatusError("");

  try {
    const { data, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError || !data.session) {
      window.location.replace("/super-admin/login");
      return;
    }

    const response = await fetch(
      "/api/super-admin/restaurants",
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`
        },
        body: JSON.stringify({
          id: restaurant.id,
          active: nextActive
        })
      }
    );

    const result = await response.json();

    if (response.status === 401) {
      window.location.replace("/super-admin/login");
      return;
    }

    if (response.status === 403) {
      setAuthorized(false);
      setError("Kein Zugriff");
      return;
    }

    if (!response.ok || result.success !== true) {
      setStatusError(
        result.error || "Status konnte nicht geändert werden"
      );
      return;
    }

    await loadRestaurants();

  } catch {
    setStatusError("Verbindung fehlgeschlagen");
  } finally {
    setUpdatingId(null);
  }
}
   async function loadUsers(page = 1) {
    setShowUsers(true);
    setUsersLoading(true);
    setUsersError("");
    setUsers([]);
    setUsersHasMore(false);

    try {
      const { data, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !data.session) {
        window.location.replace("/super-admin/login");
        return;
      }

      const response = await fetch(
        `/api/super-admin/users?page=${page}`,
        {
          headers: {
            Authorization: `Bearer ${data.session.access_token}`
          },
          cache: "no-store"
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        window.location.replace("/super-admin/login");
        return;
      }

      if (response.status === 403) {
        setAuthorized(false);
        setError("Kein Zugriff");
        return;
      }

      if (!response.ok || result.success !== true) {
        setUsersError(
          result.error || "Benutzer konnten nicht geladen werden"
        );
        return;
      }
const restaurantResponse = await fetch(
  "/api/super-admin/restaurants",
  {
    headers: {
      Authorization: `Bearer ${data.session.access_token}`
    },
    cache: "no-store"
  }
);

const restaurantResult = await restaurantResponse.json();

if (restaurantResponse.ok && restaurantResult.success === true) {
  setRestaurants(restaurantResult.restaurants || []);
} else {
  setUsersError("Restaurants konnten nicht geladen werden");
  return;
}
      setUsers(result.users || []);
      setUsersPage(result.page || page);
      setUsersHasMore(result.hasMore === true);

    } catch {
      setUsersError("Verbindung fehlgeschlagen");
    } finally {
      setUsersLoading(false);
    }
  }
 async function inviteUser(e) {
  e.preventDefault();

  if (inviteSaving) return;

  setInviteError("");
  setInviteSuccess("");

  const email = inviteEmail.trim().toLowerCase();
  const restaurant = restaurants.find(
    r => r.id === inviteRestaurantId
  );

  if (!email || !restaurant) {
    setInviteError(
      "Bitte E-Mail und Restaurant auswählen."
    );
    return;
  }

  if (!window.confirm(
    `${email} als Administrator für ${restaurant.name} einladen?`
  )) return;

  setInviteSaving(true);

  try {
    const { data, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError || !data.session) {
      window.location.replace("/super-admin/login");
      return;
    }

    const response = await fetch(
      "/api/super-admin/users",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`
        },
        body: JSON.stringify({
          email: email,
          restaurant_id: inviteRestaurantId
        })
      }
    );

    const result = await response.json();

    if (response.status === 401) {
      window.location.replace("/super-admin/login");
      return;
    }

    if (response.status === 403) {
      setAuthorized(false);
      setError("Kein Zugriff");
      return;
    }

    if (!response.ok || result.success !== true) {
      setInviteError(
        result.error || "Einladung fehlgeschlagen."
      );
      return;
    }

    setInviteSuccess(
      "Einladung erfolgreich versendet."
    );

    setInviteEmail("");
    setInviteRestaurantId("");

    await loadUsers(1);

  } catch {
    setInviteError(
      "Status unklar. Bitte Benutzerliste prüfen, bevor Sie es erneut versuchen."
    );
  } finally {
    setInviteSaving(false);
  }
}
  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setError("Abmeldung fehlgeschlagen");
      return;
    }

    setAuthorized(false);
    setRestaurants([]);
    window.location.replace("/super-admin/login");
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
alignItems: "start",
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
          "Lizenzen & Module",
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

            {item === "Restaurants verwalten" ? (
  <button
    onClick={loadRestaurants}
    disabled={restaurantLoading}
    style={buttonStyle}
  >
    Restaurants anzeigen
  </button>
) : item === "Restaurant hinzufügen" ? (
  <>
    <button
      onClick={() => setShowAddRestaurant(!showAddRestaurant)}
      style={buttonStyle}
      disabled={saving}
    >
      Restaurant hinzufügen
    </button>

    {showAddRestaurant && (
      <form onSubmit={addRestaurant} style={{
        display: "grid",
        gap: "12px",
        marginTop: "20px"
      }}>
        <label>Restaurantname</label>
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Restaurantname"
          maxLength={120}
          disabled={saving}
          required
        />

        <label>Slug</label>
        <input
          value={newSlug}
          onChange={(e) => setNewSlug(e.target.value.toLowerCase())}
          placeholder="restaurant-name"
          maxLength={80}
          pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
          disabled={saving}
          required
        />

        <p>Neues Restaurant wird inaktiv erstellt.</p>

        <button
          type="submit"
          disabled={saving}
          style={buttonStyle}
        >
          {saving ? "Wird gespeichert..." : "Speichern"}
        </button>

        {addError && (
          <p role="alert" style={{ color: "#dc2626" }}>
            {addError}
          </p>
        )}

        {addSuccess && (
          <p role="status" style={{ color: "#15803d" }}>
            {addSuccess}
          </p>
        )}
      </form>
    )}
  </>
) : (
 item === "Benutzer verwalten" ? (
<>
  <button
    type="button"
    onClick={() => loadUsers(1)}
    disabled={usersLoading || inviteSaving}
    style={buttonStyle}
  >
    Benutzer anzeigen
  </button>

  <button
    type="button"
    onClick={async () => {
      setShowAddUser(!showAddUser);
      setInviteError("");
      setInviteSuccess("");

      if (!showAddUser) {
        setInviteRestaurantId("");
        await loadUsers(1);
      }
    }}
    disabled={inviteSaving || usersLoading}
    style={{
      ...buttonStyle,
      marginTop: "10px",
      background: "#15803d"
    }}
  >
    {showAddUser
      ? "Formular schließen"
      : "Benutzer hinzufügen"}
  </button>

  {showAddUser && (
    <form
      onSubmit={inviteUser}
      style={{
        display: "grid",
        gap: "12px",
        marginTop: "20px"
      }}
    >
      <label>E-Mail-Adresse</label>

      <input
        type="email"
        value={inviteEmail}
        onChange={e => setInviteEmail(e.target.value)}
        placeholder="name@beispiel.de"
        maxLength={254}
        disabled={inviteSaving}
        required
        style={{
          padding: "10px",
          border: "1px solid #cbd5e1",
          borderRadius: "8px",
          minWidth: 0
        }}
      />

      <label>Restaurant auswählen</label>

      <select
        value={inviteRestaurantId}
        onChange={e =>
          setInviteRestaurantId(e.target.value)
        }
        disabled={inviteSaving || usersLoading || !!usersError}
        required
        style={{
          padding: "10px",
          border: "1px solid #cbd5e1",
          borderRadius: "8px",
          minWidth: 0
        }}
      >
        <option value="">
          Bitte auswählen
        </option>

        {restaurants.map(restaurant => (
          <option
            key={restaurant.id}
            value={restaurant.id}
          >
            {restaurant.name}
          </option>
        ))}
      </select>

      <p>Rolle: Restaurant-Administrator</p>

      <button
        type="submit"
        disabled={
          inviteSaving ||
          usersLoading ||
          !!usersError ||
          !inviteEmail.trim() ||
          !inviteRestaurantId
        }
        style={{
          ...buttonStyle,
          background: "#15803d"
        }}
      >
        {inviteSaving
          ? "Einladung wird gesendet..."
          : "Einladung senden"}
      </button>

      {inviteError && (
        <p role="alert" style={{ color: "#dc2626" }}>
          {inviteError}
        </p>
      )}

      {inviteSuccess && (
        <p role="status" style={{ color: "#15803d" }}>
          {inviteSuccess}
        </p>
      )}
    </form>
  )}
</> 
) : (
 item === "Lizenzen & Module" ? (
  <>
    <button
      type="button"
      style={buttonStyle}
      disabled={restaurantLoading || licensesLoading}
      onClick={() => {
        setShowLicenses(true);
        setLicenseRestaurantId("");
        setLicenses([]);
        setLicensesError("");
        loadRestaurants();
      }}
    >
      Lizenzen anzeigen
    </button>

   
  </>
) :
   item === "Statistiken" ? (
  <>
    <button
      style={buttonStyle}
      onClick={() => {
        setShowStatistics(true);
        loadRestaurants();
      }}
    >
      Statistiken anzeigen
    </button>

    {showStatistics && (
      <>
        <select
          value={selectedRestaurantId}
          disabled={statisticsLoading || restaurantLoading || pdfLoading}
          onChange={(e) => {
            const id = e.target.value;
            setSelectedRestaurantId(id);
            setPdfError("");
            setStatistics(null);
            setStatisticsError("");
            if (id) loadStatistics(id);
          }}
          style={{ width: "100%", marginTop: "15px" }}
        >
          <option value="">Restaurant auswählen</option>
          {restaurants.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>

        {statisticsLoading && <p>Wird geladen...</p>}
        {statisticsError && <p>{statisticsError}</p>}

        {statistics && (
          <div>
            <p>Bestellungen: {statistics.total}</p>
            <p>Aktiv: {statistics.active}</p>
            <p>Abgeschlossen: {statistics.completed}</p>
            <p>Archiviert: {statistics.archived}</p>
            <p>Bestellwert: {statistics.revenue.toFixed(2)} €</p>
            <p style={{ fontSize: 12 }}>Übersicht: alle geladenen Bestellungen</p>
            <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
              <strong>Statistik als PDF</strong>
              <p>Zeitraum: maximal die letzten 3 Monate</p>
              <label>Von:
                <input type="date" value={pdfFrom} disabled={pdfLoading}
                  onChange={e => { setPdfFrom(e.target.value); setPdfError(""); }} />
              </label>
              <label>Bis:
                <input type="date" value={pdfTo} disabled={pdfLoading}
                  onChange={e => { setPdfTo(e.target.value); setPdfError(""); }} />
              </label>
              <button type="button" style={{ ...buttonStyle, background: "#15803d" }}
                onClick={downloadStatisticsPDF}
                disabled={pdfLoading || !selectedRestaurantId || !pdfFrom || !pdfTo || pdfFrom > pdfTo}>
                {pdfLoading ? "PDF wird erstellt..." : "PDF herunterladen"}
              </button>
              {pdfError && <p role="alert" style={{ color: "#dc2626" }}>{pdfError}</p>}
            </div>

          </div>
        )}
      </>
    )}
  </>
) : (
  <p>In Vorbereitung</p>
)
)
)}
          </section>
        ))}
      </div>
 {showLicenses && (
     <div style={{
  background: "white",
  padding: "25px",
  borderRadius: "14px",
  marginTop: "25px",
  boxShadow: "0 4px 12px #00000010"
}}>
  <h2>Lizenzen & Module</h2>
        <select
          value={licenseRestaurantId}
          disabled={restaurantLoading || licensesLoading || !!restaurantError}
          onChange={(e) => loadLicenses(e.target.value)}
          style={{
            width: "100%",
            padding: "10px",
            borderRadius: "8px"
          }}
        >
          <option value="">Restaurant auswählen</option>

          {restaurants.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>

        {restaurantLoading && <p>Restaurants werden geladen...</p>}
        {restaurantError && <p role="alert">{restaurantError}</p>}
        {licensesLoading && <p>Lizenzen werden geladen...</p>}

        {licensesError && (
          <p role="alert" style={{ color: "#dc2626" }}>
            {licensesError}
          </p>
        )}
<div style={{
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
  gap: "20px",
  marginTop: "20px"
}}>
        {licenses.map((license) => (
          <div
            key={license.module_key}
            style={{
              background: "#f1f5f9",
              padding: "15px",
              borderRadius: "10px",
              marginTop: "12px"
            }}
          >
            <h4>
              {license.module_key === "kitchen"
                ? "Küchenmonitor"
                : license.module_key === "pickup"
                ? "Abholmonitor"
                : license.module_key}
            </h4>

            <p>
              Status:{" "}
              <strong style={{
                color: license.enabled
                  ? "#15803d"
                  : "#dc2626"
              }}>
                {!license.configured
                  ? "Nicht konfiguriert"
                  : license.enabled
                  ? "Aktiv"
                  : "Inaktiv"}
              </strong>
            </p>

            <p>Bildschirm-Limit: {license.screen_limit}</p>
            <p>Verwendet: {license.used_screens}</p>
            <p>Verbleibend: {license.remaining_screens}</p>
             </div>
  ))}
  </div>
</div>
)}
{showRestaurants && (
        <section style={{
          background: "white",
          padding: "25px",
          borderRadius: "14px",
          marginTop: "25px"
        }}>
          <h2>Restaurantübersicht</h2>

          <button
            onClick={loadRestaurants}
            disabled={restaurantLoading}
            style={buttonStyle}
          >
            Aktualisieren
          </button>

          {restaurantLoading ? (
            <p>Restaurants werden geladen...</p>
          ) : restaurantError ? (
            <p style={{ color: "#dc2626" }}>
              {restaurantError}
            </p>
          ) : (
            <>
              <p>Restaurants: {restaurants.length}</p>

              {restaurants.length === 0 ? (
                <p>Keine Restaurants vorhanden.</p>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    textAlign: "left"
                  }}>
                    <thead>
                      <tr>
                        <th style={cellStyle}>Restaurant</th>
                        <th style={cellStyle}>Slug</th>
                        <th style={cellStyle}>Status</th>
                        <th style={cellStyle}>Erstellt am</th>
                      </tr>
                    </thead>

                    <tbody>
                      {restaurants.map((restaurant) => (
                        <tr key={restaurant.id}>
                          <td style={cellStyle}>
                            {restaurant.name}
                          </td>

                          <td style={cellStyle}>
                            {restaurant.slug}
                          </td>

                          <td style={{
                            ...cellStyle,
                            color: restaurant.active
                              ? "#15803d"
                              : "#dc2626"
                          }}>
                            {restaurant.active
                              ? "Aktiv"
                              : "Inaktiv"}
                         <button
  type="button"
  onClick={() => changeRestaurantStatus(restaurant)}
  disabled={updatingId !== null}
  style={{ ...buttonStyle, marginLeft: "10px" }}
>
  {updatingId === restaurant.id
    ? "Bitte warten..."
    : restaurant.active
      ? "Deaktivieren"
      : "Aktivieren"}
</button> </td>

                          <td style={cellStyle}>
                            {restaurant.created_at
                              ? new Date(
                                  restaurant.created_at
                                ).toLocaleDateString("de-DE")
                              : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}
 {showUsers && (
  <section style={{
    background: "white",
    padding: "25px",
    borderRadius: "14px",
    marginTop: "25px"
  }}>
    <h2>Benutzerübersicht</h2>

    <button
      style={buttonStyle}
      disabled={usersLoading}
      onClick={() => loadUsers(usersPage)}
    >
      Aktualisieren
    </button>

    {usersLoading ? (
      <p>Benutzer werden geladen...</p>
    ) : usersError ? (
      <p role="alert" style={{ color: "#dc2626" }}>
        {usersError}
      </p>
    ) : (
      <>
        <p>Benutzer auf dieser Seite: {users.length}</p>

        <div style={{ overflowX: "auto" }}>
          <table style={{
            width: "100%",
            borderCollapse: "collapse",
            textAlign: "left"
          }}>
            <thead>
              <tr>
                <th style={cellStyle}>E-Mail</th>
                <th style={cellStyle}>Restaurant / Rolle</th>
                <th style={cellStyle}>Erstellt am</th>
                <th style={cellStyle}>Letzte Anmeldung</th>
              </tr>
            </thead>

            <tbody>
              {users.map(user => (
                <tr key={user.id}>
                  <td style={cellStyle}>
                    {user.email || "-"}
                  </td>

                  <td style={cellStyle}>
                    {user.memberships?.length ? (
                      user.memberships.map(m => (
                        <div key={`${m.restaurant_id}-${m.role}`}>
                          {restaurants.find(
                            r => r.id === m.restaurant_id
                          )?.name || m.restaurant_id}
                          {" - "}
                          {m.role}
                        </div>
                      ))
                    ) : (
                      "Keine Restaurantzuordnung"
                    )}
                  </td>

                  <td style={cellStyle}>
                    {user.created_at
                      ? new Date(user.created_at)
                          .toLocaleDateString("de-DE")
                      : "-"}
                  </td>

                  <td style={cellStyle}>
                    {user.last_sign_in_at
                      ? new Date(user.last_sign_in_at)
                          .toLocaleString("de-DE")
                      : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {users.length === 0 && (
          <p>Keine Benutzer vorhanden.</p>
        )}

        <div style={{
          display: "flex",
          gap: "12px",
          alignItems: "center",
          marginTop: "20px"
        }}>
          <button
            style={buttonStyle}
            disabled={usersPage <= 1 || usersLoading}
            onClick={() => loadUsers(usersPage - 1)}
          >
            Zurück
          </button>

          <span>Seite {usersPage}</span>

          <button
            style={buttonStyle}
            disabled={!usersHasMore || usersLoading}
            onClick={() => loadUsers(usersPage + 1)}
          >
            Weiter
          </button>
        </div>
      </>
    )}
  </section>
)}
    </main>
  );
}

const buttonStyle = {
  background: "#2563eb",
  color: "white",
  border: "none",
  padding: "12px 18px",
  borderRadius: "8px",
  cursor: "pointer"
};

const cellStyle = {
  padding: "14px",
  borderBottom: "1px solid #e2e8f0"
};
