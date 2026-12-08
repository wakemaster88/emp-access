/**
 * Stufen und Vorgaben der Auslastung am Lift ohne Datenbank-Zugriff, damit
 * Client-Komponenten (Einstellungskarte) sie laden können, ohne Prisma/pg in
 * den Browser-Bundle zu ziehen (Build brach daran ab, 21.11.2026).
 */
export interface OccupancyThresholds {
  /** Ab so vielen Fahrern „Gut besucht“. */
  mediumFrom: number;
  /** Ab so vielen Fahrern „Viel los“. */
  highFrom: number;
}

export const DEFAULT_OCCUPANCY_THRESHOLDS: OccupancyThresholds = { mediumFrom: 10, highFrom: 25 };

export type OccupancyLevel = "none" | "low" | "medium" | "high";

export const OCCUPANCY_LABEL: Record<OccupancyLevel, string> = {
  none: "Gerade ruhig",
  low: "Freie Bahn",
  medium: "Gut besucht",
  high: "Viel los",
};

/** Was die Karte „Auslastung jetzt“ zeigt. */
export interface OccupancyCardText {
  /** „Freie Bahn“, „Viel los“, „Geschlossen“ oder „Für heute geschlossen“. */
  label: string;
  level: OccupancyLevel | "closed";
  /** Balken 0–100; bei „closed“ ohne Balken. */
  percent: number;
  /** Rechts neben der Stufe: „12 Fahrer“. */
  sideText: string | null;
  note: string | null;
}

/**
 * Texte der Karte „Auslastung jetzt“, für Web und native App gleich.
 *
 * Ist der Lift laut Betriebszeiten zu, steht dort „Geschlossen“ statt einer
 * Stufe, auch wenn in der letzten Stunde noch jemand gefahren ist: „Freie
 * Bahn“ direkt über „Öffnet morgen um 13 Uhr“ widerspricht sich. Die Starts
 * der letzten Stunde stehen dann klein darunter.
 */
export function occupancyCardText(
  occ: { riders: number; starts: number; level: OccupancyLevel; percent: number },
  opening: { open: boolean; opensToday?: boolean } | null,
): OccupancyCardText {
  const startsText = `${occ.starts === 1 ? "1 Start" : `${occ.starts} Starts`} am Lift in der letzten Stunde.`;
  if (opening && !opening.open) {
    if (occ.riders === 0) return { label: "Geschlossen", level: "closed", percent: 0, sideText: null, note: null };
    return {
      label: opening.opensToday ? "Gerade geschlossen" : "Für heute geschlossen",
      level: "closed",
      percent: 0,
      sideText: null,
      note: startsText,
    };
  }
  return {
    label: OCCUPANCY_LABEL[occ.level],
    level: occ.level,
    percent: occ.percent,
    sideText: occ.riders === 1 ? "1 Fahrer" : `${occ.riders} Fahrer`,
    note: occ.riders === 0 ? "In der letzten Stunde ist niemand am Lift gestartet." : startsText,
  };
}
