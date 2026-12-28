
"use client";

import { useState, useRef, useEffect } from "react";

export default function ProductOptions({
  supabase,
  item,
  disabled = false
}) {
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const lock = useRef(false);
useEffect(() => {
  execute(async () => false);
}, [item.id, supabase]);
  async function loadOptions() {
    const { data, error } = await supabase
      .from("menu_option_groups")
      .select("*, menu_options(*)")
      .eq("menu_item_id", item.id)
      .order("sort_order")
      .order("created_at");

    if (error) throw error;

    setGroups((data || []).map(group => ({
      ...group,
      menu_options: (group.menu_options || [])
        .sort((a, b) =>
          a.sort_order - b.sort_order ||
          a.created_at.localeCompare(b.created_at)
        )
    })));
  }

  async function execute(action) {
    if (lock.current || disabled) return;

    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");

    try {
      const changed = await action();
      await loadOptions();

      if (changed) {
        setSuccess("Änderungen gespeichert.");
      }
    } catch (e) {
      setError(e.message || "Ein Fehler ist aufgetreten.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function toggleOpen() {
    if (open) {
      setOpen(false);
      return;
    }

    setOpen(true);
    await execute(async () => false);
  }

  async function saveGroup(group = null) {
    await execute(async () => {
      const name = window.prompt(
        "Name der Optionsgruppe:",
        group?.name || ""
      );

      if (name === null) return false;

      const min = window.prompt(
        "Minimale Auswahl (0 = freiwillig):",
        String(group?.min_selections ?? 0)
      );

      if (min === null) return false;

      const max = window.prompt(
        "Maximale Auswahl:",
        String(group?.max_selections ?? 1)
      );

      if (max === null) return false;

      const minimum = Number(min);
      const maximum = Number(max);

      if (
        !name.trim() ||
        name.trim().length > 100 ||
        !min.trim() ||
        !max.trim() ||
        !Number.isInteger(minimum) ||
        !Number.isInteger(maximum) ||
        minimum < 0 ||
        maximum < 1 ||
        maximum > 99 ||
        minimum > maximum
      ) {
        throw new Error("Ungültige Optionsgruppe.");
      }

      if (
        group?.active &&
        group.menu_options.filter(o => o.active).length
          < minimum
      ) {
        throw new Error(
          "Nicht genügend aktive Optionen vorhanden."
        );
      }

      const values = {
        name: name.trim(),
        min_selections: minimum,
        max_selections: maximum
      };

      const result = group
        ? await supabase
            .from("menu_option_groups")
            .update(values)
            .eq("id", group.id)
            .eq("menu_item_id", item.id)
            .select("id")
            .single()
        : await supabase
            .from("menu_option_groups")
            .insert({
              ...values,
              menu_item_id: item.id,
              active: false
            })
            .select("id")
            .single();

      if (result.error) throw result.error;

      return true;
    });
  }

  async function saveOption(group, option = null) {
    await execute(async () => {
      const name = window.prompt(
        "Name der Option:",
        option?.name || ""
      );

      if (name === null) return false;

      const price = window.prompt(
        "Aufpreis in Euro (0 = kostenlos):",
        String(option?.extra_price ?? 0)
      );

      if (price === null) return false;

      const amount = Number(price.replace(",", "."));

      if (
        !name.trim() ||
        name.trim().length > 100 ||
        !price.trim() ||
        !Number.isFinite(amount) ||
        amount < 0 ||
        amount > 9999.99
      ) {
        throw new Error(
          "Ungültiger Name oder Aufpreis."
        );
      }

      const values = {
        name: name.trim(),
        extra_price: Math.round(amount * 100) / 100
      };

      const result = option
        ? await supabase
            .from("menu_options")
            .update(values)
            .eq("id", option.id)
            .eq("group_id", group.id)
            .select("id")
            .single()
        : await supabase
            .from("menu_options")
            .insert({
              ...values,
              group_id: group.id
            })
            .select("id")
            .single();

      if (result.error) throw result.error;

      return true;
    });
  }

  async function toggleGroup(group) {
    await execute(async () => {
      const count = group.menu_options
        .filter(o => o.active).length;

      if (
        !group.active &&
        count < Math.max(1, group.min_selections)
      ) {
        throw new Error(
          "Bitte genügend aktive Optionen hinzufügen."
        );
      }

      const { error } = await supabase
        .from("menu_option_groups")
        .update({ active: !group.active })
        .eq("id", group.id)
        .eq("menu_item_id", item.id)
        .select("id")
        .single();

      if (error) throw error;

      return true;
    });
  }

  function checkRemoval(group, option) {
    const remaining = group.menu_options.filter(
      o => o.active && o.id !== option.id
    ).length;

    if (
      group.active &&
      remaining < Math.max(1, group.min_selections)
    ) {
      throw new Error(
        "Bitte zuerst die Gruppe deaktivieren oder weitere Optionen hinzufügen."
      );
    }
  }

  async function toggleOption(group, option) {
    await execute(async () => {
      if (option.active) {
        checkRemoval(group, option);
      }

      const { error } = await supabase
        .from("menu_options")
        .update({ active: !option.active })
        .eq("id", option.id)
        .eq("group_id", group.id)
        .select("id")
        .single();

      if (error) throw error;

      return true;
    });
  }

  async function deleteGroup(group) {
    if (!window.confirm(
      group.name + " und alle Optionen löschen?"
    )) return;

    await execute(async () => {
      const { error } = await supabase
        .from("menu_option_groups")
        .delete()
        .eq("id", group.id)
        .eq("menu_item_id", item.id)
        .select("id")
        .single();

      if (error) throw error;

      return true;
    });
  }

  async function deleteOption(group, option) {
    if (!window.confirm(
      option.name + " wirklich löschen?"
    )) return;

    await execute(async () => {
      checkRemoval(group, option);

      const { error } = await supabase
        .from("menu_options")
        .delete()
        .eq("id", option.id)
        .eq("group_id", group.id)
        .select("id")
        .single();

      if (error) throw error;

      return true;
    });
  }

  const blocked = disabled || busy;

  const buttonStyle = {
    background: "#166534",
    color: "white",
    padding: "9px 12px",
    border: "none",
    borderRadius: 8,
    cursor: "pointer"
  };

  const grayButton = {
    ...buttonStyle,
    background: "#475569"
  };

  const redButton = {
    ...buttonStyle,
    background: "#b91c1c"
  };

  const rowStyle = {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 10
  };

  function actionButton(label, action, style = buttonStyle) {
    return (
      <button
        type="button"
        style={style}
        disabled={blocked}
        onClick={action}
      >
        {label}
      </button>
    );
  }

  return (
    <section style={{
      border: "1px solid #cbd5e1",
      borderRadius: 10,
      padding: 0,
      margin: "0px 0",
      background: "#f8fafc",
      color: "#172033"
    }}>
      {actionButton(
        open
          ? "Produktoptionen schließen"
          : "Produktoptionen verwalten",
        toggleOpen
      )}
{groups.filter(group => group.active).map(group => (
  <span
    key={group.id}
    style={{
      color: "#166534",
      fontWeight: "bold",
      marginLeft: "10px",
      fontSize: "14px"
    }}
  >
    ✓ {group.name} – Aktiv
  </span>
))}
      {open && (
        <div style={{ marginTop: 15 }}>
          <h3>Produktoptionen – {item.name}</h3>

          {busy && <p>Bitte warten...</p>}

          {error && (
            <p role="alert" style={{ color: "#b91c1c" }}>
              {error}
            </p>
          )}

          {success && (
            <p role="status" style={{ color: "#166534" }}>
              {success}
            </p>
          )}

          {!busy && groups.length === 0 && (
            <p>Noch keine Optionsgruppen vorhanden.</p>
          )}

          {groups.map(group => (
            <div key={group.id} style={{
              background: "white",
              border: "1px solid #ddd",
              borderRadius: 10,
              padding: 14,
              marginBottom: 15
            }}>
              <h4>{group.name}</h4>

              <p>
                {group.active ? "Aktiv" : "Inaktiv"}
                {" · Auswahl: "}
                {group.min_selections}
                {" bis "}
                {group.max_selections}
              </p>

              <div style={rowStyle}>
                {actionButton(
                  "Gruppe bearbeiten",
                  () => saveGroup(group),
                  grayButton
                )}

                {actionButton(
                  group.active
                    ? "Deaktivieren"
                    : "Aktivieren",
                  () => toggleGroup(group)
                )}

                {actionButton(
                  "Gruppe löschen",
                  () => deleteGroup(group),
                  redButton
                )}
              </div>

              {group.menu_options.map(option => (
                <div key={option.id} style={{
                  borderTop: "1px solid #ddd",
                  padding: "12px 0"
                }}>
                  <strong>{option.name}</strong>

                  <p>
                    Aufpreis: {
                      Number(option.extra_price)
                        .toLocaleString("de-DE", {
                          style: "currency",
                          currency: "EUR"
                        })
                    }
                    {" · "}
                    {option.active ? "Aktiv" : "Inaktiv"}
                  </p>

                  <div style={rowStyle}>
                    {actionButton(
                      "Bearbeiten",
                      () => saveOption(group, option),
                      grayButton
                    )}

                    {actionButton(
                      option.active
                        ? "Deaktivieren"
                        : "Aktivieren",
                      () => toggleOption(group, option)
                    )}

                    {actionButton(
                      "Löschen",
                      () => deleteOption(group, option),
                      redButton
                    )}
                  </div>
                </div>
              ))}

              {actionButton(
                "+ Option hinzufügen",
                () => saveOption(group)
              )}
            </div>
          ))}

          {actionButton(
            "+ Optionsgruppe hinzufügen",
            () => saveGroup()
          )}
        </div>
      )}
    </section>
  );
}
