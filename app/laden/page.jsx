"use client";

import { useEffect, useState, useRef } from "react";
import { createClient } from "@supabase/supabase-js";

const euro = value =>
  Number(value).toLocaleString("de-DE", {
    style: "currency",
    currency: "EUR"
  });

export default function Laden() {
  const [slug, setSlug] = useState("");
  const [restaurant, setRestaurant] = useState(null);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [cart, setCart] = useState({});
  const [orderType, setOrderType] = useState("Abholung");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  <input
  style={inputStyle}
  placeholder="Straße"
  value={street}
  maxLength={120}
  onChange={event => {
    setStreet(event.target.value);
    setDelivery(null);
    setMessage("");
  }}
  required
/>

<input
  style={inputStyle}
  placeholder="Hausnummer"
  value={houseNumber}
  maxLength={15}
  onChange={event => {
    setHouseNumber(event.target.value);
    setDelivery(null);
    setMessage("");
  }}
  required
/>

<input
  style={inputStyle}
  placeholder="Postleitzahl"
  value={postalCode}
  inputMode="numeric"
  pattern="[0-9]{5}"
  maxLength={5}
  onChange={event => {
    setPostalCode(
      event.target.value.replace(/\D/g, "")
    );
    setDelivery(null);
    setMessage("");
  }}
  required
/>

<input
  style={inputStyle}
  placeholder="Ort"
  value={city}
  maxLength={100}
  onChange={event => {
    setCity(event.target.value);
    setDelivery(null);
    setMessage("");
  }}
  required
/>
  const [table, setTable] = useState("1");
  const [notes, setNotes] = useState("");

  const [delivery, setDelivery] = useState(null);
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState("");

  const busy = useRef(false);

  useEffect(() => {
    async function loadMenu() {
      try {
        const currentSlug = new URLSearchParams(
          window.location.search
        ).get("slug")?.trim();

        if (!currentSlug) {
          setError("Kein Restaurant ausgewählt.");
          return;
        }

        setSlug(currentSlug);

        const supabase = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
          {
            auth: {
              persistSession: false,
              autoRefreshToken: false,
              detectSessionInUrl: false
            }
          }
        );

        const { data, error: menuError } =
          await supabase.rpc("get_public_menu", {
            p_slug: currentSlug
          });

        if (menuError) throw menuError;

        if (!data?.restaurant) {
          setError("Restaurant derzeit nicht verfügbar.");
          return;
        }

        setRestaurant(data.restaurant);
        setCategories(data.categories || []);
        setItems(data.items || []);

      } catch {
        setError("Speisekarte konnte nicht geladen werden.");
      } finally {
        setLoading(false);
      }
    }

    loadMenu();
  }, []);

  function changeQuantity(id, amount) {
    if (busy.current) return;

    setSuccess("");
    setMessage("");

    setCart(previous => {
      const next = { ...previous };
      const quantity = (next[id] || 0) + amount;

      if (quantity <= 0) {
        delete next[id];
      } else if (quantity <= 99) {
        next[id] = quantity;
      }

      return next;
    });
  }

  const cartItems = items.filter(
    item => cart[item.id] > 0
  );

  const subtotalCents = cartItems.reduce(
    (sum, item) =>
      sum +
      Math.round(Number(item.price) * 100) *
      cart[item.id],
    0
  );

  const subtotal = subtotalCents / 100;

  const deliveryFee =
    orderType === "Lieferung" &&
    delivery?.lieferbar === true
      ? Number(delivery.liefergebuehr)
      : 0;

  const total =
    (subtotalCents +
      Math.round(deliveryFee * 100)) / 100;

  async function checkDelivery() {
    if (busy.current) return;

    setMessage("");
    setDelivery(null);

   if (
  !street.trim() ||
  !houseNumber.trim() ||
  !/^\d{5}$/.test(postalCode.trim()) ||
  !city.trim()
) {
      setMessage("Bitte vollständige Adresse eingeben.");
      return;
    }

    busy.current = true;
    setChecking(true);

    try {
      const response = await fetch(
        "/api/liefergebiet",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            slug,
            adresse: address.trim()
          })
        }
      );

      const data = await response.json();

      if (!response.ok || !data.lieferbar) {
        throw new Error(
          data.error ||
          data.nachricht ||
          "Lieferung nicht möglich."
        );
      }

      if (
        typeof data.liefergebuehr !== "number" ||
        !Number.isFinite(data.liefergebuehr) ||
        data.liefergebuehr < 0
      ) {
        throw new Error("Ungültige Liefergebühr.");
      }

      setDelivery(data);

    } catch (err) {
      setMessage(err.message);
    } finally {
      busy.current = false;
      setChecking(false);
    }
  }

  async function sendOrder(event) {
    event.preventDefault();

    if (busy.current) return;

    setMessage("");
    setSuccess("");

    if (cartItems.length === 0) {
      setMessage("Ihr Warenkorb ist leer.");
      return;
    }

    if (!name.trim() || !phone.trim()) {
      setMessage("Bitte Name und Telefonnummer eingeben.");
      return;
    }

    if (orderType === "Lieferung") {
      if (!delivery?.lieferbar) {
        setMessage("Bitte zuerst Lieferadresse prüfen.");
        return;
      }

      if (subtotal < Number(delivery.mindestbestellwert)) {
        setMessage(
          "Mindestbestellwert: " +
          euro(delivery.mindestbestellwert)
        );
        return;
      }
    }

    busy.current = true;
    setSending(true);

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          slug,
          order_type: orderType,
          customer_name: name.trim(),
          customer_phone: phone.trim(),
          delivery_address:
            orderType === "Lieferung"
              ? address.trim()
              : null,
          table_number:
            orderType === "Im Laden"
              ? Number(table)
              : null,
          notes,
          items: cartItems.map(item => ({
            id: item.id,
            quantity: cart[item.id]
          })),
          total_amount: total
        })
      });

      const data = await response.json();

      if (!response.ok || data.success !== true) {
        throw new Error(
          data.error ||
          "Bestellung konnte nicht gespeichert werden."
        );
      }

      setSuccess(
        "Vielen Dank! Ihre Bestellung wurde erfolgreich übermittelt."
      );

      setCart({});
      setDelivery(null);
      setNotes("");

    } catch (err) {
      setMessage(err.message);
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  const inputStyle = {
    width: "100%",
    padding: 12,
    marginBottom: 12,
    border: "1px solid #cbd5e1",
    borderRadius: 8,
    boxSizing: "border-box",
    fontSize: 16,
    background: "white",
    color: "#172033"
  };

  const buttonStyle = {
    background: "#111827",
    color: "white",
    border: "none",
    borderRadius: 8,
    padding: "10px 16px",
    cursor: "pointer",
    fontSize: 16
  };

  const disabled = sending || checking;

  return (
    <main style={{
      maxWidth: 900,
      margin: "auto",
      padding: 20,
      fontFamily: "Arial, sans-serif"
    }}>

      <header style={{
        background: "#111827",
        color: "white",
        padding: 24,
        borderRadius: 16
      }}>
        <h1>GastroPilot AI</h1>
        <h2>{restaurant?.name || "Restaurant"}</h2>
        <p>Digitale Speisekarte</p>
      </header>

      {loading && <p>Speisekarte wird geladen...</p>}

      {error && (
        <p style={{ color: "red" }}>{error}</p>
      )}

      {!loading && !error && items.length === 0 && (
        <p>Keine aktiven Produkte vorhanden.</p>
      )}

      {!loading && !error && categories.map(category => (
        <section key={category.id}>
          <h2>{category.name}</h2>

          {items
            .filter(item => item.category_id === category.id)
            .map(item => (
              <div key={item.id} style={{
                padding: 18,
                marginBottom: 10,
                background: "#f1f5f9",
                color: "#172033",
                borderRadius: 12,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 12
              }}>

                <div>
                  <strong>{item.name}</strong>

                  {item.description && (
                    <div style={{
                      fontSize: 13,
                      color: "#64748b",
                      marginTop: 5
                    }}>
                      {item.description}
                    </div>
                  )}
                </div>

                <div style={{ textAlign: "right" }}>
                  <strong>{euro(item.price)}</strong>

                  <div style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    marginTop: 10
                  }}>
                    <button
                      type="button"
                      style={buttonStyle}
                      disabled={disabled || !cart[item.id]}
                      onClick={() =>
                        changeQuantity(item.id, -1)
                      }
                    >
                      −
                    </button>

                    <strong>{cart[item.id] || 0}</strong>

                    <button
                      type="button"
                      style={buttonStyle}
                      disabled={disabled || cart[item.id] >= 99}
                      onClick={() =>
                        changeQuantity(item.id, 1)
                      }
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            ))}
        </section>
      ))}

      {!loading && !error && (
        <section style={{
          background: "#f1f5f9",
          color: "#172033",
          padding: 24,
          borderRadius: 16,
          marginTop: 30
        }}>

          <h2>🛒 Warenkorb</h2>

          {cartItems.length === 0 && (
            <p>Ihr Warenkorb ist leer.</p>
          )}

          {cartItems.map(item => (
            <div key={item.id} style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "10px 0",
              borderBottom: "1px solid #cbd5e1"
            }}>
              <span>
                {cart[item.id]} × {item.name}
              </span>

              <strong>
                {euro(
                  Math.round(Number(item.price) * 100) *
                  cart[item.id] / 100
                )}
              </strong>
            </div>
          ))}

          {cartItems.length > 0 && (
            <form onSubmit={sendOrder}>

              <fieldset
                disabled={disabled}
                style={{
                  border: 0,
                  padding: 0,
                  margin: 0,
                  minWidth: 0
                }}
              >

                <h3>Bestellart</h3>

                <select
                  style={inputStyle}
                  value={orderType}
                  onChange={event => {
                    setOrderType(event.target.value);
                    setDelivery(null);
                    setMessage("");
                  }}
                >
                  <option value="Abholung">
                    Abholung
                  </option>

                  <option value="Lieferung">
                    Lieferung
                  </option>

                  <option value="Im Laden">
                    Im Laden
                  </option>
                </select>

                <h3>Ihre Daten</h3>

                <input
                  style={inputStyle}
                  placeholder="Ihr Name"
                  value={name}
                  maxLength={150}
                  onChange={event =>
                    setName(event.target.value)
                  }
                  required
                />

                <input
                  style={inputStyle}
                  type="tel"
                  placeholder="Telefonnummer"
                  value={phone}
                  maxLength={50}
                  onChange={event =>
                    setPhone(event.target.value)
                  }
                  required
                />

                {orderType === "Im Laden" && (
                  <>
                    <label>Tischnummer</label>

                    <select
                      style={inputStyle}
                      value={table}
                      onChange={event =>
                        setTable(event.target.value)
                      }
                    >
                      {Array.from(
                        { length: 20 },
                        (_, i) => i + 1
                      ).map(number => (
                        <option
                          key={number}
                          value={number}
                        >
                          Tisch {number}
                        </option>
                      ))}
                    </select>
                  </>
                )}

                {orderType === "Lieferung" && (
                  <>
                   <input
  style={inputStyle}
  placeholder="Straße"
  value={street}
  onChange={event => {
    setStreet(event.target.value);
    setDelivery(null);
    setMessage("");
  }}
  required
/>

<input
  style={inputStyle}
  placeholder="Hausnummer"
  value={houseNumber}
  onChange={event => {
    setHouseNumber(event.target.value);
    setDelivery(null);
    setMessage("");
  }}
  required
/>

<input
  style={inputStyle}
  placeholder="Postleitzahl"
  value={postalCode}
  inputMode="numeric"
  pattern="[0-9]{5}"
  maxLength={5}
  onChange={event => {
    setPostalCode(event.target.value.replace(/\D/g, ""));
    setDelivery(null);
    setMessage("");
  }}
  required
/>

<input
  style={inputStyle}
  placeholder="Ort"
  value={city}
  onChange={event => {
    setCity(event.target.value);
    setDelivery(null);
    setMessage("");
  }}
  required
/>
                    <button
                      type="button"
                      style={buttonStyle}
                      onClick={checkDelivery}
                    >
                      Lieferadresse prüfen
                    </button>

                    {checking && (
                      <p>Adresse wird geprüft...</p>
                    )}

                    {delivery?.lieferbar && (
                      <div style={{
                        color: "#15803d",
                        marginTop: 12
                      }}>
                        <p>✓ Lieferung möglich</p>

                        <p>
                          Entfernung: {delivery.entfernungKm} km
                        </p>

                        <p>
                          Liefergebühr: {euro(deliveryFee)}
                        </p>

                        <p>
                          Mindestbestellwert:{" "}
                          {euro(delivery.mindestbestellwert)}
                        </p>
                      </div>
                    )}
                  </>
                )}

                <h3>Anmerkungen</h3>

                <textarea
                  style={inputStyle}
                  placeholder="Besondere Wünsche..."
                  value={notes}
                  maxLength={1000}
                  onChange={event =>
                    setNotes(event.target.value)
                  }
                />

                <p>Zwischensumme: {euro(subtotal)}</p>

                {orderType === "Lieferung" && (
                  <p>
                    Liefergebühr:{" "}
                    {delivery?.lieferbar
                      ? euro(deliveryFee)
                      : "Noch nicht berechnet"}
                  </p>
                )}

                <h2>
                  {orderType === "Lieferung" &&
                  !delivery?.lieferbar
                    ? "Zwischensumme: "
                    : "Gesamt: "}
                  {euro(total)}
                </h2>

                <button
                  type="submit"
                  disabled={
                    disabled ||
                    (
                      orderType === "Lieferung" &&
                      (
                        !delivery?.lieferbar ||
                        subtotal <
                          Number(delivery.mindestbestellwert)
                      )
                    )
                  }
                  style={{
                    ...buttonStyle,
                    width: "100%",
                    background: "#15803d",
                    padding: 16,
                    fontWeight: "bold"
                  }}
                >
                  {sending
                    ? "Bestellung wird gesendet..."
                    : "Zahlungspflichtig bestellen"}
                </button>

              </fieldset>
            </form>
          )}

          {message && (
            <p role="alert" style={{ color: "#b91c1c" }}>
              {message}
            </p>
          )}

          {success && (
            <p role="status" style={{
              color: "#15803d",
              fontWeight: "bold"
            }}>
              {success}
            </p>
          )}

        </section>
      )}

      <footer style={{ marginTop: 30 }}>
        GastroPilot AI – Testversion
      </footer>

    </main>
  );
}
