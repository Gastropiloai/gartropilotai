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
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [cart, setCart] = useState({});
  const [selectedOptions, setSelectedOptions] = useState({});
  const [orderType, setOrderType] = useState("Abholung");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
 const [street, setStreet] = useState("");
const [houseNumber, setHouseNumber] = useState("");
const [postalCode, setPostalCode] = useState("");
const [city, setCity] = useState("");

const address = `${street.trim()} ${houseNumber.trim()}, ${postalCode.trim()} ${city.trim()}, Deutschland`;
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

  function getSelectedIds(item) {
  return [...(selectedOptions[item.id] || [])].sort();
}

function getCartKey(item, optionIds = getSelectedIds(item)) {
  return [item.id, ...optionIds].join(":");
}

function getSelectedDetails(item, optionIds) {
  return (item.option_groups || [])
    .flatMap(group => group.options || [])
    .filter(option => optionIds.includes(option.id));
}

function getUnitPriceCents(item, optionIds) {
  return Math.round(Number(item.price) * 100) +
    getSelectedDetails(item, optionIds).reduce(
      (sum, option) =>
        sum + Math.round(Number(option.extra_price) * 100),
      0
    );
}

function changeQuantity(id, amount, optionIds) {
  if (busy.current) return;

  const item = items.find(p => p.id === id);
  if (!item) return;

  const chosen = [...(optionIds || getSelectedIds(item))].sort();

  setSuccess("");
  setMessage("");

  if (amount > 0) {
    for (const group of item.option_groups || []) {
      const count = (group.options || []).filter(
        option => chosen.includes(option.id)
      ).length;

      if (
        count < group.min_selections ||
        count > group.max_selections
      ) {
        setMessage(`Bitte Auswahl prüfen: ${group.name}.`);
        return;
      }
    }
  }

  const key = getCartKey(item, chosen);

  setCart(previous => {
    const next = { ...previous };
    const quantity = (next[key]?.quantity || 0) + amount;

    if (quantity <= 0) {
      delete next[key];
    } else if (quantity <= 99) {
      next[key] = {
        key,
        id: item.id,
        name: item.name,
        quantity,
        option_ids: chosen,
        options: getSelectedDetails(item, chosen),
        unitPriceCents: getUnitPriceCents(item, chosen)
      };
    }

    return next;
  });
}

const cartItems = Object.values(cart);

