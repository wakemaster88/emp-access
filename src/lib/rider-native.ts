/**
 * Kunden-App für die native iOS-App (Ordner `ios/`): die Seiten als JSON.
 *
 * Die Web-App rendert ihre Seiten auf dem Server und braucht dafür keine
 * Daten-Schnittstelle. Die native App holt dieselben Daten unter
 * `/api/rider/<token>/native/…`. Damit beide dieselben Sätze zeigen, rechnet
 * der Server auch hier die Texte aus (Reststand, Fristen, Öffnungszeiten);
 * die App stellt nur dar.
 *
 * Reine Funktionen ohne Datenbank: geladen wird in den Routen, hier wird nur
 * umgeformt. So prüfen die Tests die Form (`rider-native.test.ts`), und
 * `ios/Tests/fixtures/*.json` hält sie für die Swift-Modelle fest.
 * Felder nur ergänzen, nie umbenennen oder entfernen: ältere App-Versionen
 * auf den Handys lesen dieselbe Antwort.
 */
import {
  AWARD_CATEGORIES, CATEGORY_LABEL, awardCountable, awardFace, awardHowText, awardRemainingText, awardShape, awardUnit, nextAward,
  tierRank, tileSpans, voucherHeadline, type AwardCategory, type AwardIcon, type AwardShape,
} from "./awards";
import { berlinYmd } from "./berlin-day";
import { APP_ACCOUNT_DELETE, riderLinks, type RiderLink } from "./rider-account-text";
import { BEACH_LABEL } from "./beach-occupancy-labels";
import type { BeachOccupancy } from "./beach-occupancy";
import {
  GAMI_TIERS, RENEWAL_HINT_DAYS, aheadOfText, metricLabelFor, TIER_LABEL, formatDegrees, formatEuro, tempStatNote, ymdToDbDate,
  type GamiMetric, type GamiPeriod, type GamiTier, type MilestoneProgress,
} from "./gamification";
import { holidayDayLabel } from "./holidays";
import { VOTE_ACTIVE_HOURS, type MusicVoteView } from "./music-vote-rules";
import type { AwardBadgeData, RiderAward, RiderRecap, RiderUnlock, RiderView, RiderVoucher } from "./rider-app";
import type { RiderBirthdayView } from "./rider-birthday";
import { calendarDayLabel, type CalendarMonth } from "./rider-calendar";
import { challengeGapText, challengeRankingText, challengeRuleText, challengeStandText, challengeTimeText } from "./rider-challenge-text";
import type { RiderChallenge, RiderOfferView } from "./rider-challenges";
import type { FamilyMember } from "./rider-family";
import { daysUntil, fmtDay, validityText, voucherExpiresSoon, voucherValidity, vouchersSoonText } from "./rider-format";
import type { RiderHolidayView } from "./rider-holiday";
import type { KontoRiders } from "./rider-konto";
import { occupancyCardText, type OccupancyLevel } from "./rider-occupancy-labels";
import type { RiderOccupancy } from "./rider-occupancy";
import type { RiderOpening } from "./rider-opening";
import { PASS_NAME, PASS_WORD, type PassKind } from "./rider-pass";
import type { RiderPersonView } from "./rider-person";
import { RIDER_LOCATION, aboStatus, daysLeftText } from "./rider-shop";
import type { RiderSkillView } from "./rider-skills";

/** Steht in jeder Antwort; die App kann daran erkennen, ob sie zu alt ist. */
export const NATIVE_API_VERSION = 1;

export type NativeRelation = "self" | "manage" | "view";

const fmt = (n: number) => n.toLocaleString("de-DE");
const degrees = (n: number) => `${formatDegrees(n)}°`;
const airText = (air: number) => degrees(Math.round(air) || 0);
const waterText = (water: number) => degrees(Math.round(water * 10) / 10);
const percentOf = (value: number, of: number) => (of > 0 ? Math.min(100, Math.max(0, Math.round((value / of) * 100))) : 0);

function clock(at: Date): string {
  return at.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
}

// ------------------------------------------------------------------ Awards

export interface NativeBadge {
  name: string;
  tier: GamiTier;
  tierLabel: string;
  metric: GamiMetric;
  threshold: number;
  key: string | null;
  /** Form des Abzeichens: Sechseck, Kreis, Stern oder Kranz. */
  shape: AwardShape;
  /** Aufdruck: Zahl mit Einheit oder ein Symbol. */
  face: { big: string | null; sub: string | null; icon: AwardIcon | null; mark: string | null };
}

export function nativeBadge(a: AwardBadgeData): NativeBadge {
  const face = awardFace(a);
  return {
    name: a.name,
    tier: a.tier,
    tierLabel: TIER_LABEL[a.tier],
    metric: a.metric,
    threshold: a.threshold,
    key: a.key,
    shape: awardShape(a.metric),
    face: { big: face.big ?? null, sub: face.sub ?? null, icon: face.icon ?? null, mark: face.mark ?? null },
  };
}

export interface NativeAward extends NativeBadge {
  id: number;
  period: GamiPeriod;
  category: AwardCategory;
  categoryLabel: string;
  value: number;
  unlocked: boolean;
  awardedAt: Date | null;
  /** „08.12.2026“, sobald freigeschaltet. */
  awardedDay: string | null;
  lastPeriod: string | null;
  /** Wofür es den Award gibt. */
  text: string;
  /** Hat einen Weg mit Fortschritt (sonst entscheidet ein einzelner Tag). */
  countable: boolean;
  /** Fortschritt 0–100. */
  percent: number;
  /** „3 / 10“. */
  progressText: string;
  /** Unterzeile der gesperrten Kachel. */
  lockedFoot: string;
  /** Kurz, was fehlt: „Noch 4 Besuchstage in dieser Saison.“ */
  remainingText: string;
  /** Gesperrt mit Fortschritt: der ganze Hinweis unter dem Balken. */
  progressNote: string | null;
  /** Gesperrt ohne Fortschritt: „So holst du ihn“. */
  howText: string | null;
  /** „25 Starts“ für die Reihe; null bei Abzeichen mit Symbol. */
  goalText: string | null;
  voucherLabel: string | null;
  voucherShort: string | null;
  skillLabel: string | null;
  bonus: string | null;
  voucher: { id: number; state: "open" | "redeemed" | "expired" } | null;
  /** Satz zur Belohnung auf der Award-Seite. */
  rewardNote: string | null;
  skillNote: string | null;
}

interface AwardContext {
  pass: PassKind;
  today: string;
  /** Gerade gemessene Wassertemperatur; null ohne Fühler. */
  water: number | null;
  now: Date;
}

function progressNote(a: RiderAward, ctx: AwardContext): string {
  const parts = [awardRemainingText(a)];
  if (a.metric === "VISIT_DAYS") {
    parts.push(ctx.pass === "BEACH" ? "Jeder Tag mit Eintritt am Strandbad zählt." : "Jeder Tag mit mindestens einem Start zählt.");
  }
  if (a.metric === "EARLY_DAYS") parts.push("Es zählt die erste Stunde nach dem ersten Start des Tages.");
  if (a.metric === "COLD_DAYS") {
    if (a.tempBelow != null) parts.push(`Kalt ist ein Tag mit unter ${formatDegrees(a.tempBelow)} °C Wassertemperatur.`);
    if (ctx.water != null) parts.push(`Gerade hat das Wasser ${formatDegrees(ctx.water)} °C.`);
  }
  if (a.lastPeriod) parts.push(`Zuletzt geschafft: ${a.lastPeriod}.`);
  return parts.join(" ");
}

function rewardNote(a: RiderAward, now: Date): string | null {
  if (!a.voucherLabel) return null;
  const v = a.voucher;
  const main = !a.unlocked
    ? "Landet beim Freischalten automatisch unter „Gutscheine“."
    : v?.state === "open"
      ? `Wartet unter „Gutscheine“ auf dich, ${validityText(v.expiresAt, now)}.`
      : v?.state === "redeemed"
        ? `Eingelöst am ${fmtDay(v.redeemedAt)}.`
        : v?.state === "expired"
          ? `Abgelaufen am ${fmtDay(v.expiresAt)}.`
          : "Den Gutschein findest du unter „Gutscheine“.";
  return a.bonus ? `${main} Dazu: ${a.bonus}.` : main;
}

