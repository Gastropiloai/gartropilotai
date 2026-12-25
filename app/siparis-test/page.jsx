"use client";

import { useState } from "react";

export default function SiparisTest() {
  const [sonuc, setSonuc] = useState(null);
  const [loading, setLoading] = useState(false);

  async function test() {
    setLoading(true);
    setSonuc(null);

    try {
      const response = await fetch("/api/orders/dynamic", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          slug: "doener-point",
          order_type: "Abholung",
          items: [
            {
              id: "0cbb0f38-3430-41ca-aee5-f45c4aa84a63",
              quantity: 2
            }
          ]
        })
      });

      const data = await response.json();
      setSonuc({ status: response.status, ...data });
    } catch {
      setSonuc({ error: "Test fehlgeschlagen" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ padding: 30 }}>
      <h1>GastroPilot AI – Bestelltest</h1>
      <p>2 × Burger XXL – Erwartet: 21,00 €</p>

      <button
        onClick={test}
        disabled={loading}
        style={{
          padding: 15,
          background: "#15803d",
          color: "white",
          border: 0,
          borderRadius: 8
        }}
      >
        {loading ? "Bitte warten..." : "Bestellung testen"}
      </button>

      <pre style={{ whiteSpace: "pre-wrap" }}>
        {sonuc && JSON.stringify(sonuc, null, 2)}
      </pre>
    </main>
  );
}