const subtotalCents = cartItems.reduce(
  (sum, item) =>
    sum + item.unitPriceCents * item.quantity,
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
  quantity: item.quantity,
  option_ids: item.option_ids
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
    background: restaurant?.header_color || "#111827",
    color: (() => {
        const hex = restaurant?.header_color || "#111827";
        const rgb = [1, 3, 5].map(i => {
            const v = parseInt(hex.slice(i, i + 2), 16) / 255;
            return v <= 0.04045
                ? v / 12.92
                : Math.pow((v + 0.055) / 1.055, 2.4);
        });
        const luminance =
            0.2126 * rgb[0] +
            0.7152 * rgb[1] +
            0.0722 * rgb[2];

        return luminance > 0.179 ? "#000000" : "#ffffff";
    })(),
    padding: 24,
    borderRadius: 16,
    textAlign: "center"
}}>
       {restaurant?.logo_url && (
  <img
    src={restaurant.logo_url}
    alt={restaurant.name || "Restaurant"}
    style={{
      width: 160,
      maxWidth: "100%",
      height: 100,
      objectFit: "contain",
     
      borderRadius: 12,
      padding: 8
    }}
    onError={e => {
      e.currentTarget.style.display = "none";
    }}
  />
)}
<h1>{restaurant?.name || "Restaurant"}</h1>
<p>Digitale Speisekarte</p>
      </header>

      {loading && <p>Speisekarte wird geladen...</p>}

      {error && (
        <p style={{ color: "red" }}>{error}</p>
      )}

      {!loading && !error && items.length === 0 && (
        <p>Keine aktiven Produkte vorhanden.</p>
      )}

      {!loading && !error && categories.length > 0 && (
        <nav aria-label="Speisekategorien" style={{
          position: "sticky",
          top: 0,
          zIndex: 10,
          display: "flex",
          gap: 8,
          overflowX: "auto",
          background: "#ffffff",
          padding: "12px 4px",
          marginTop: 12,
          borderBottom: "1px solid #cbd5e1"
        }}>
          {[{ id: null, name: "Alle" }, ...categories].map(category => (
            <button
              key={category.id ?? "all"}
              type="button"
              aria-pressed={selectedCategory === category.id}
              onClick={() => setSelectedCategory(category.id)}
              style={{
                ...buttonStyle,
                flexShrink: 0,
                whiteSpace: "nowrap",
                background: selectedCategory === category.id ? "#15803d" : "#475569"
              }}
            >
              {category.name}
            </button>
          ))}
        </nav>
      )}

      {!loading && !error && categories
        .filter(category => selectedCategory === null || category.id === selectedCategory)
        .map(category => (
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
               justifyContent: "flex-start",
              alignItems: "flex-start",
                flexWrap: "wrap",
                gap: 12
              }}>

                <div>
                 {item.image_url && (
  <img
    src={item.image_url}
    alt={item.name}
    loading="lazy"
    referrerPolicy="no-referrer"
    onError={e => {
      e.currentTarget.style.display = "none";
    }}
    style={{
      display: "block",
      width: "140px",
      maxWidth: "100%",
      height: "100px",
      objectFit: "cover",
      borderRadius: "10px",
      marginBottom: "10px"
    }}
  />
)} 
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

              <div style={{
  flex: "1 1 240px",
  minWidth: 0,
  textAlign: "right"
}}>
                 {(item.option_groups || []).map(group => (
  <fieldset
    key={group.id}
    style={{
      border: "1px solid #cbd5e1",
      borderRadius: 8,
      padding: 10,
      marginBottom: 10,
      textAlign: "left"
    }}
  >
    <legend>{group.name}</legend>

    <small>
      Auswahl: {group.min_selections} bis {group.max_selections}
    </small>

    {(group.options || []).map(option => {
      const chosen = getSelectedIds(item);
      const checked = chosen.includes(option.id);
      const count = (group.options || []).filter(
        o => chosen.includes(o.id)
      ).length;

      return (
        <label
          key={option.id}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "6px 0"
          }}
        >
          <input
            type="checkbox"
            checked={checked}
            disabled={
              disabled ||
              (!checked && count >= group.max_selections)
            }
            onChange={e => {
              const isChecked = e.target.checked;

              setSelectedOptions(previous => {
                const current = previous[item.id] || [];

                return {
                  ...previous,
                  [item.id]: isChecked
                    ? [...new Set([...current, option.id])]
                    : current.filter(id => id !== option.id)
                };
              });
            }}
          />

          {option.name}

          {Number(option.extra_price) > 0 && (
            <span>+ {euro(option.extra_price)}</span>
          )}
        </label>
      );
    })}
  </fieldset>
))}

<strong>
  {euro(getUnitPriceCents(item, getSelectedIds(item)) / 100)}
</strong>


<div style={{
  display: "flex",
  alignItems: "center",
  justifyContent: "flex-end",
  gap: 10,
  marginTop: 10
}}>
  
  <button
    type="button"
    style={buttonStyle}
    disabled={disabled || !cart[getCartKey(item)]?.quantity}
    onClick={() => changeQuantity(item.id, -1)}
  >
    −
  </button>

  <strong>
    {cart[getCartKey(item)]?.quantity || 0}
  </strong>

  <button
    type="button"
    style={buttonStyle}
    disabled={
      disabled ||
      (cart[getCartKey(item)]?.quantity || 0) >= 99
    }
    onClick={() => changeQuantity(item.id, 1)}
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
  <div key={item.key} style={{
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    padding: "10px 0",
    borderBottom: "1px solid #cbd5e1"
  }}>
    <div>
      <strong>
        {item.quantity} × {item.name}
      </strong>

      {item.options.map(option => (
        <div key={option.id} style={{
          fontSize: 13,
          color: "#64748b",
          marginTop: 4
        }}>
          + {option.name}
          {Number(option.extra_price) > 0 &&
            ` (${euro(option.extra_price)})`}
        </div>
      ))}

      <div style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        marginTop: 8
      }}>
        <button
          type="button"
          style={buttonStyle}
          disabled={disabled}
          onClick={() =>
            changeQuantity(item.id, -1, item.option_ids)
          }
        >
          −
        </button>

        <strong>{item.quantity}</strong>

        <button
          type="button"
          style={buttonStyle}
          disabled={disabled || item.quantity >= 99}
          onClick={() =>
            changeQuantity(item.id, 1, item.option_ids)
          }
        >
          +
        </button>
      </div>
    </div>

    <strong>
      {euro(item.unitPriceCents * item.quantity / 100)}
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