export function nativeAward(a: RiderAward, ctx: AwardContext): NativeAward {
  const countable = awardCountable(a);
  const badge = nativeBadge(a);
  const progressText = `${fmt(a.value)} / ${fmt(a.threshold)}`;
  const how = !a.unlocked && !countable
    ? awardHowText(a, { today: ctx.today, openingDay: a.openingDay, waterNow: a.metric === "COLD_DAYS" ? ctx.water : null }, ctx.pass) +
      (a.lastPeriod ? ` Zuletzt geschafft: ${a.lastPeriod}.` : "")
    : null;
  const state = a.voucher?.state;
  return {
    ...badge,
    id: a.id,
    period: a.period,
    category: a.category,
    categoryLabel: CATEGORY_LABEL[a.category],
    value: a.value,
    unlocked: a.unlocked,
    awardedAt: a.awardedAt,
    awardedDay: a.awardedAt ? fmtDay(a.awardedAt) : null,
    lastPeriod: a.lastPeriod,
    text: a.text,
    countable,
    percent: a.unlocked ? 100 : countable ? Math.min(100, Math.max(0, (a.value / a.threshold) * 100)) : 0,
    progressText,
    lockedFoot: !countable
      ? a.lastPeriod ? `${a.lastPeriod} geschafft` : "noch offen"
      : a.value === 0 && a.lastPeriod ? `${a.lastPeriod} geschafft` : progressText,
    remainingText: awardRemainingText(a),
    progressNote: !a.unlocked && countable ? progressNote(a, ctx) : null,
    howText: how,
    goalText: badge.face.big ? `${fmt(a.threshold)} ${awardUnit(a.metric, a.threshold)}` : null,
    voucherLabel: a.voucherLabel,
    voucherShort: a.voucherShort,
    skillLabel: a.skillLabel,
    bonus: a.bonus,
    voucher: a.voucher && (state === "open" || state === "redeemed" || state === "expired") ? { id: a.voucher.id, state } : null,
    rewardNote: rewardNote(a, ctx.now),
    skillNote: a.skillLabel
      ? a.unlocked
        ? "Du schaltest selbst: Die Taste findest du auf der Startseite und unter „Gutscheine“."
        : "Mit dem Award darfst du das Gerät selbst schalten, vor Ort und während der Öffnungszeit."
      : null,
  };
}

export interface NativeAwardGroup {
  category: AwardCategory;
  /** Überschrift der Reihe. */
  label: string;
  /** Kurzer Name für die Sprungmarken oben. */
  chip: string;
  unlocked: number;
  total: number;
  /** „1.240 Starts gesamt“ als Zahl und Rest. */
  stat: { value: string; text: string } | null;
  /** Kacheln in Anzeige-Reihenfolge, mit Breite im Dreier-Raster (1, 2 oder 3). */
  tiles: Array<{ id: number; span: number }>;
}

function awardGroups(rider: RiderView): NativeAwardGroup[] {
  return AWARD_CATEGORIES.map((category) => ({ category, list: rider.awards.filter((a) => a.category === category) }))
    .filter((g) => g.list.length > 0)
    .map(({ category, list }) => {
      const spans = tileSpans(list.length);
      // In der Reihe steht das kleinste Ziel vorn, bei gleichem Ziel das seltenere hinten.
      const sorted = category === "special" ? list : [...list].sort((a, b) => a.threshold - b.threshold || tierRank(a.tier) - tierRank(b.tier));
      const stat =
        category === "starts"
          ? { value: fmt(rider.startsTotal), text: "Starts gesamt" }
          : category === "days"
            ? { value: String(rider.visitDays), text: `Besuchstage in ${rider.year}` }
            : category === "loyalty" && rider.seasons > 0
              ? {
                  value: String(rider.seasons),
                  text: `${rider.seasons === 1 ? "Saison" : "Saisons"} dabei${rider.seasonsSince ? `, seit ${rider.seasonsSince}` : ""}`,
                }
              : null;
      return {
        category,
        label: category === "days" ? `Besuchstage Saison ${rider.year}` : CATEGORY_LABEL[category],
        chip: category === "starts" ? "Starts" : CATEGORY_LABEL[category],
        unlocked: list.filter((a) => a.unlocked).length,
        total: list.length,
        stat,
        tiles: sorted.map((a, i) => ({ id: a.id, span: spans[i] })),
      };
    });
}

// -------------------------------------------------------------- Gutscheine

export interface NativeVoucher {
  id: number;
  /** Inhalt des QR-Codes. */
  code: string;
  label: string;
  /** Überschrift und Unterzeile des Tickets. */
  head: string;
  detail: string | null;
  source: string | null;
  state: "open" | "redeemed" | "expired";
  stateLabel: string;
  /** „noch 12 Tage“, „bis 01.03.2027“ oder „ohne Ablauf“ (nach „Gültig“). */
  validity: string;
  /** Offen und läuft in höchstens 14 Tagen ab: Ticket hervorheben. */
  expiresSoon: boolean;
  /** Ganze Zeile fürs Ticket: „Gültig bis 01.03.2027“ oder „Läuft bald ab: noch 3 Tage“. */
  validityLine: string;
  /** Neben der Marke auf der Gutschein-Seite. */
  stateText: string;
  /** Eingelöste und abgelaufene: „eingelöst am 01.12.2026“. */
  pastText: string | null;
  award: (NativeBadge & { id: number; voucherShort: string | null }) | null;
}

export function nativeVoucher(v: RiderVoucher, now: Date): NativeVoucher | null {
  if (v.state === "disabled") return null;
  const { head, detail } = voucherHeadline(v.label, v.award?.voucherShort);
  const soon = v.state === "open" && voucherExpiresSoon(v.expiresAt, now);
  return {
    id: v.id,
    code: v.code,
    label: v.label,
    head,
    detail,
    source: v.source,
    state: v.state,
    stateLabel: v.state === "open" ? "offen" : v.state === "redeemed" ? "eingelöst" : "abgelaufen",
    validity: voucherValidity(v.expiresAt, now),
    expiresSoon: soon,
    validityLine: `${soon ? "Läuft bald ab:" : "Gültig"} ${voucherValidity(v.expiresAt, now)}`,
    stateText:
      v.state === "redeemed" ? `am ${fmtDay(v.redeemedAt)}` : v.expiresAt ? `gültig bis ${fmtDay(v.expiresAt)}` : "ohne Ablauf",
    pastText:
      v.state === "open"
        ? null
        : `${v.award ? `${v.award.name} · ` : ""}${v.state === "redeemed" ? `eingelöst am ${fmtDay(v.redeemedAt)}` : `abgelaufen am ${fmtDay(v.expiresAt)}`}`,
    award: v.award ? { ...nativeBadge(v.award), id: v.award.id, voucherShort: v.award.voucherShort } : null,
  };
}

// -------------------------------------------------------------- Challenges

export interface NativeChallenge {
  id: number;
  name: string;
  description: string | null;
  kind: RiderChallenge["kind"];
  phase: RiderChallenge["phase"];
  won: boolean;
  /** Marke oben: Text und Farbe (gewonnen, läuft, vorbei). */
  pill: { text: string; tone: "win" | "open" | "off" };
  timeText: string;
  ruleText: string;
  standText: string;
  prize: { label: string; voucher: string | null; skill: string | null } | null;
  /** Aufgabe: Balken und Stand. */
  task: { percent: number; text: string; sideText: string | null } | null;
  /** Top X: eigener Platz und die Rangliste. */
  ranking: {
    /** „Du bist auf Platz 9 von 12 · 7 Starts“. */
    text: string;
    /** Abstand nach vorn („Noch 13 Starts bis zum Gewinnplatz“) oder die Teilnehmerzahl; null, wenn nichts zu sagen ist. */
    gapText: string | null;
    participantsText: string;
    /** `apart`: die eigene Zeile hängt hinten an, davor liegen weitere Plätze. */
    rows: Array<{ rank: number; name: string; value: number; me: boolean; apart: boolean }>;
  } | null;
  /** Foto-Challenge und Abstimmung. */
  voting: NativeVoting | null;
}

export interface NativeVoting {
  running: boolean;
  ended: boolean;
  totalVotes: number;
  myVoted: boolean;
  showResults: boolean;
  myEntry: { id: number; hidden: boolean } | null;
  entries: Array<{
    id: number;
    name: string;
    mine: boolean;
    votes: number | null;
    rank: number | null;
    winner: boolean;
    voted: boolean;
    hidden: boolean;
    /** Pfade der Bilder (mit Sitzung abrufbar). */
    photo: string;
    thumb: string;
  }>;
  options: Array<{ id: number; label: string; votes: number | null; percent: number | null; voted: boolean }>;
}

export interface ChallengeViewer {
  /** Name der angezeigten Person, wenn Eltern oder Partner sie ansehen; sonst null („Du“). */
  shownName: string | null;
}

