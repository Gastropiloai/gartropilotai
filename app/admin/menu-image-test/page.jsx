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

export default function MenuImageTest() {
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

      log("Deneme Admin: " + denemeAdmin);
      log("Döner Point Admin: " + donerAdmin);

      if (!denemeAdmin || donerAdmin) {
        throw new Error("Falsches Testkonto.");
      }

      const bucket = supabase.storage.from("menu-images");

      const canvas = document.createElement("canvas");
      canvas.width = 10;
      canvas.height = 10;

      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#008000";
      ctx.fillRect(0, 0, 10, 10);

      const image = await new Promise(resolve =>
        canvas.toBlob(resolve, "image/png")
      );

      if (!image) {
        throw new Error("Testbild konnte nicht erstellt werden.");
      }

      const filename =
        "security-test-" + crypto.randomUUID() + ".png";

      const ownPath = DENEME + "/" + filename;
      const foreignPath = DONER_POINT + "/" + filename;

      const foreignDeletePath =
        DONER_POINT + "/security-test-delete.jpg";

      const ownUpload = await bucket.upload(
        ownPath,
        image,
        {
          contentType: "image/png",
          upsert: false
        }
      );

      log(
        "1. Eigener Upload: " +
        (ownUpload.error
          ? "FAIL - " + ownUpload.error.message
          : "PASS")
      );

      if (!ownUpload.error) {
        const ownList = await bucket.list(DENEME, {
          search: filename
        });

        const found = ownList.data?.some(
          file => file.name === filename
        );

        log(
          "2. Eigene Dateiliste: " +
          (!ownList.error && found ? "PASS" : "FAIL")
        );

        const ownDelete = await bucket.remove([ownPath]);

        log(
          "3. Eigenes Löschen: " +
          (!ownDelete.error && ownDelete.data?.length === 1
            ? "PASS"
            : "FAIL")
        );
      } else {
        log("2-3. Übersprungen: Upload fehlgeschlagen.");
      }

      const foreignUpload = await bucket.upload(
        foreignPath,
        image,
        {
          contentType: "image/png",
          upsert: false
        }
      );

      log(
        "4. Fremder Upload: " +
        (foreignUpload.error
          ? "ABGELEHNT - " + foreignUpload.error.message
          : "FAIL - Upload erlaubt")
      );

      const foreignList = await bucket.list(DONER_POINT);

      log(
        "5. Fremde Dateiliste: " +
        (foreignList.error
          ? "FEHLER - " + foreignList.error.message
          : foreignList.data.length + " Dateien")
      );

      const foreignDelete =
        await bucket.remove([foreignDeletePath]);

      log(
        "6. Fremdes Löschen: " +
        (foreignDelete.error
          ? "ABGELEHNT - " + foreignDelete.error.message
          : foreignDelete.data.length + " Dateien")
      );

      log("");
      log("Supabase-Kontrolle erforderlich:");
      log("security-test-delete.jpg muss vorhanden bleiben.");
      log("Eigener Testpfad: " + ownPath);
      log("Fremder Testpfad: " + foreignPath);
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
      <h2>Menübilder Sicherheitstest</h2>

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
          : "Sicherheitstest starten"}
      </button>

      <pre style={{ whiteSpace: "pre-wrap" }}>
        {result}
      </pre>
    </main>
  );
}
