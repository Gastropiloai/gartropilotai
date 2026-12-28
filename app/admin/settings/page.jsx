"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export default function RestaurantSettings() {
  const [restaurantId, setRestaurantId] = useState(null);
  const [restaurantName, setRestaurantName] = useState("");
  const [address, setAddress] = useState("");
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  const [maxKm, setMaxKm] = useState("");
  const [minOrder, setMinOrder] = useState("");
  const [fees, setFees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        const { data, error } = await supabase.auth.getUser();

        if (!active) return;

        if (error || !data?.user) {
          window.location.replace("/login");
          return;
        }

        const { data: membership, error: memberError } =
          await supabase
            .from("restaurant_users")
            .select("restaurant_id, role")
            .eq("user_id", data.user.id)
            .maybeSingle();

        if (memberError) throw memberError;

        if (!membership || membership.role !== "admin") {
          throw new Error("Keine Berechtigung.");
        }

        const { data: restaurant, error: restaurantError } =
          await supabase
            .from("restaurants")
            .select(
              "id, name, address, delivery_enabled, max_delivery_km, min_order_amount, delivery_fees"
            )
            .eq("id", membership.restaurant_id)
            .single();

        if (restaurantError) throw restaurantError;
        if (!active) return;

        setRestaurantId(restaurant.id);
        setRestaurantName(restaurant.name);
        setAddress(restaurant.address || "");
        setDeliveryEnabled(restaurant.delivery_enabled === true);
        setMaxKm(restaurant.max_delivery_km ?? "");
        setMinOrder(restaurant.min_order_amount ?? "");

        setFees(
          Array.isArray(restaurant.delivery_fees) &&
          restaurant.delivery_fees.length > 0
            ? restaurant.delivery_fees.map(item => ({
                max_km: item.max_km ?? "",
                fee: item.fee ?? ""
              }))
            : [{ max_km: "", fee: "" }]
        );
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    initialize();

    const { data: { subscription } } =
      supabase.auth.onAuthStateChange(event => {
        if (event === "SIGNED_OUT") {
          setRestaurantId(null);
          window.location.replace("/login");
        }
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  function updateFee(index, field, value) {
    setFees(previous =>
      previous.map((item, i) =>
        i === index
          ? { ...item, [field]: value }
          : item
      )
    );
  }

  function addFee() {
    setFees(previous => [
      ...previous,
      { max_km: "", fee: "" }
    ]);
  }

  function removeFee(index) {
    setFees(previous =>
      previous.filter((_, i) => i !== index)
    );
  }

  async function saveSettings(event) {
    event.preventDefault();

    if (!restaurantId || saving) return;

    setError("");
    setSuccess("");
    setSaving(true);

    try {
      const distance = Number(maxKm);
      const minimum = Number(minOrder);

      if (
        address.trim().length < 8 ||
        String(maxKm).trim() === "" ||
        String(minOrder).trim() === "" ||
        !Number.isFinite(distance) ||
        !Number.isFinite(minimum) ||
        distance <= 0 ||
        minimum < 0
      ) {
        throw new Error("Bitte gültige Lieferbedingungen eingeben.");
      }

      if (
        fees.length === 0 ||
        fees.some(item =>
          String(item.max_km).trim() === "" ||
          String(item.fee).trim() === ""
        )
      ) {
        throw new Error("Bitte alle Gebührenstufen ausfüllen.");
      }

      const cleanFees = fees.map(item => ({
        max_km: Number(item.max_km),
        fee: Number(item.fee)
      })).sort((a, b) => a.max_km - b.max_km);

      let previousKm = 0;

      for (const item of cleanFees) {
        if (
          !Number.isFinite(item.max_km) ||
          !Number.isFinite(item.fee) ||
          item.max_km <= previousKm ||
          item.max_km > distance ||
          item.fee < 0
        ) {
          throw new Error("Ungültige Gebührenstufe.");
        }

        previousKm = item.max_km;
      }

      if (previousKm !== distance) {
        throw new Error(
          "Die letzte Gebührenstufe muss der maximalen Lieferentfernung entsprechen."
        );
      }

      const { data, error } = await supabase.rpc(
        "update_restaurant_settings",
        {
          p_restaurant_id: restaurantId,
          p_address: address.trim(),
          p_delivery_enabled: deliveryEnabled,
          p_max_delivery_km: distance,
          p_min_order_amount: minimum,
          p_delivery_fees: cleanFees
        }
      );

      if (error) throw error;

      if (data !== true) {
        throw new Error("Speichern fehlgeschlagen.");
      }

      setFees(cleanFees);
      setSuccess("Einstellungen erfolgreich gespeichert.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const inputStyle = {
    width: "100%",
    padding: 12,
    border: "1px solid #cbd5e1",
    borderRadius: 8,
    boxSizing: "border-box",
    marginTop: 6,
    fontSize: 16
  };

  const buttonStyle = {
    background: "#166534",
    color: "white",
    padding: "12px 18px",
    border: "none",
    borderRadius: 8,
    cursor: "pointer",
    fontWeight: "bold"
  };

  return (
    <main style={{
      maxWidth: 750,
      margin: "auto",
      padding: 24,
      fontFamily: "Arial, sans-serif"
    }}>
      <a href="/admin" style={{ color: "#166534" }}>
        ← Zurück zur Bestellverwaltung
      </a>

      <h1>Restaurant-Einstellungen</h1>

      {loading && <p>Einstellungen werden geladen...</p>}

      {error && (
        <p role="alert" style={{
          color: "#b91c1c",
          background: "#fee2e2",
          padding: 12,
          borderRadius: 8
        }}>
          {error}
        </p>
      )}

      {success && (
        <p role="status" style={{
          color: "#166534",
          background: "#dcfce7",
          padding: 12,
          borderRadius: 8
        }}>
          {success}
        </p>
      )}

      {!loading && restaurantId && (
        <form onSubmit={saveSettings}>
          <fieldset disabled={saving} style={{
            border: 0,
            padding: 0,
            margin: 0
          }}>
            <h2>{restaurantName}</h2>

            <section style={{
              border: "1px solid #ddd",
              borderRadius: 12,
              padding: 20,
              marginBottom: 20
            }}>
              <h3>Restaurant-Adresse</h3>

              <label>
                Straße, Hausnummer, PLZ und Ort
                <input
                  style={inputStyle}
                  value={address}
                  onChange={e => setAddress(e.target.value)}
                  maxLength={300}
                  required
                />
              </label>
            </section>

            <section style={{
              border: "1px solid #ddd",
              borderRadius: 12,
              padding: 20,
              marginBottom: 20
            }}>
              <h3>Lieferbedingungen</h3>

              <label style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginBottom: 20
              }}>
                <input
                  type="checkbox"
                  checked={deliveryEnabled}
                  onChange={e =>
                    setDeliveryEnabled(e.target.checked)
                  }
                />
                Lieferung anbieten
              </label>

              <label>
                Maximale Lieferentfernung (km)
                <input
                  style={inputStyle}
                  type="number"
                  min="0.01"
                  max="9999.99"
                  step="0.01"
                  value={maxKm}
                  onChange={e => setMaxKm(e.target.value)}
                  required
                />
              </label>

              <label style={{
                display: "block",
                marginTop: 18
              }}>
                Mindestbestellwert (€)
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  max="99999999.99"
                  step="0.01"
                  value={minOrder}
                  onChange={e => setMinOrder(e.target.value)}
                  required
                />
              </label>
            </section>

            <section style={{
              border: "1px solid #ddd",
              borderRadius: 12,
              padding: 20,
              marginBottom: 20
            }}>
              <h3>Liefergebühren nach Entfernung</h3>

              <p style={{ fontSize: 14 }}>
                Die letzte Gebührenstufe muss die maximale
                Lieferentfernung abdecken.
              </p>

              {fees.map((item, index) => (
                <div key={index} style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr auto",
                  alignItems: "end",
                  gap: 10,
                  marginBottom: 15
                }}>
                  <label>
                    Bis km
                    <input
                      style={inputStyle}
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={item.max_km}
                      onChange={e =>
                        updateFee(index, "max_km", e.target.value)
                      }
                      required
                    />
                  </label>

                  <label>
                    Gebühr (€)
                    <input
                      style={inputStyle}
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.fee}
                      onChange={e =>
                        updateFee(index, "fee", e.target.value)
                      }
                      required
                    />
                  </label>

                  <button
                    type="button"
                    aria-label="Gebührenstufe entfernen"
                    disabled={fees.length <= 1}
                    onClick={() => removeFee(index)}
                    style={{
                      ...buttonStyle,
                      background: "#b91c1c"
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}

              <button
                type="button"
                disabled={fees.length >= 100}
                onClick={addFee}
                style={{
                  ...buttonStyle,
                  background: "#2563eb"
                }}
              >
                + Gebührenstufe hinzufügen
              </button>
            </section>

            <button
              type="submit"
              disabled={saving}
              style={{
                ...buttonStyle,
                width: "100%",
                fontSize: 16,
                opacity: saving ? 0.6 : 1
              }}
            >
              {saving
                ? "Wird gespeichert..."
                : "Einstellungen speichern"}
            </button>
          </fieldset>
        </form>
      )}
    </main>
  );
}