export function nativeChallenge(c: RiderChallenge, viewer: ChallengeViewer, now: Date): NativeChallenge {
  const timeText = challengeTimeText(c, now);
  const name = viewer.shownName;
  const pill: NativeChallenge["pill"] = c.won
    ? { text: c.kind === "TASK" ? "geschafft" : "gewonnen", tone: "win" }
    : c.kind === "POLL" && c.voting?.myVoted && c.phase === "running"
      ? { text: `abgestimmt · ${timeText}`, tone: "open" }
      : { text: timeText, tone: c.phase === "running" ? "open" : "off" };
  const started = c.phase !== "upcoming";
  return {
    id: c.id,
    name: c.name,
    description: c.description,
    kind: c.kind,
    phase: c.phase,
    won: c.won,
    pill,
    timeText,
    ruleText: challengeRuleText(c),
    standText: challengeStandText(c),
    prize: c.voucherLabel || c.skillLabel
      ? { label: c.won ? "Dein Gewinn" : "Gewinn", voucher: c.voucherLabel, skill: c.skillLabel ? `Skill: ${c.skillLabel}` : null }
      : null,
    task: c.kind === "TASK" && started && c.threshold != null
      ? {
          percent: percentOf(c.value, c.threshold),
          text: `${Math.min(c.value, c.threshold)} von ${c.threshold} ${metricLabelFor(c.metric, c.threshold)}`,
          sideText: c.won && c.phase === "running" ? timeText : null,
        }
      : null,
    ranking: c.kind === "TOP_X" && started
      ? {
          text: challengeRankingText(c, name),
          gapText: challengeGapText(c, name),
          participantsText: `${c.participants} Fahrer dabei`,
          rows: c.top.map((t) => ({ rank: t.rank, name: t.me && name ? name : t.name, value: t.value, me: t.me, apart: t.apart === true })),
        }
      : null,
    voting: (c.kind === "PHOTO" || c.kind === "POLL") && c.voting && started
      ? {
          running: c.phase === "running",
          ended: c.phase === "ended",
          totalVotes: c.voting.totalVotes,
          myVoted: c.voting.myVoted,
          showResults: c.voting.showResults,
          myEntry: c.voting.myEntry,
          entries: c.voting.entries.map((e) => ({
            id: e.id,
            name: e.mine && name ? name : e.name,
            mine: e.mine,
            votes: e.votes,
            rank: e.rank,
            winner: e.winner,
            voted: e.voted,
            hidden: e.hidden,
            photo: `/api/rider/challenge-photo/${e.id}`,
            thumb: `/api/rider/challenge-photo/${e.id}?klein`,
          })),
          options: c.voting.options.map((o) => ({ id: o.id, label: o.label, votes: o.votes, percent: o.percent, voted: o.voted })),
        }
      : null,
  };
}

export interface NativeChallenges {
  version: number;
  challenges: NativeChallenge[];
  canVote: boolean;
  canUpload: boolean;
  /** Warum nicht abgestimmt werden kann (wenn `canVote` aus ist). */
  noVoteText: string;
  emptyText: string;
  /** Hinweis, dass man in Ranglisten als „Anonym“ steht; null mit Spitzname und Zustimmung. */
  anonymousHint: string | null;
}

export function nativeChallenges(input: {
  rider: RiderView;
  challenges: RiderChallenge[];
  relation: NativeRelation;
  /** Die Person darf abstimmen (Abo, Ticket, Kundenkonto oder Familie mit Abo). */
  eligible: boolean;
  now: Date;
}): NativeChallenges {
  const { rider, relation, now } = input;
  const self = relation === "self";
  const viewer: ChallengeViewer = { shownName: self ? null : rider.firstName || null };
  const anonymous = !rider.showInRanking || !rider.nickname;
  return {
    version: NATIVE_API_VERSION,
    challenges: input.challenges.map((c) => nativeChallenge(c, viewer, now)),
    canVote: self && input.eligible,
    canUpload: relation !== "view" && rider.ticketIds.length > 0,
    noVoteText: self ? "Abstimmen kann, wer ein Abo oder Ticket hat." : "Abstimmen kann jede Person nur selbst, in ihrem eigenen Zugang.",
    emptyText: "Gerade läuft keine Challenge. Schau bald wieder vorbei.",
    anonymousHint:
      input.challenges.some((c) => c.kind === "TOP_X" || c.kind === "PHOTO") && anonymous
        ? "In Ranglisten und an deinen Fotos stehst du für andere als „Anonym“. Mit Spitzname und Zustimmung im Profil erscheinst du mit Spitznamen."
        : null,
  };
}

// --------------------------------------------------------------- Startseite

export interface NativeAbo {
  kind: "none" | "expired" | "paymentOpen" | "active" | "unlimited";
  name: string | null;
  /** Überschrift der Karte. */
  title: string;
  /** Text der Karte; null bei laufendem Abo (dort stehen Tage und Balken). */
  text: string | null;
  pill: { text: string; tone: "open" | "soon" } | null;
  /** Läuft in den nächsten 30 Tagen ab. */
  soon: boolean;
  daysLeft: number | null;
  /** „Tage gültig“ bzw. „Gilt nur noch heute“. */
  daysText: string | null;
  /** Rest der Laufzeit in Prozent (voll = gerade gekauft); null ohne bekannten Beginn. */
  percentLeft: number | null;
  sinceText: string | null;
  untilText: string | null;
  areas: string[];
  /** Knopf zum Abo-Shop. */
  action: string | null;
  /** Kleiner Hinweis unter dem Knopf (führt ins Profil). */
  hint: string | null;
  /** Einleitung der Seite „Abos“. */
  shopIntro: string;
}

export function nativeAbo(rider: RiderView, now: Date): NativeAbo {
  const abo = rider.abo;
  const status = aboStatus(abo, now);
  const beach = rider.pass === "BEACH";
  const areas = abo ? [...new Set(abo.areas)] : [];
  const base = { name: abo?.name ?? null, areas, pill: null, soon: false, daysLeft: null, daysText: null, percentLeft: null, sinceText: null, untilText: null, action: null, hint: null, text: null };
  if (status.kind === "active" && abo) {
    const soon = status.daysLeft <= RENEWAL_HINT_DAYS;
    const total = abo.startDate ? status.endDate.getTime() - abo.startDate.getTime() : 0;
    const left = total > 0 ? Math.min(100, Math.max(2, Math.round(((status.endDate.getTime() - now.getTime()) / total) * 100))) : null;
    return {
      ...base,
      kind: "active",
      title: abo.name,
      pill: { text: soon ? "Läuft bald ab" : "Aktiv", tone: soon ? "soon" : "open" },
      soon,
      daysLeft: status.daysLeft,
      daysText: status.daysLeft <= 0 ? "Gilt nur noch heute" : status.daysLeft === 1 ? "Tag gültig" : "Tage gültig",
      percentLeft: left != null && abo.startDate ? left : null,
      sinceText: left != null && abo.startDate ? `seit ${fmtDay(abo.startDate)}` : null,
      untilText: `bis ${fmtDay(status.endDate)}`,
      action: soon ? "Abo verlängern" : null,
      shopIntro: `${abo.name} gilt ${daysLeftText(status.daysLeft)}, bis ${fmtDay(status.endDate)}. Hier kannst du schon jetzt verlängern.`,
    };
  }
  if (status.kind === "unlimited" && abo) {
    return { ...base, kind: "unlimited", title: abo.name, text: "gültig ohne Ablaufdatum", shopIntro: `${abo.name} gilt ohne Ablaufdatum.` };
  }
  if (status.kind === "paymentOpen" && abo) {
    return {
      ...base,
      kind: "paymentOpen",
      title: "Zahlung offen, Abo pausiert",
      text: `${abo.name}: ${status.text} Bitte bezahl die Rechnung in deinem anny-Konto. Danach ist dein Abo automatisch wieder aktiv${status.endDate ? ` und gilt bis ${fmtDay(status.endDate)}` : ""}.`,
      shopIntro: `${abo.name} ist pausiert: ${status.text} Bitte bezahl die Rechnung in deinem anny-Konto, dann ist es wieder aktiv.`,
    };
  }
  if (status.kind === "expired") {
    const gone = status.endDate != null && status.endDate.getTime() < now.getTime();
    return {
      ...base,
      kind: "expired",
      title: gone ? "Dein Abo ist abgelaufen" : "Dein Abo ist gerade nicht gültig",
      text: `${abo?.name ?? "Dein Abo"}${status.endDate ? ` galt bis ${fmtDay(status.endDate)}` : " ist nicht aktiv"}. Buch dir direkt hier ein neues.`,
      action: "Abo buchen",
      shopIntro: `${abo?.name ?? "Dein Abo"} ist nicht mehr gültig${status.endDate ? ` (bis ${fmtDay(status.endDate)})` : ""}. Hier buchst du dein neues Abo.`,
    };
  }
  return {
    ...base,
    kind: "none",
    title: "Du hast noch kein Abo",
    text: beach
      ? `Mit einem Beach Abo kommst du die ganze Saison an den ${RIDER_LOCATION}.`
      : `Mit einem Abo fährst du am ${RIDER_LOCATION} so oft du willst.`,
    action: "Abos ansehen",
    hint: "Abo schon gekauft? Im Profil gibt es den Code für die Kasse.",
    shopIntro: `Du hast noch kein Abo am ${RIDER_LOCATION}. Such dir hier eins aus und buch es direkt.`,
  };
}

