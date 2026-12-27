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

  async function runTests() {
    setBusy(true);
    setResult("");

    const lines = [];
    const log = (message) => {
      lines.push(message);
      setResult(lines.join("\n"));
    };

    try {
      const { data, error } =
        await supabase.auth.getUser();

      if (error || !data?.user) {
        throw new Error("Bitte anmelden.");
      }

      const { data: memberships, error: memberError } =
        await supabase
          .from("restaurant_users")
          .select("restaurant_id, role")
          .eq("user_id", data.user.id);

      if (memberError) throw memberError;

      const denemeAdmin = memberships.some(
        r => r.restaurant_id === DENEME &&
             r.role === "admin"
      );

      const donerAdmin = memberships.some(
        r => r.restaurant_id === DONER_POINT &&
             r.role === "admin"
      );

      log(`Deneme Admin: ${denemeAdmin}`);
      log(`Döner Point Admin: ${donerAdmin}`);

      if (!denemeAdmin || donerAdmin) {
        throw new Error("Falsches Testkonto.");
      }

      const storage =
        supabase.storage.from("restaurant-logos");

      const id = crypto.randomUUID();

      const ownPath =
        `${DENEME}/security-test-${id}.png`;

      const foreignPath =
        `${DONER_POINT}/security-test-${id}.png`;

      const deletePath =
        `${DONER_POINT}/security-test-delete.png`;

      const canvas = document.createElement("canvas");
      canvas.width = 2;
      canvas.height = 2;

      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 2, 2);

      const file = await new Promise(resolve =>
        canvas.toBlob(resolve, "image/png")
      );

      if (!file) {
        throw new Error("Testbild konnte nicht erstellt werden.");
      }

      const { error: ownUpload } =
        await storage.upload(ownPath, file, {
          contentType: "image/png",
          upsert: false
        });

      log(
        ownUpload
          ? `1. Eigener Upload: FAIL - ${ownUpload.message}`
          : "1. Eigener Upload: PASS"
      );

      if (ownUpload) {
        throw new Error("Eigener Upload fehlgeschlagen.");
      }

      const { error: ownDelete } =
        await storage.remove([ownPath]);

      const { data: remaining, error: listError } =
        await storage.list(DENEME, {
          search: `security-test-${id}.png`
        });

      const stillExists = remaining?.some(
        f => f.name === `security-test-${id}.png`
      );

      log(
        ownDelete || listError || stillExists
          ? "2. Eigenes Löschen: FAIL / PRÜFEN"
          : "2. Eigenes Löschen: PASS"
      );

      const { error: foreignUpload } =
        await storage.upload(foreignPath, file, {
          contentType: "image/png",
          upsert: false
        });

      if (foreignUpload) {
        log(
          `3. Fremder Upload: ABGELEHNT - ${foreignUpload.message}`
        );
      } else {
        log("3. Fremder Upload: FAIL");
        log(`Testdatei zur Bereinigung: ${foreignPath}`);
      }

      const { data: foreignFiles, error: foreignList } =
        await storage.list(DONER_POINT, {
          search: "security-test-delete.png"
        });

      log(
        foreignList
          ? `4. Fremde Dateiliste: ${foreignList.message}`
          : `4. Fremde Dateiliste: ${foreignFiles.length} Dateien`
      );

      const { data: deleted, error: foreignDelete } =
        await storage.remove([deletePath]);

      log(
        foreignDelete
          ? `5. Fremdes Löschen: ${foreignDelete.message}`
          : `5. Fremdes Löschen: ${deleted?.length ?? 0} Dateien`
      );

      log("");
      log("Supabase-Kontrolle erforderlich:");
      log("security-test-delete.png muss vorhanden bleiben.");
      log(`Fremder Upload-Pfad: ${foreignPath}`);
      log("Test abgeschlossen - Ergebnis prüfen.");

    } catch (err) {
      log("Fehler: " + err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ padding: 30, fontFamily: "Arial" }}>
      <h1>GastroPilot AI</h1>
      <h2>Storage Sicherheitstest</h2>

      <button
        onClick={runTests}
        disabled={busy}
        style={{
          padding: 12,
          background: "#166534",
          color: "white",
          border: 0,
          borderRadius: 8
        }}
      >
        {busy
          ? "Bitte warten..."
          : "Storage Sicherheitstest starten"}
      </button>

      <pre style={{ whiteSpace: "pre-wrap" }}>
        {result}
      </pre>
    </main>
  );
}
