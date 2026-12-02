/**
 * Lieferdienste, die der Hub an der Aufschrift erkennt (hub/src/delivery-match.ts),
 * und die Auswahl „Tor öffnen für“ je Kamera (Camera.deliveryBrands).
 *
 * Ohne Datenbank-Import: wird auch in Client-Komponenten genutzt.
 */

export const DELIVERY_BRANDS = ["DHL", "UPS", "GLS", "DPD", "HERMES", "AMAZON"] as const;
export type DeliveryBrand = (typeof DELIVERY_BRANDS)[number];

/** Anzeige; DHL steht auch für Deutsche Post (gleiche Erkennung am Hub). */
export const DELIVERY_BRAND_LABELS: Record<DeliveryBrand, string> = {
  DHL: "DHL / Deutsche Post",
  UPS: "UPS",
  GLS: "GLS",
  DPD: "DPD",
  HERMES: "Hermes",
  AMAZON: "Amazon",
};

/** Gespeicherten Wert lesen: null/leer = alle Marken. Unbekannte fallen weg. */
export function parseDeliveryBrands(value: string | null | undefined): DeliveryBrand[] {
  const set = new Set(
    (value ?? "")
      .split(",")
      .map((b) => b.trim().toUpperCase())
      .filter(Boolean)
  );
  const list = DELIVERY_BRANDS.filter((b) => set.has(b));
  return list.length > 0 ? list : [...DELIVERY_BRANDS];
}

/**
 * Auswahl zum Speichern: alle Marken = null (öffnet für jede erkannte Marke),
 * sonst die Liste in fester Reihenfolge. "invalid" bei leerer Auswahl oder
 * unbekannter Marke.
 */
export function serializeDeliveryBrands(value: unknown): string | null | "invalid" {
  if (value === null) return null;
  const raw = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : null;
  if (!raw) return "invalid";
  const picked = new Set<string>();
  for (const b of raw) {
    if (typeof b !== "string") return "invalid";
    const up = b.trim().toUpperCase();
    if (!up) continue;
    if (!(DELIVERY_BRANDS as readonly string[]).includes(up)) return "invalid";
    picked.add(up);
  }
  if (picked.size === 0) return "invalid";
  if (picked.size === DELIVERY_BRANDS.length) return null;
  return DELIVERY_BRANDS.filter((b) => picked.has(b)).join(",");
}

/** Marke anzeigen ("DHL" → „DHL / Deutsche Post“); Unbekanntes bleibt, wie es ist. */
export function deliveryBrandLabel(brand: string): string {
  return (DELIVERY_BRAND_LABELS as Record<string, string>)[brand.toUpperCase()] ?? brand;
}