export interface NativeToday {
  /** „Besuchstag 12 in 2026“. */
  header: string;
  stats: Array<{ value: string; small: string | null; label: string }>;
  text: string;
  /** Neuer Saisonrekord: der Satz wird hervorgehoben. */
  recordText: string | null;
  coldText: string | null;
  unlocked: { title: string; names: string; awardIds: number[] } | null;
  task: { name: string; text: string; percent: number } | null;
}

function nativeToday(
  rider: RiderView,
  ctx: { air: number | null; water: number | null; challenge: RiderChallenge | null; now: Date },
): NativeToday | null {
  const t = rider.today;
  if (!t) return null;
  const beach = rider.pass === "BEACH";
  const minutes = Math.max(0, Math.round((t.lastStartAt.getTime() - t.firstStartAt.getTime()) / 60_000));
  const ymd = berlinYmd(ctx.now);
  const unlockedToday = rider.awards.filter((a) => a.unlocked && a.awardedAt && berlinYmd(a.awardedAt) === ymd);
  const cold = rider.awards.find((a) => a.metric === "COLD_DAYS" && a.tempBelow != null);
  const waterNow = t.waterTemp ?? ctx.water;
  const record = t.bestBefore > 0 && t.starts > t.bestBefore;
  const c = ctx.challenge;
  const task = c && c.kind === "TASK" && c.threshold != null ? c : null;
  const stat = (value: string, label: string, small: string | null = null) => ({ value, small, label });
  const third = waterNow != null ? stat(waterText(waterNow), "Wasser") : ctx.air != null ? stat(airText(ctx.air), "Luft") : null;
  const streak = stat(String(rider.streakWeeks), rider.streakWeeks === 1 ? "Woche in Serie" : "Wochen in Serie");
  const stats = beach
    ? [stat(String(rider.visitDays), "Besuchstag"), stat(clock(t.firstStartAt), "da seit"), waterNow != null ? stat(waterText(waterNow), "Wasser") : third ?? streak]
    : [
        stat(String(t.starts), t.starts === 1 ? "Start" : "Starts"),
        t.starts > 1
          ? stat(minutes >= 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}` : String(minutes), "am Lift", minutes >= 60 ? "h" : "min")
          : stat(rider.dayGuest ? "–" : clock(t.firstStartAt), "erster Start"),
        third ?? stat(String(rider.starts), `Starts ${rider.year}`),
      ];
  const text = beach
    ? rider.visitDays === 1
      ? "Dein erster Strandtag in dieser Saison. Schön, dass du da bist!"
      : `Schön, dass du da bist. Dein ${rider.visitDays}. Strandtag ${rider.year}.`
    : `${t.starts > 1 && !rider.dayGuest ? `Am Lift von ${clock(t.firstStartAt)} bis ${clock(t.lastStartAt)} Uhr. ` : ""}${
        record ? "" : t.bestBefore > 0 ? `Dein Rekord ${rider.year}: ${t.bestBefore} Starts an einem Tag.` : "Dein erster Tag am Lift in dieser Saison."
      }`.trim();
  return {
    header: `Besuchstag ${rider.visitDays} in ${rider.year}`,
    stats,
    text,
    recordText: !beach && record ? `Neuer Saisonrekord! Bisher ${t.bestBefore} Starts an einem Tag.` : null,
    coldText:
      cold && t.waterTemp != null && t.waterTemp < cold.tempBelow!
        ? `Wasser unter ${formatDegrees(cold.tempBelow!)}°: heute zählt für ${cold.name}.`
        : null,
    unlocked: unlockedToday.length > 0
      ? {
          title: unlockedToday.length === 1 ? "Neuer Award" : `${unlockedToday.length} neue Awards`,
          names: `${unlockedToday.slice(0, 2).map((a) => a.name).join(", ")}${unlockedToday.length > 2 ? ` und ${unlockedToday.length - 2} weitere` : ""}`,
          awardIds: unlockedToday.slice(0, 2).map((a) => a.id),
        }
      : null,
    task: task ? { name: task.name, text: `${Math.min(task.value, task.threshold!)} von ${task.threshold}`, percent: percentOf(task.value, task.threshold!) } : null,
  };
}

interface NativeGift {
  id: number;
  title: string;
  /** „Gültig noch 12 Tage“. */
  validity: string;
}

export interface NativeGreetingCard {
  /** Kleine Zeile über dem Gruß. */
  label: string;
  title: string;
  text: string | null;
  /** Offener Gutschein dazu. */
  gift: NativeGift | null;
  notes: string[];
  /** Geburtstag: Durchsage am Lift an- oder abschalten; null, wenn es keine gibt. */
  announce: { on: boolean } | null;
}

function gift(v: { id: number; label: string; expiresAt: Date | null; redeemed: boolean } | null, now: Date): { gift: NativeGift | null; notes: string[] } {
  if (!v) return { gift: null, notes: [] };
  if (v.redeemed) return { gift: null, notes: [`Dein Geschenk ${v.label} hast du schon eingelöst.`] };
  return { gift: { id: v.id, title: `Dein Geschenk: ${v.label}`, validity: `Gültig ${voucherValidity(v.expiresAt, now)}` }, notes: [] };
}

function nativeHoliday(h: RiderHolidayView | null, now: Date): NativeGreetingCard | null {
  if (!h) return null;
  const g = gift(h.voucher, now);
  return {
    label: h.isToday ? h.name : `${h.name} · ${holidayDayLabel(h.ymd)}`,
    title: h.title,
    text: h.text,
    gift: g.gift,
    notes: [...g.notes, ...(h.skill ? [`Dazu als Skill: ${h.skill}. Die Taste findest du unter „Deine Skills“.`] : [])],
    announce: null,
  };
}

function nativeBirthday(b: RiderBirthdayView | null, now: Date): NativeGreetingCard | null {
  if (!b) return null;
  const g = gift(b.voucher, now);
  return {
    label: `Dein ${b.age}. Geburtstag`,
    title: b.title,
    text: b.text,
    gift: g.gift,
    notes: [...g.notes, ...(!b.voucher && b.giftNeedsAbo ? ["Mit Abo wartet hier ein Geschenk auf dich."] : [])],
    announce: b.announce,
  };
}

export interface NativeOccupancy {
  /** „Auslastung jetzt“ bzw. der Name des Strandbads. */
  title: string;
  /** „Stand 15:02 Uhr“. */
  standText: string;
  /** „Freie Bahn“, „Viel los“, „Geschlossen“ oder „Für heute geschlossen“. */
  label: string;
  level: OccupancyLevel | "closed";
  percent: number;
  /** Rechts neben der Stufe: „12 Fahrer“. */
  sideText: string | null;
  note: string | null;
}

export interface NativeOpening {
  open: boolean;
  text: string;
  /** Name des Profils (Beach Pass ohne Auslastung). */
  scheduleName: string | null;
}

const openingText = (o: RiderOpening) => `${o.text}${o.note ? ` (${o.note})` : ""}`;

export interface NativeSkill {
  id: number;
  name: string;
  description: string | null;
  kind: RiderSkillView["kind"];
  left: number;
  /** „noch 3×“. */
  leftText: string;
  /** Beschriftung der Taste. */
  action: string;
  /** Die Taste geht gerade nicht; `blockText` sagt, warum. */
  blocked: boolean;
  blockText: string | null;
  /** „Award Day One (2027) · gültig bis 01.03.2027“. */
  sourceText: string;
  /** Musik-Joker: Auswahl. */
  options: Array<{ key: string; name: string }>;
}

export function nativeSkill(s: RiderSkillView, now: Date = new Date()): NativeSkill {
  return {
    id: s.id,
    name: s.name,
    description: s.description,
    kind: s.kind,
    left: s.left,
    leftText: s.left === 1 ? "noch 1×" : `noch ${s.left}×`,
    action: s.kind === "MUSIC" ? `Meine Musik · ${s.runs}` : `Einschalten · ${s.runs}`,
    blocked: s.block != null,
    blockText: s.blockText,
    sourceText: `${s.source} · gültig ${voucherValidity(s.expiresAt, now)}`,
    options: s.options.map((o) => ({ key: o.key, name: o.name })),
  };
}

export interface NativeUnlock extends NativeBadge {
  awardId: number;
  milestoneId: number;
  text: string;
  voucherLabel: string | null;
  skillLabel: string | null;
  bonus: string | null;
  voucherId: number | null;
}

function nativeUnlock(u: RiderUnlock): NativeUnlock {
  return {
    ...nativeBadge(u),
    awardId: u.awardId,
    milestoneId: u.milestoneId,
    text: u.text,
    voucherLabel: u.voucherLabel,
    skillLabel: u.skillLabel,
    bonus: u.bonus,
    voucherId: u.voucherId,
  };
}

export interface NativeHomeInput {
  token: string;
  rider: RiderView;
  relation: NativeRelation;
  /** Link der angemeldeten Person. */
  viewerToken: string;
  /** Mitglieder der Familie der angemeldeten Person (leer ohne Familie oder als Kind). */
  members: FamilyMember[];
  news: RiderOfferView[];
  offers: RiderOfferView[];
  challenges: RiderChallenge[];
  occupancy: RiderOccupancy | null;
  opening: RiderOpening | null;
  beach: BeachOccupancy | null;
  beachOpening: (RiderOpening & { scheduleName: string }) | null;
  air: number | null;
  water: number | null;
  holiday: RiderHolidayView | null;
  birthday: RiderBirthdayView | null;
  musicVote: MusicVoteView | null;
  skills: RiderSkillView[];
  konto: KontoRiders | null;
  now: Date;
}

export interface NativeHome {
  version: number;
  generatedAt: Date;
  token: string;
  viewerToken: string;
  relation: NativeRelation;
  /** Name der angezeigten Person, wenn es nicht die angemeldete ist. */
  viewingName: string | null;
  pass: PassKind;
  passName: string;
  passWord: string;
  accountName: string;
  location: string;
  /** Zählung an (sonst Hinweis „pausiert“). */
  enabled: boolean;
  dayGuest: boolean;
  greeting: string;
  firstName: string;
  nickname: string | null;
  showInRanking: boolean;
  /** Personen zum Wechseln (angemeldete Person zuerst); leer ohne Familie. */
  persons: Array<{ token: string; name: string; initial: string; self: boolean; current: boolean }>;
  temps: { air: string | null; water: string | null };
  news: Array<{ id: number; title: string; text: string | null; dateText: string | null }>;
  today: NativeToday | null;
  birthday: NativeGreetingCard | null;
  holiday: NativeGreetingCard | null;
  skills: NativeSkill[];
  /** Neue Abos des Kundenkontos ohne Fahrer: „Für wen ist es?“ */
  konto: {
    abos: Array<{ ticketId: number; aboName: string; runtime: string; lastName: string | null }>;
    persons: Array<{ id: number; label: string }>;
  } | null;
  abo: NativeAbo;
  occupancy: NativeOccupancy | null;
  opening: NativeOpening | null;
  beach: NativeOccupancy | null;
  beachOpening: NativeOpening | null;
  musicVote: MusicVoteView | null;
  /** So lange zählt eine Stimme nach dem letzten Start (für den Hinweistext). */
  musicVoteActiveHours: number;
  calculator: { title: string; text: string } | null;
  offers: Array<{ id: number; title: string; text: string | null; untilText: string | null }>;
  /** Die laufende Challenge für die Startseite. */
  challenge: NativeChallenge | null;
  vouchers: NativeVoucher[];
  /** „1 Gutschein läuft in 3 Tagen ab“; null, wenn keiner bald abläuft. */
  vouchersSoonText: string | null;
  /** Ohne offenen Gutschein: was als Nächstes winkt. */
  nextVoucherText: string;
  /** Awards mit Gutschein, denen am wenigsten fehlt (Seite „Gutscheine“). */
  soonAwardIds: number[];
  awards: NativeAward[];
  awardGroups: NativeAwardGroup[];
  awardsSummary: { unlocked: number; total: number; tiers: Array<{ tier: GamiTier; label: string; count: number }> };
  nextAwardId: number | null;
  /** Zuletzt freigeschaltet, neueste zuerst. */
  earnedAwardIds: number[];
  unlocks: NativeUnlock[];
  /** Zahlen unter dem Freischalt-Moment. */
  unlockStats: Array<{ value: string; label: string }>;
  season: {
    year: number;
    /** Name der erreichten Stufe oder „Los geht’s“; null ohne Stufen. */
    levelName: string | null;
    nextText: string | null;
    percent: number | null;
    summary: string;
    showRecap: boolean;
  };
  stats: { visitDays: number; starts: number; startsTotal: number; streakWeeks: number; seasons: number; seasonsSince: number | null };
  notes: string[];
}

export function personInitial(name: string): string {
  const clean = name.replace(/^TEST:\s*/i, "").trim();
  return (clean[0] ?? "?").toUpperCase();
}

function levelNext(next: MilestoneProgress | null): string | null {
  return next ? `noch ${next.threshold - next.value} bis ${next.name}` : null;
}

export function nativeHome(input: NativeHomeInput): NativeHome {
  const { rider, now, token } = input;
  const beachPass = rider.pass === "BEACH";
  const today = berlinYmd(now);
  const awardCtx: AwardContext = { pass: rider.pass, today, water: input.water, now };
  const self = input.relation === "self";

  const members = input.members.length > 1
    ? [...input.members].sort((a, b) => Number(b.token === input.viewerToken) - Number(a.token === input.viewerToken))
    : [];
  const viewing = token !== input.viewerToken ? input.members.find((m) => m.token === token) ?? null : null;

  const challenge = input.challenges.find((c) => c.phase === "running" && !c.won) ?? null;
  const viewer: ChallengeViewer = { shownName: self ? null : rider.firstName || null };
  const upcoming = nextAward(rider.awards);
  const { current, next } = rider.level;
  const open = rider.vouchers.filter((v) => v.state === "open");
  const earned = rider.awards
    .filter((a) => a.unlocked)
    .sort((a, b) => (b.awardedAt?.getTime() ?? 0) - (a.awardedAt?.getTime() ?? 0));
  const soon = rider.awards
    .filter((a) => !a.unlocked && a.voucherLabel && awardCountable(a))
    .sort((a, b) => b.value / b.threshold - a.value / a.threshold)
    .slice(0, 2);

  // Lift zu und niemand gefahren: „Geschlossen“ statt „Gerade ruhig“ und leerem Balken.
  const occ = beachPass ? null : input.occupancy;

  return {
    version: NATIVE_API_VERSION,
    generatedAt: now,
    token,
    viewerToken: input.viewerToken,
    relation: input.relation,
    viewingName: viewing?.name ?? null,
    pass: rider.pass,
    passName: PASS_NAME[rider.pass],
    passWord: PASS_WORD[rider.pass],
    accountName: rider.accountName,
    location: RIDER_LOCATION,
    enabled: rider.enabled,
    dayGuest: rider.dayGuest,
    greeting: rider.firstName ? `Hi ${rider.firstName}` : "Hi",
    firstName: rider.firstName,
    nickname: rider.nickname,
    showInRanking: rider.showInRanking,
    persons: members.map((m) => ({
      token: m.token,
      name: m.token === input.viewerToken ? "Ich" : m.name,
      initial: personInitial(m.name),
      self: m.token === input.viewerToken,
      current: m.token === token,
    })),
    temps: {
      air: input.air != null ? airText(input.air) : null,
      water: input.water != null ? waterText(input.water) : null,
    },
    news: input.news.slice(0, 3).map((n) => ({
      id: n.id,
      title: n.title,
      text: n.text,
      dateText: n.validFrom ? n.validFrom.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", timeZone: "UTC" }) : null,
    })),
    today: nativeToday(rider, { air: input.air, water: input.water, challenge, now }),
    birthday: nativeBirthday(input.birthday, now),
    holiday: nativeHoliday(input.holiday, now),
    skills: input.skills.map((s) => nativeSkill(s, now)),
    konto: self && input.konto && input.konto.abos.length > 0
      ? {
          abos: input.konto.abos.map((a) => ({
            ticketId: a.ticketId,
            aboName: a.aboName,
            runtime: a.endDate ? `bis ${fmtDay(a.endDate)}` : "ohne Enddatum",
            lastName: a.lastName,
          })),
          persons: input.konto.persons.map((p) => ({ id: p.id, label: p.id === rider.profileId ? "Ich" : p.name })),
        }
      : null,
    abo: nativeAbo(rider, now),
    occupancy: occ
      ? {
          title: "Auslastung jetzt",
          standText: `Stand ${clock(occ.at)} Uhr`,
          ...occupancyCardText(occ, input.opening),
        }
      : null,
    opening: occ && input.opening ? { open: input.opening.open, text: openingText(input.opening), scheduleName: null } : null,
    beach: input.beach
      ? {
          title: `${input.beach.areaName} jetzt`,
          standText: `Stand ${clock(input.beach.at)} Uhr`,
          label: BEACH_LABEL[input.beach.level],
          level: input.beach.level,
          percent: Math.max(input.beach.percent, 3),
          sideText: null,
          note: "Geschätzt aus den Eintritten der letzten 3 Stunden.",
        }
      : null,
    beachOpening: input.beachOpening
      ? { open: input.beachOpening.open, text: openingText(input.beachOpening), scheduleName: input.beachOpening.scheduleName }
      : null,
    musicVote: beachPass ? null : input.musicVote,
    musicVoteActiveHours: VOTE_ACTIVE_HOURS,
    calculator: rider.calculator
      ? {
          title: "Lohnt sich ein Abo für dich?",
          text: `Deine ${rider.calculator.tickets} Besuche dieser Saison haben ${formatEuro(rider.calculator.spentCents)} gekostet. Das Abo ${rider.calculator.aboName} kostet ${formatEuro(rider.calculator.aboCents)}.`,
        }
      : null,
    offers: input.offers.slice(0, 3).map((o) => ({
      id: o.id,
      title: o.title,
      text: o.text,
      untilText: o.validTo ? `bis ${fmtDay(o.validTo)}` : null,
    })),
    challenge: challenge ? nativeChallenge(challenge, viewer, now) : null,
    vouchers: rider.vouchers.map((v) => nativeVoucher(v, now)).filter((v): v is NativeVoucher => v != null),
    vouchersSoonText: vouchersSoonText(open, now),
    nextVoucherText:
      open.length > 0
        ? ""
        : upcoming?.voucherLabel
          ? `Dein nächster Gutschein: ${upcoming.voucherLabel} für den Award ${upcoming.name}.`
          : next?.voucherLabel
            ? `Dein nächster Gutschein: ${next.voucherLabel} bei ${next.threshold} ${metricLabelFor(next.metric, next.threshold)}.`
            : "Gerade kein offener Gutschein.",
    soonAwardIds: soon.map((a) => a.id),
    awards: rider.awards.map((a) => nativeAward(a, awardCtx)),
    awardGroups: awardGroups(rider),
    awardsSummary: {
      unlocked: earned.length,
      total: rider.awards.length,
      tiers: GAMI_TIERS.map((tier) => ({ tier, label: TIER_LABEL[tier], count: earned.filter((a) => a.tier === tier).length })),
    },
    nextAwardId: upcoming?.id ?? null,
    earnedAwardIds: earned.map((a) => a.id),
    // Freischalt-Momente sieht die Person selbst, bei einem Kind auch die Eltern. Der Partner nicht.
    unlocks: input.relation === "view" ? [] : rider.unlocks.map(nativeUnlock),
    unlockStats: [
      { value: fmt(rider.visitDays), label: `Besuchstage ${rider.year}` },
      beachPass
        ? { value: fmt(rider.streakWeeks), label: rider.streakWeeks === 1 ? "Woche in Serie" : "Wochen in Serie" }
        : { value: fmt(rider.startsTotal), label: "Starts gesamt" },
      { value: String(earned.length), label: "Awards" },
    ],
    season: {
      year: rider.year,
      levelName: current || next ? current?.name ?? "Los geht’s" : null,
      nextText: levelNext(next),
      percent: next ? percentOf(next.value, next.threshold) : null,
      summary: [
        rider.visitDays === 1 ? "1 Besuchstag" : `${rider.visitDays} Besuchstage`,
        ...(beachPass ? [] : [rider.starts === 1 ? "1 Start" : `${rider.starts} Starts`]),
        ...(rider.streakWeeks > 0 ? [`${rider.streakWeeks} ${rider.streakWeeks === 1 ? "Woche" : "Wochen"} in Serie`] : []),
      ].join(" · "),
      showRecap: rider.visitDays > 0,
    },
    stats: {
      visitDays: rider.visitDays,
      starts: rider.starts,
      startsTotal: rider.startsTotal,
      streakWeeks: rider.streakWeeks,
      seasons: rider.seasons,
      seasonsSince: rider.seasonsSince,
    },
    notes: [
      ...(rider.dayGuest
        ? ["Neue Tickets zählen von selbst mit, wenn sie auf deine E-Mail-Adresse gebucht sind. An der Kasse trägt man sie dir auch gern ein."]
        : []),
      ...(!rider.enabled ? ["Die Zählung ist gerade pausiert. Deine bisherigen Werte bleiben erhalten."] : []),
    ],
  };
}

// ------------------------------------------------------------------ Profil

export interface NativeProfile {
  version: number;
  relation: NativeRelation;
  person: {
    firstName: string;
    lastName: string;
    /** `YYYY-MM-DD` oder null. */
    birthDate: string | null;
    /** Pfad des Profilbilds (mit Sitzung abrufbar); null ohne Bild. */
    photo: string | null;
    email: string | null;
    birthDateLocked: boolean;
    editable: boolean;
    /** Eltern bearbeiten das Profil ihres Kindes. */
    managed: boolean;
  };
  subtitle: string | null;
  abo: { title: string; name: string; active: boolean; pillText: string; text: string; areas: string[] } | null;
  /** „Abo fehlt?“: Code für die Kasse (nur im eigenen Profil, nicht für Kinder). */
  kasseCode: boolean;
  nickname: string | null;
  showInRanking: boolean;
  /** Spitzname und Rangliste dürfen geändert werden. */
  canEditNickname: boolean;
  family: {
    members: Array<{
      profileId: number;
      token: string;
      name: string;
      adult: boolean;
      hasLogin: boolean;
      self: boolean;
      /** Unterzeile: „Partner, eigener Zugang“, „Kind, ohne eigenen Zugang“ … */
      detail: string;
      /** Darf aus der Familie entfernt werden (Kinder, die nicht aus dem eigenen Kundenkonto kommen). */
      removable: boolean;
    }>;
    /** Die angemeldete Person gehört als Kind zu einer Familie. */
    childOfFamily: boolean;
    /** „Familie verlassen“ anbieten. */
    canLeave: boolean;
    /** Hinweis vor dem Verlassen: Wer aus dem eigenen Kundenkonto mitkommt. */
    leaveNote: string | null;
  } | null;
  security: { hasPassword: boolean; passkeys: number } | null;
  note: string | null;
  /** „Rechtliches und Hilfe“: Hilfe (Mail oder Website), Datenschutz, Impressum. */
  links: RiderLink[];
  /**
   * „App-Konto löschen“ (nur im eigenen Profil): die Sätze dazu und ob das
   * Passwort verlangt wird. Gelöscht wird über
   * `POST /api/rider/<token>/auth/delete-account` mit `{ confirm: true, password? }`.
   */
  deleteAccount: {
    title: string;
    question: string;
    intro: string;
    deletesTitle: string;
    deletes: string[];
    keepsTitle: string;
    keeps: string[];
    /** Hinweis für Erwachsene einer Familie, sonst null. */
    familyNote: string | null;
    after: string;
    passwordLabel: string;
    confirmLabel: string;
    cancelLabel: string;
    doneText: string;
    needsPassword: boolean;
  } | null;
}

/** Familie im Profil, mit denselben Regeln wie `RiderFamily` der Web-App. */
function nativeFamily(members: FamilyMember[], selfId: number, childOfFamily: boolean): NonNullable<NativeProfile["family"]> {
  const ownKonto = members.find((m) => m.profileId === selfId)?.customerId ?? null;
  const fromKonto = (m: FamilyMember) => ownKonto != null && m.customerId === ownKonto;
  const others = members.filter((m) => m.profileId !== selfId);
  // Kinder aus dem eigenen Kundenkonto gehen mit, wenn kein Erwachsener desselben Kontos bleibt.
  const kidsLeaving = others.some((m) => m.adult && fromKonto(m)) ? [] : others.filter((m) => !m.adult && fromKonto(m));
  const one = kidsLeaving.length === 1;
  // Nur mit Personen aus dem eigenen Konto gibt es nichts zu verlassen: sie gehören dazu.
  const canLeave = childOfFamily || (members.length > 0 && (others.some((m) => m.adult) || !others.some((m) => !m.adult && fromKonto(m))));
  return {
    members: members.map((m) => {
      const self = m.profileId === selfId;
      return {
        profileId: m.profileId,
        token: m.token,
        name: m.name,
        adult: m.adult,
        hasLogin: m.hasLogin,
        self,
        detail: self
          ? "Du"
          : m.adult
            ? "Partner, eigener Zugang"
            : fromKonto(m)
              ? "Aus deinem Kundenkonto, von dir verwaltet"
              : m.hasLogin ? "Kind, mit eigenem Zugang" : "Kind, ohne eigenen Zugang",
        removable: !self && !m.adult && !fromKonto(m),
      };
    }),
    childOfFamily,
    canLeave,
    leaveNote: canLeave && kidsLeaving.length > 0
      ? `${kidsLeaving.map((m) => m.name).join(", ")} ${one ? "kommt" : "kommen"} aus deinem Kundenkonto mit und ${one ? "bleibt" : "bleiben"} bei dir.`
      : null,
  };
}

export function nativeProfile(input: {
  token: string;
  rider: RiderView;
  relation: NativeRelation;
  person: RiderPersonView;
  auth: { id: number; passwordHash: string | null; passkeyCount: number; familyId: number | null; familyAdult: boolean } | null;
  members: FamilyMember[];
  childOfFamily: boolean;
  /** Ziel für „Hilfe“ (`riderHelpUrl`). */
  helpUrl: string;
  now: Date;
}): NativeProfile {
  const { rider, relation, person, auth, now } = input;
  const self = relation === "self";
  const member = input.members.find((m) => m.token === input.token);
  const abo = rider.abo;
  return {
    version: NATIVE_API_VERSION,
    relation,
    person: {
      firstName: person.firstName,
      lastName: person.lastName,
      birthDate: person.birthDate,
      photo: person.photoUrl,
      email: self ? person.email : null,
      birthDateLocked: person.birthDateLocked,
      editable: relation === "self" || relation === "manage",
      managed: relation === "manage",
    },
    subtitle: self
      ? [rider.nickname ? `„${rider.nickname}“` : null, person.email].filter(Boolean).join(" · ") || null
      : relation === "manage"
        ? "Du verwaltest dieses Profil"
        : "Nur ansehen, ändern kann es nur die Person selbst",
    abo: abo
      ? {
          title: self ? "Dein Abo" : `Abo von ${member?.name ?? "Mitglied"}`,
          name: abo.name,
          active: abo.active,
          pillText: abo.active ? "aktiv" : "nicht aktiv",
          text: abo.endDate
            ? `${abo.active ? "Gültig bis" : "Abgelaufen am"} ${fmtDay(abo.endDate)}${abo.active ? ` · noch ${daysUntil(abo.endDate, now)} Tage` : ""}`
            : "Ohne Enddatum",
          areas: abo.areas,
        }
      : null,
    kasseCode: self && auth != null && !(auth.familyId != null && !auth.familyAdult),
    nickname: rider.nickname,
    showInRanking: rider.showInRanking,
    canEditNickname: relation !== "view",
    family: self && auth ? nativeFamily(input.members, auth.id, input.childOfFamily) : null,
    security: self && auth ? { hasPassword: auth.passwordHash != null, passkeys: auth.passkeyCount } : null,
    note: relation === "manage" ? `Entfernen kannst du ${member?.name ?? "dein Kind"} in deinem eigenen Profil unter Familie.` : null,
    links: riderLinks(input.helpUrl),
    deleteAccount:
      self && auth
        ? {
            title: APP_ACCOUNT_DELETE.title,
            question: APP_ACCOUNT_DELETE.question,
            intro: APP_ACCOUNT_DELETE.intro,
            deletesTitle: APP_ACCOUNT_DELETE.deletesTitle,
            deletes: [...APP_ACCOUNT_DELETE.deletes],
            keepsTitle: APP_ACCOUNT_DELETE.keepsTitle,
            keeps: [...APP_ACCOUNT_DELETE.keeps],
            familyNote: auth.familyId != null && auth.familyAdult ? APP_ACCOUNT_DELETE.familyNote : null,
            after: APP_ACCOUNT_DELETE.after,
            passwordLabel: APP_ACCOUNT_DELETE.passwordLabel,
            confirmLabel: APP_ACCOUNT_DELETE.confirm,
            cancelLabel: APP_ACCOUNT_DELETE.cancel,
            doneText: APP_ACCOUNT_DELETE.done,
            needsPassword: auth.passwordHash != null,
          }
        : null,
  };
}

// --------------------------------------------------------------- Rückblick

export interface NativeRecap {
  version: number;
  year: number;
  eyebrow: string;
  /** Die große Zahl (Besuchstage) und ihre Einheit. */
  number: string;
  unit: string;
  lines: string[];
  /** Ohne Besuchstag: der Hinweis statt der Kacheln. */
  emptyText: string | null;
  stats: Array<{ value: string; title: string; note: string | null; /** Wort statt Zahl (kleinere Schrift). */ word: boolean }>;
  level: { name: string; nextText: string | null } | null;
  /** Knöpfe zur anderen Saison. */
  otherYear: number | null;
  backYear: number | null;
}

export function nativeRecap(input: { rider: RiderView; data: RiderRecap; otherDays: number }): NativeRecap {
  const { rider, data } = input;
  const { recap, year } = data;
  const beach = rider.pass === "BEACH";
  const other = year === rider.year ? rider.year - 1 : rider.year;
  const level = year === rider.year ? rider.level : null;
  const lines: string[] = [];
  const ahead = aheadOfText(data.aheadOf, beach ? "Beach-Abo-Kunden" : "Abo-Fahrer");
  if (ahead) lines.push(ahead);
  if (recap.firstDay && recap.lastDay && recap.firstDay !== recap.lastDay) {
    lines.push(`Vom ${fmtDay(ymdToDbDate(recap.firstDay))} bis ${fmtDay(ymdToDbDate(recap.lastDay))}.`);
  }
  const stats: NativeRecap["stats"] = [];
  if (recap.visitDays > 0) {
    if (!beach) {
      stats.push({
        value: String(recap.starts),
        title: "Starts",
        note: recap.bestDay ? `Rekord: ${recap.bestDay.starts} am ${fmtDay(ymdToDbDate(recap.bestDay.day)).slice(0, 6)}` : null,
        word: false,
      });
    }
    stats.push({
      value: String(recap.streakWeeks),
      title: recap.streakWeeks === 1 ? "Woche am Stück" : "Wochen am Stück",
      note: "deine längste Serie",
      word: false,
    });
    if (recap.bestMonth) {
      stats.push({
        value: recap.bestMonth.name,
        title: "Stärkster Monat",
        note: `${recap.bestMonth.visitDays} ${recap.bestMonth.visitDays === 1 ? "Besuchstag" : "Besuchstage"}`,
        word: true,
      });
    }
    if (recap.bestWeekday) {
      stats.push({ value: recap.bestWeekday.name, title: "Dein Tag", note: `${recap.bestWeekday.visitDays} von ${recap.visitDays} Besuchen`, word: true });
    }
    if (data.air) stats.push({ value: degrees(data.air.avg), title: "Luft im Schnitt", note: tempStatNote(data.air, recap.visitDays), word: false });
    // Ohne Messwert an den eigenen Tagen keine Kachel: ein Strich sähe wie ein Fehler aus.
    if (data.water) stats.push({ value: degrees(data.water.avg), title: "Wasser im Schnitt", note: tempStatNote(data.water, recap.visitDays), word: false });
  }
  return {
    version: NATIVE_API_VERSION,
    year,
    eyebrow: `Deine Saison ${year}`,
    number: String(recap.visitDays),
    unit: beach
      ? recap.visitDays === 1 ? "Tag am Strand" : "Tage am Strand"
      : recap.visitDays === 1 ? "Tag auf dem Wasser" : "Tage auf dem Wasser",
    lines,
    emptyText:
      recap.visitDays > 0
        ? null
        : year === rider.year
          ? `In ${year} ist noch kein Besuchstag gezählt. Sobald du ${beach ? "am Eingang zum Strandbad scannst" : "am Drehkreuz startest"}, füllt sich dein Rückblick.`
          : `In ${year} ist für dich kein Besuchstag gezählt.`,
    stats,
    level: level?.current ? { name: level.current.name, nextText: level.next ? `Noch ${level.next.threshold - level.next.value} bis ${level.next.name}` : null } : null,
    otherYear: input.otherDays > 0 ? other : null,
    backYear: year !== rider.year ? rider.year : null,
  };
}

// ---------------------------------------------------------- Öffnungszeiten

export interface NativeTimes {
  version: number;
  schedules: Array<{ id: number; name: string }>;
  scheduleId: number | null;
  scheduleName: string | null;
  /** Ohne hinterlegte Öffnungszeiten: nur dieser Hinweis. */
  emptyText: string | null;
  weekdays: string[];
  month: {
    key: string;
    title: string;
    prev: string | null;
    next: string | null;
    days: Array<{
      ymd: string;
      day: number;
      inMonth: boolean;
      open: boolean;
      /** „12–16“ oder „10–13 15–19“; null, wenn geschlossen. */
      hours: string | null;
      exception: boolean;
      today: boolean;
      past: boolean;
      /** Für VoiceOver: „Sa, 21.11.: 12–16 Uhr“. */
      label: string;
    }>;
    listTitle: string;
    /** „Heute geschlossen. Nächster Tag: Mi, 09.12., 13–17 Uhr.“; null, wenn heute offen ist oder in der Liste steht. */
    todayText: string | null;
    list: Array<{ ymd: string; label: string; note: string | null; hoursText: string; open: boolean; today: boolean }>;
    listEmptyText: string | null;
  } | null;
}

export function nativeTimes(input: {
  schedules: Array<{ id: number; name: string }>;
  schedule: { id: number; name: string } | null;
  month: CalendarMonth | null;
  today: string;
}): NativeTimes {
  const { schedule, month, today } = input;
  const thisMonth = today.slice(0, 7);
  return {
    version: NATIVE_API_VERSION,
    schedules: input.schedules.map((s) => ({ id: s.id, name: s.name })),
    scheduleId: schedule?.id ?? null,
    scheduleName: schedule?.name ?? null,
    emptyText: schedule && month ? null : `Für den ${RIDER_LOCATION} sind gerade keine Öffnungszeiten hinterlegt.`,
    weekdays: ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"],
    month: schedule && month
      ? {
          key: month.key,
          title: month.title,
          prev: month.prev,
          next: month.next,
          days: month.weeks.flat().map((d) => ({
            ymd: d.ymd,
            day: Number(d.ymd.slice(8, 10)),
            inMonth: d.inMonth,
            open: d.open,
            hours: d.open ? d.hours?.replace(" und ", " ") ?? null : null,
            exception: d.exception,
            today: d.today,
            past: d.past,
            label: `${calendarDayLabel(d.ymd)}${d.today ? " (heute)" : ""}: ${d.open ? `${d.hours} Uhr` : "geschlossen"}${d.note ? `, ${d.note}` : ""}`,
          })),
          listTitle: `${schedule.name} · ${month.key === thisMonth ? "ab heute" : month.title}`,
          todayText: month.todayText,
          list: month.list.map((d) => ({
            ymd: d.ymd,
            label: d.today ? "Heute" : calendarDayLabel(d.ymd),
            note: d.note,
            hoursText: d.open ? `${d.hours} Uhr` : "geschlossen",
            open: d.open,
            today: d.today,
          })),
          listEmptyText:
            month.list.length > 0
              ? null
              : month.key < thisMonth
                ? `Im ${month.title} war nicht geöffnet.`
                : `Im ${month.title} ist kein Tag mehr geplant.`,
        }
      : null,
  };
}

// -------------------------------------------------------------- Anmeldung

/** „Lisas“, aber „Jonas’“. */
function genitive(name: string): string {
  return /[sßxz]$/i.test(name) ? `${name}’` : `${name}s`;
}

export interface NativeAccess {
  version: number;
  token: string;
  /** "ok": angemeldet; "login": anmelden; "setup": Zugang einrichten; "held": gehört schon zu einem eingerichteten Konto. */
  access: "ok" | "login" | "setup" | "held";
  /** Zeile über der Überschrift, z. B. „Willkommen bei Tuttenbrocksee“. */
  label: string;
  title: string;
  text: string;
  hasPassword: boolean;
  hasPasskey: boolean;
  /** Verdeckte Adresse für „Passwort vergessen?“; null ohne Adresse (dann hilft die Kasse). */
  maskedEmail: string | null;
  /** "held": bei wem man sich anmeldet. */
  holder: { token: string; name: string } | null;
}

export function nativeAccess(input: {
  token: string;
  access: NativeAccess["access"];
  greeting: { firstName: string | null; accountName: string; abo: { name: string; endDate: Date | null } | null } | null;
  /** Fertiger Satz zum Abo („Dein Ride Abo läuft bis …“), je nach Zugang mit „Dein“ oder dem Namen. */
  aboText: string | null;
  hasPassword: boolean;
  hasPasskey: boolean;
  maskedEmail: string | null;
  holder: { token: string; name: string } | null;
}): NativeAccess {
  const { access, greeting, holder } = input;
  const name = greeting?.firstName ?? null;
  const abo = input.aboText ? `${input.aboText} ` : "";
  const label = access === "login" || access === "ok" ? "Deine Saison" : greeting ? `Willkommen bei ${greeting.accountName}` : "Willkommen";
  const who = name ?? "Diese Person";
  const title =
    access === "held"
      ? name ? `${name} ist schon dabei` : "Schon eingerichtet"
      : access === "setup"
        ? name ? `Hallo ${name}` : "Zugang einrichten"
        : "Anmelden";
  const text =
    access === "held"
      ? `${abo}${who} gehört zum Konto von ${holder?.name ?? "jemandem"}, das schon eingerichtet ist. Deshalb legt dieser Link keinen zweiten Zugang an. Melde dich mit dem Zugang von ${holder?.name ?? "diesem Konto"} an, dort ${name ? `steht ${name}` : "steht das Abo"} unter Familie.`
      : access === "setup"
        ? `${abo}${name ? "Richte einmal deinen Zugang ein" : "Einmal einrichten"}, danach gehört die App nur dir. Der Link allein öffnet sie dann nicht mehr.`
        : "";
  return {
    version: NATIVE_API_VERSION,
    token: input.token,
    access,
    label,
    title,
    text,
    hasPassword: input.hasPassword,
    hasPasskey: input.hasPasskey,
    maskedEmail: input.maskedEmail,
    holder: access === "held" ? holder : null,
  };
}

/** Wem das Abo im Satz gehört: „Dein“ beim Einrichten, „Lisas“ bei „gehört schon zu einem Konto“. */
export function nativeAccessWhose(access: NativeAccess["access"], firstName: string | null): string {
  return access === "held" ? (firstName ? genitive(firstName) : "Dieses") : "Dein";
}

function ageAt(birthDate: Date | null, now: Date): number | null {
  if (!birthDate) return null;
  let a = now.getUTCFullYear() - birthDate.getUTCFullYear();
  const m = now.getUTCMonth() - birthDate.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < birthDate.getUTCDate())) a--;
  return a;
}

/** Antwort auf den Link aus der Anmelde-Mail (`POST /api/rider/native/mail`). */
export type NativeMail =
  | { version: number; state: "ready"; token: string; /** Sitzung gesetzt; sonst zuerst Zugang einrichten. */ signedIn: boolean }
  | {
      version: number;
      state: "choose";
      /** "persons": Wer bist du im Kundenkonto? "abos": welche Abos gehören dir? */
      kind: "persons" | "abos";
      title: string;
      text: string;
      persons: Array<{ id: number; name: string; detail: string }>;
      /** Vorschlag, wer sich gerade anmeldet. */
      guess: number | null;
      /** Auswahl „Ich fahre selbst nicht“ (nur mit Personen). */
      noneLabel: string | null;
      noneDetail: string | null;
      abos: Array<{ ticketId: number; holder: string; aboName: string; runtime: string; expired: boolean }>;
      hint: string | null;
    };

export function nativeMailChoice(input: {
  email: string;
  persons: Array<{ id: number; firstName: string | null; lastName: string | null; birthDate: Date | null; abos: string[] }>;
  guess: number | null;
  abos: Array<{ ticketId: number; holder: string; aboName: string; endDate: Date | null }>;
  now: Date;
}): Extract<NativeMail, { state: "choose" }> {
  const { email, now } = input;
  if (input.persons.length > 0) {
    return {
      version: NATIVE_API_VERSION,
      state: "choose",
      kind: "persons",
      title: "Dein Konto",
      text: `Zu ${email} gehören diese Personen. Wähle dich aus. Die anderen siehst und verwaltest du danach in der App als Familie.`,
      persons: input.persons.map((p) => {
        const a = ageAt(p.birthDate, now);
        const abos = p.abos.length > 0 ? p.abos.join(", ") : "kein laufendes Abo";
        return {
          id: p.id,
          name: [p.firstName, p.lastName].filter((v) => v?.trim()).join(" ") || "Ohne Namen",
          detail: a != null ? `${abos} · ${a} Jahre` : abos,
        };
      }),
      guess: input.guess,
      noneLabel: "Ich fahre selbst nicht",
      noneDetail: "Ich buche nur für meine Familie.",
      abos: [],
      hint: null,
    };
  }
  return {
    version: NATIVE_API_VERSION,
    state: "choose",
    kind: "abos",
    title: "Deine Abos",
    text: `Zu ${email} haben wir diese Abos gefunden. Wähle die aus, die dir gehören.`,
    persons: [],
    guess: null,
    noneLabel: null,
    noneDetail: null,
    abos: input.abos.map((a) => {
      const expired = a.endDate != null && a.endDate.getTime() < now.getTime();
      const [y, m, d] = a.endDate ? berlinYmd(a.endDate).split("-") : ["", "", ""];
      return {
        ticketId: a.ticketId,
        holder: a.holder,
        aboName: a.aboName,
        runtime: !a.endDate ? "ohne Enddatum" : expired ? `abgelaufen am ${d}.${m}.${y}` : `bis ${d}.${m}.${y}`,
        expired,
      };
    }),
    hint: input.abos.length > 1 ? "Abos deiner Kinder wählst du hier nicht aus. Du fügst sie danach in der App unter Profil › Familie hinzu." : null,
  };
}
