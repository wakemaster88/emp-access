/**
 * Texte der Challenge-Karten: Zeit-Marke, Regel und eigener Stand. Ohne
 * Datenbank und ohne React, damit Seiten, die native App (lib/rider-native)
 * und Tests dieselben Sätze verwenden.
 */
import { METRIC_LABEL, metricLabelFor } from "./gamification";
import { daysUntil } from "./rider-format";
import { clockText } from "./rider-announce-rules";
import type { RiderChallenge } from "./rider-challenges";

type TimeFields = Pick<RiderChallenge, "phase" | "startDate" | "endDate" | "endTime">;
type RuleFields = Pick<RiderChallenge, "kind" | "metric" | "condition" | "topCount">;
type StandFields = Pick<RiderChallenge, "kind" | "metric" | "threshold" | "value" | "rank" | "participants"> & {
  voting: { myEntry: unknown; myVoted: boolean } | null;
};
type RankingFields = Pick<RiderChallenge, "metric" | "value" | "rank" | "participants">;
type GapFields = Pick<RiderChallenge, "kind" | "metric" | "phase" | "topCount" | "gap" | "rank" | "participants">;

/** Kurzes Datum für die Marke oben rechts: „6.12.“ */
function shortDay(d: Date): string {
  return d.toLocaleDateString("de-DE", { day: "numeric", month: "numeric", timeZone: "Europe/Berlin" });
}

export function challengeTimeText(c: TimeFields, now: Date = new Date()): string {
  const until = c.endTime ? ` bis ${clockText(c.endTime)}` : "";
  if (c.phase === "upcoming") {
    return c.endTime && c.startDate.getTime() === c.endDate.getTime()
      ? `${shortDay(c.startDate)}${until}`
      : `startet ${shortDay(c.startDate)}`;
  }
  if (c.phase === "ended") return `beendet ${shortDay(c.endDate)}`;
  // Der Endtag zählt mit: bis zum Ende des Tages.
  const days = daysUntil(new Date(c.endDate.getTime() + 86_400_000), now);
  if (days <= 1) return c.endTime ? `heute${until}` : "endet heute";
  return `noch ${days} Tage`;
}

export function challengeRuleText(c: RuleFields): string {
  const metric = METRIC_LABEL[c.metric];
  switch (c.kind) {
    case "TASK":
      return `Aufgabe: ${c.condition}`;
    case "TOP_X":
      return (c.topCount ?? 1) <= 1
        ? `Platz 1 nach ${metric} gewinnt`
        : `Die besten ${c.topCount} nach ${metric} gewinnen`;
    case "PHOTO":
      return (c.topCount ?? 1) === 1
        ? "Foto-Challenge: das Foto mit den meisten Stimmen gewinnt"
        : `Foto-Challenge: die ${c.topCount} Fotos mit den meisten Stimmen gewinnen`;
    case "POLL":
      return "Abstimmung: eine Stimme pro Person";
  }
}

/** Eigener Stand in einer kurzen Zeile, z. B. „Platz 2 von 21 · 22 Starts“. */
export function challengeStandText(c: StandFields): string {
  const metric = METRIC_LABEL[c.metric];
  switch (c.kind) {
    case "TASK": {
      const t = c.threshold ?? 0;
      return `${Math.min(c.value, t)} von ${t} ${metricLabelFor(c.metric, t)}`;
    }
    case "TOP_X":
      return c.rank != null ? `Platz ${c.rank} von ${c.participants} · ${c.value} ${metricLabelFor(c.metric, c.value)}` : `Noch keine ${metric}, fahr mit!`;
    case "PHOTO":
      return c.voting?.myEntry ? "Dein Foto ist dabei" : "Lade dein Foto hoch";
    case "POLL":
      return c.voting?.myVoted ? "Du hast abgestimmt" : "Stimm ab";
  }
}

/**
 * Zeile über der Rangliste: „Du bist auf Platz 9 von 12 · 7 Starts“. In der
 * Familienansicht steht der Name der angezeigten Person statt „Du“.
 */
export function challengeRankingText(c: RankingFields, shownName: string | null = null): string {
  const who = shownName ? `${shownName} ist` : "Du bist";
  if (c.rank == null) return `${who} noch nicht dabei`;
  return `${who} auf Platz ${c.rank} von ${c.participants} · ${c.value} ${metricLabelFor(c.metric, c.value)}`;
}

/**
 * Zweite Zeile zur Rangliste: der Abstand nach vorn, solange die Challenge
 * läuft („Noch 13 Starts bis zum Gewinnplatz“). Ohne Abstand steht dort, wie
 * viele dabei sind, wenn die Person selbst noch nicht in der Liste steht.
 */
export function challengeGapText(c: GapFields, shownName: string | null = null): string | null {
  if (c.kind !== "TOP_X") return null;
  const one = (c.topCount ?? 1) <= 1;
  // „Erster Tag der Saison“ lässt sich nicht als Anzahl sagen.
  if (c.phase === "running" && c.gap != null && c.metric !== "OPENING_DAY") {
    if (c.gap > 0) return `Noch ${c.gap} ${metricLabelFor(c.metric, c.gap)} bis ${one ? "Platz 1" : "zum Gewinnplatz"}`;
    const who = shownName ? `${shownName} liegt` : "Du liegst";
    return one ? `${who} vorn` : `${who} auf einem Gewinnplatz`;
  }
  if (c.rank == null && c.participants > 0) return c.participants === 1 ? "1 Fahrer dabei" : `${c.participants} Fahrer dabei`;
  return null;
}
