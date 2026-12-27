"use client";

import { useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

const DENEME =
  "81b53a90-8608-4913-9548-727fc64c08a5";

const DONER_POINT =
  "70d2cbe6-8c7c-44cb-bb62-93e6048d8e17";

export default function StorageTest() {
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);

  async function checkAccess() {
    setBusy(true);
    setResult("");

    try {
      const { data, error } =
        await supabase.auth.getUser();

      if (error || !data?.user) {
        throw new Error("Bitte anmelden.");
      }

      const { data: memberships, error: membershipError } =
        await supabase
          .from("restaurant_users")
          .select("restaurant_id, role")
          .eq("user_id", data.user.id);

      if (membershipError) throw membershipError;

      const denemeAdmin = memberships.some(
        r => r.restaurant_id === DENEME &&
             r.role === "admin"
      );

      const donerAdmin = memberships.some(
        r => r.restaurant_id === DONER_POINT &&
             r.role === "admin"
      );

      setResult(
        `Deneme Admin: ${denemeAdmin}\n` +
        `Döner Point Admin: ${donerAdmin}\n` +
        `Test: ${denemeAdmin && !donerAdmin
          ? "PASS"
          : "FAIL"}`
      );

    } catch (err) {
      setResult("Fehler: " + err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ padding: 30, fontFamily: "Arial" }}>
      <h1>GastroPilot AI</h1>
      <h2>Storage Sicherheitstest</h2>

      <button
        onClick={checkAccess}
        disabled={busy}
        style={{
          padding: 12,
          background: "#166534",
          color: "white",
          border: 0,
          borderRadius: 8
        }}
      >
        {busy ? "Bitte warten..." : "Berechtigung prüfen"}
      </button>

      <pre>{result}</pre>
    </main>
  );
}
