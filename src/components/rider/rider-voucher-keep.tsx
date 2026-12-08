"use client";

import { useEffect } from "react";

/**
 * Offene Gutscheine lokal bereithalten: nennt dem Service Worker die Seiten
 * der offenen Gutscheine, der sie im Hintergrund holt und speichert
 * (`RIDER_KEEP` in public/sw.js). So ist der Code an der Kasse auch ohne Netz
 * da, selbst wenn der Gutschein vorher nie geöffnet wurde. Zeigt selbst nichts.
 */
export function RiderVoucherKeep({ urls }: { urls: string[] }) {
  const key = urls.join("\n");
  useEffect(() => {
    if (!key || !("serviceWorker" in navigator) || !navigator.onLine) return;
    const list = key.split("\n");
    let active = true;
    // Erst wenn der Service Worker bereit ist; beim allerersten Besuch dauert das einen Moment.
    void navigator.serviceWorker.ready
      .then((reg) => {
        if (active) reg.active?.postMessage({ type: "RIDER_KEEP", urls: list });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [key]);
  return null;
}
