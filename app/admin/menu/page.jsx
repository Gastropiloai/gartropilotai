
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import ProductOptions from "./ProductOptions";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export default function MenuPage() {
  const [memberships, setMemberships] = useState([]);
  const [restaurantId, setRestaurantId] = useState("");
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [categoryName, setCategoryName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [imageErrors, setImageErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  useEffect(() => {
    async function initialize() {
      const { data, error } = await supabase.auth.getUser();

      if (error || !data.user) {
        window.location.replace("/login");
        return;
      }

      const result = await supabase
        .from("restaurant_users")
       .select("restaurant_id, restaurants(name)")
        .eq("user_id", data.user.id)
        .eq("role", "admin");

      if (result.error || !result.data?.length) {
        setError("Kein Zugriff auf die Menüverwaltung.");
        setLoading(false);
        return;
      }
      setUserEmail(data.user.email || "");
      setMemberships(result.data);
      setRestaurantId(result.data[0].restaurant_id);
    }

    initialize();
  }, []);

  async function loadMenu(id) {
    setLoading(true);
    setError("");

    const [c, p] = await Promise.all([
      supabase.from("menu_categories")
        .select("*")
        .eq("restaurant_id", id)
        .order("sort_order"),
      supabase.from("menu_items")
        .select("*")
        .eq("restaurant_id", id)
        .order("sort_order")
    ]);

    if (c.error || p.error) {
      setError(c.error?.message || p.error?.message);
      setCategories([]);
      setItems([]);
    } else {
      setCategories(c.data || []);
      setItems(p.data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    if (restaurantId) loadMenu(restaurantId);
  }, [restaurantId]);

  async function addCategory(e) {
    e.preventDefault();
    if (busy || !categoryName.trim()) return;

    setBusy(true);
    setError("");

    try {
      const { error } = await supabase
        .from("menu_categories")
        .insert({
          restaurant_id: restaurantId,
          name: categoryName.trim()
        });

      if (error) throw error;

      setCategoryName("");
      await loadMenu(restaurantId);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function changeCategory(category, rename = false) {
    if (busy || !restaurantId) return;

    let values = { active: !category.active };

    if (rename) {
      const newName = window.prompt(
        "Neuer Kategoriename:",
        category.name
      );

      if (!newName || !newName.trim()) return;

      values = { name: newName.trim() };
    }

    setBusy(true);
    setError("");

    try {
      const { error } = await supabase
        .from("menu_categories")
        .update(values)
        .eq("id", category.id)
        .eq("restaurant_id", restaurantId)
        .select("id")
        .single();

      if (error) throw error;

      await loadMenu(restaurantId);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function resetForm() {
    setEditingId(null);
    setName("");
    setPrice("");
    setDescription("");
    setCategoryId("");
  }

  async function saveItem(e) {
    e.preventDefault();
    if (busy) return;

    const amount = Number(price.replace(",", "."));

    if (!name.trim() || !price.trim() ||
        !Number.isFinite(amount) || amount < 0 ||
        !categories.some(c => c.id === categoryId)) {
      setError("Bitte gültige Produktdaten eingeben.");
      return;
    }

    setBusy(true);
    setError("");

    const values = {
      category_id: categoryId,
      name: name.trim(),
      price: amount,
      description: description.trim()
    };

    try {
      const result = editingId
        ? await supabase.from("menu_items")
            .update(values)
            .eq("id", editingId)
            .eq("restaurant_id", restaurantId)
            .select("id")
            .single()
        : await supabase.from("menu_items")
            .insert({
              ...values,
              restaurant_id: restaurantId
            })
            .select("id")
            .single();

      if (result.error) throw result.error;

      resetForm();
      await loadMenu(restaurantId);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function editItem(item) {
    setEditingId(item.id);
    setName(item.name);
    setPrice(String(item.price));
    setDescription(item.description || "");
    setCategoryId(item.category_id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function changeItem(item, remove = false) {
    if (busy) return;

    if (remove && !window.confirm(
      item.name + " wirklich löschen?"
    )) return;

    setBusy(true);
    setError("");

    try {
      const query = remove
        ? supabase.from("menu_items").delete()
        : supabase.from("menu_items")
            .update({ active: !item.active });

      const { error } = await query
        .eq("id", item.id)
        .eq("restaurant_id", restaurantId)
        .select("id")
        .single();

      if (error) throw error;

      if (editingId === item.id) resetForm();
      await loadMenu(restaurantId);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
async function changeItemImage(item, file, remove = false) {
  if (busy || !restaurantId) return;

  const showImageError = (message) => {
    setImageErrors(prev => ({
      ...prev,
      [item.id]: message
    }));
  };

  showImageError("");

  if (item.restaurant_id !== restaurantId) {
    showImageError("Kein Zugriff auf dieses Produkt.");
    return;
  }

  if (!remove && !file) return;

  const extensions = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp"
  };

  if (!remove) {
    if (!extensions[file.type]) {
      showImageError("Nur PNG, JPG und WebP erlaubt.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      showImageError("Das Bild darf maximal 2 MB groß sein.");
      return;
    }
  }

  if (remove && !window.confirm(
    "Produktbild wirklich entfernen?"
  )) return;

  setBusy(true);
  setError("");

  try {
    let imageUrl = null;

    if (!remove) {
      const path =
        restaurantId + "/" +
        crypto.randomUUID() + "." +
        extensions[file.type];

      const { error: uploadError } =
        await supabase.storage
          .from("menu-images")
          .upload(path, file, {
            contentType: file.type,
            upsert: false
          });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from("menu-images")
        .getPublicUrl(path);

      imageUrl = data.publicUrl;
    }

    const { error: updateError } =
      await supabase
        .from("menu_items")
        .update({ image_url: imageUrl })
        .eq("id", item.id)
        .eq("restaurant_id", restaurantId)
        .select("id")
        .single();

    if (updateError) throw updateError;

    await loadMenu(restaurantId);

  } catch (e) {
    showImageError(e.message || "Bild konnte nicht gespeichert werden.");
  } finally {
    setBusy(false);
  }
}
  const inputStyle = {
    padding: "12px",
    border: "1px solid #ccc",
    borderRadius: "8px",
    width: "100%",
    boxSizing: "border-box"
  };

  const buttonStyle = {
    padding: "10px 16px",
    background: "#166534",
    color: "white",
    border: "none",
    borderRadius: "8px",
    cursor: "pointer"
  };

  const cardStyle = {
    background: "white",
    padding: "20px",
    borderRadius: "12px",
    marginBottom: "20px",
    border: "1px solid #ddd"
  };

  if (loading) return <p>Speisekarte wird geladen...</p>;

  return (
    <main style={{
      maxWidth: "950px",
      margin: "auto",
      padding: "24px",
      fontFamily: "Arial, sans-serif"
    }}>
      <h1>GastroPilot AI</h1>
     <h2>Speisekarte – {memberships.find(m => m.restaurant_id === restaurantId)?.restaurants?.name || ""}</h2>
<p>{userEmail}</p>

      <a href="/admin">Zurück zur Bestellverwaltung</a>

      {error && (
        <p role="alert" style={{ color: "#dc2626" }}>
          {error}
        </p>
      )}

      {restaurantId && (
        <>
          {memberships.length > 1 && (
            <select
              style={inputStyle}
              value={restaurantId}
              disabled={busy}
              onChange={e => {
                resetForm();
                setCategories([]);
                setItems([]);
                setRestaurantId(e.target.value);
              }}
            >
              {memberships.map(m => (
                <option
                  key={m.restaurant_id}
                  value={m.restaurant_id}
                >
                  {m.restaurant_id}
                </option>
              ))}
            </select>
          )}

          <section style={cardStyle}>
            <h3>Kategorie hinzufügen</h3>

            <form onSubmit={addCategory}
              style={{ display: "grid", gap: "12px" }}>
              <input
                style={inputStyle}
                placeholder="z. B. Pizza, Döner, Getränke"
                value={categoryName}
                onChange={e => setCategoryName(e.target.value)}
                required
              />

              <button style={buttonStyle} disabled={busy}>
                Kategorie speichern
              </button>
            </form>
          </section>

          <section style={cardStyle}>
            <h3>
              {editingId
                ? "Produkt bearbeiten"
                : "Produkt hinzufügen"}
            </h3>

            <form onSubmit={saveItem}
              style={{ display: "grid", gap: "12px" }}>

              <select
                style={inputStyle}
                value={categoryId}
                onChange={e => setCategoryId(e.target.value)}
                required
              >
                <option value="">Kategorie auswählen</option>
                {categories.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <input
                style={inputStyle}
                placeholder="Produktname"
                value={name}
                onChange={e => setName(e.target.value)}
                required
              />

              <textarea
                style={inputStyle}
                placeholder="Beschreibung"
                value={description}
                onChange={e => setDescription(e.target.value)}
              />

              <input
                style={inputStyle}
                placeholder="Preis in Euro"
                inputMode="decimal"
                value={price}
                onChange={e => setPrice(e.target.value)}
                required
              />

              <button style={buttonStyle} disabled={busy}>
                Produkt speichern
              </button>

              {editingId && (
                <button type="button" onClick={resetForm}
                  disabled={busy}>
                  Abbrechen
                </button>
              )}
            </form>
          </section>

          <h3>Meine Speisekarte ({items.length})</h3>

          {categories.map(category => (
            <section key={category.id} style={cardStyle}>
              <h3>{category.name}</h3>
              <p>
                Kategorie: {category.active ? "Aktiv" : "Inaktiv"}
              </p>

              <div style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "8px",
                marginBottom: "15px"
              }}>
                <button
                  type="button"
                  style={buttonStyle}
                  disabled={busy}
                  onClick={() => changeCategory(category, true)}
                >
                  Kategorie bearbeiten
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => changeCategory(category)}
                >
                  {category.active
                    ? "Kategorie deaktivieren"
                    : "Kategorie aktivieren"}
                </button>
              </div>
              {items.filter(
                item => item.category_id === category.id
              ).map(item => (
                <div key={item.id} style={{
                  borderBottom: "1px solid #ddd",
                  padding: "15px 0"
                }}>
                  <strong>{item.name}</strong>
{item.image_url && (
  <img
    src={item.image_url}
    alt={item.name}
    loading="lazy"
    style={{
      width: "120px",
      height: "100px",
      objectFit: "cover",
      borderRadius: "10px",
      display: "block",
      marginTop: "10px"
    }}
  />
)}

<div style={{
  display: "flex",

flexWrap: "wrap",
alignItems: "flex-start",
gap: "8px",
marginTop: "10px"
}}>
  <input
    type="file"
    id={`image-${item.id}`}
    accept="image/png,image/jpeg,image/webp"
    disabled={busy}
    style={{ display: "none" }}
    onChange={e => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (file) changeItemImage(item, file);
    }}
  />

  <button
    type="button"
    style={buttonStyle}
    disabled={busy}
    onClick={() =>
      document.getElementById(`image-${item.id}`).click()
    }
  >
    {item.image_url
      ? "Bild ändern"
      : "Bild hochladen"}
  </button>

  {item.image_url && (
    <button
      type="button"
      disabled={busy}
      style={{
        ...buttonStyle,
        background: "#dc2626"
      }}
      onClick={() =>
        changeItemImage(item, null, true)
      }
    >
      Bild entfernen
   </button>
)}
<ProductOptions
  supabase={supabase}
  item={item}
  disabled={busy}
/>
</div>
              {imageErrors[item.id] && (
  <p
    role="alert"
    style={{
      color: "#dc2626",
      fontSize: "14px",
      fontWeight: "600",
      marginTop: "8px"
    }}
  >
    {imageErrors[item.id]}
  </p>
)}    
                  <p>
                    {Number(item.price).toLocaleString("de-DE", {
                      style: "currency",
                      currency: "EUR"
                    })}
                  </p>

                  <p>{item.description}</p>

                  <p>{item.active ? "Aktiv" : "Inaktiv"}</p>

                  <div style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "8px"
                  }}>
                    <button
                      style={buttonStyle}
                      disabled={busy}
                      onClick={() => editItem(item)}
                    >
                      Bearbeiten
                    </button>

                    <button
                      disabled={busy}
                      onClick={() => changeItem(item)}
                    >
                      {item.active
                        ? "Deaktivieren"
                        : "Aktivieren"}
                    </button>

                    <button
                      disabled={busy}
                      style={{
                        ...buttonStyle,
                        background: "#dc2626"
                      }}
                      onClick={() => changeItem(item, true)}
                    >
                      Löschen
                    </button>
                  </div>
                </div>
              ))}
            </section>
          ))}
        </>
      )}
    </main>
  );
}
