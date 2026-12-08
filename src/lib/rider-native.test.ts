import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { appleAppSiteAssociation, iosAppIds } from "./ios-app-links";
import type { ScheduleSpec } from "./operating-hours";
import { calendarMonth } from "./rider-calendar";
import type { RiderAward, RiderView } from "./rider-app";
import type { RiderChallenge } from "./rider-challenges";
import {
  NATIVE_API_VERSION, nativeAccess, nativeAccessWhose, nativeChallenges, nativeHome, nativeMailChoice, nativeProfile, nativeRecap,
  nativeTimes, type NativeHomeInput,
} from "./rider-native";

/**
 * Die Antworten der nativen Schnittstelle sind ein Vertrag mit der iOS-App:
 * Die Swift-Modelle in `ios/` lesen genau diese Form. Die Dateien unter
 * `ios/Tests/fixtures/` halten sie fest; der iOS-Build liest sie mit den
 * Swift-Modellen ein. Ändert sich die Form mit Absicht, einmal mit
 * `UPDATE_NATIVE_FIXTURES=1 npm test` neu schreiben und die Swift-Modelle anpassen.
 */
const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "../../ios/Tests/fixtures");

function matchesFixture(name: string, value: unknown) {
  const json = `${JSON.stringify(value, null, 2)}\n`;
  const file = join(FIXTURES, `${name}.json`);
  if (process.env.UPDATE_NATIVE_FIXTURES === "1" || !existsSync(file)) {
    mkdirSync(FIXTURES, { recursive: true });
    writeFileSync(file, json);
    return;
  }
  assert.equal(json, readFileSync(file, "utf8"), `ios/Tests/fixtures/${name}.json passt nicht mehr (siehe Kommentar oben in rider-native.test.ts)`);
}

// Dienstag, 8. Dezember 2026, 14:30 Uhr in Beckum.
const NOW = new Date("2026-12-08T13:30:00.000Z");
const day = (ymd: string) => new Date(`${ymd}T00:00:00.000Z`);

function award(over: Partial<RiderAward> & Pick<RiderAward, "id" | "name" | "metric" | "threshold" | "category">): RiderAward {
  return {
    tier: "BRONZE",
    key: null,
    period: "SEASON",
    value: 0,
    unlocked: false,
    awardedAt: null,
    lastPeriod: null,
    text: "",
    tempBelow: null,
    openingDay: null,
    voucherLabel: null,
    voucherShort: null,
    skillLabel: null,
    bonus: null,
    voucher: null,
    ...over,
  };
}

const AWARDS: RiderAward[] = [
  award({
    id: 1, name: "Erste Bahn", metric: "STARTS", threshold: 25, category: "starts", period: "ALL_TIME", value: 25, unlocked: true,
    awardedAt: new Date("2026-05-02T10:15:00.000Z"), text: "25 Starts am Lift.",
  }),
  award({
    id: 2, name: "Dauerläufer", metric: "STARTS", threshold: 500, category: "starts", period: "ALL_TIME", tier: "GOLD", value: 312,
    text: "500 Starts am Lift.", voucherLabel: "1 Getränk gratis", voucherShort: "Getränk",
  }),
  award({
    id: 3, name: "Stammgast", metric: "VISIT_DAYS", threshold: 10, category: "days", tier: "SILVER", value: 10, unlocked: true,
    awardedAt: new Date("2026-07-11T15:00:00.000Z"), text: "10 Besuchstage in einer Saison.",
    voucherLabel: "10 % auf Leihmaterial", voucherShort: "10 %", voucher: { id: 71, state: "open", expiresAt: day("2026-12-31"), redeemedAt: null },
  }),
  award({
    id: 4, name: "Saisonheld", metric: "VISIT_DAYS", threshold: 30, category: "days", tier: "GOLD", value: 22,
    text: "30 Besuchstage in einer Saison.", lastPeriod: "2025", skillLabel: "Außendusche · 10×",
  }),
  award({
    id: 5, name: "Day One", metric: "OPENING_DAY", threshold: 1, category: "special", tier: "LEGENDARY", key: "opening-day",
    text: "Am ersten Tag der Saison dabei.", openingDay: "2026-03-28", lastPeriod: "2025",
  }),
  award({
    id: 6, name: "Eisbrecher", metric: "COLD_DAYS", threshold: 3, category: "special", tier: "SILVER", value: 1, tempBelow: 12,
    text: "3 Tage bei kaltem Wasser gefahren.", bonus: "ein Heißgetränk",
  }),
  award({
    id: 7, name: "Drei Saisons", metric: "SEASONS", threshold: 3, category: "loyalty", period: "ALL_TIME", tier: "GOLD", value: 3, unlocked: true,
    awardedAt: new Date("2026-03-28T11:00:00.000Z"), text: "Drei Saisons dabei.",
  }),
];

const RIDER: RiderView = {
  profileId: 12,
  accountId: 1,
  accountName: "Tuttenbrocksee",
  shortIntro: false,
  ticketIds: [698],
  firstName: "Mara",
  nickname: "Mara M.",
  showInRanking: true,
  enabled: true,
  pass: "RIDE",
  startCapPerDay: 40,
  abo: { name: "Ride Abo", startDate: day("2026-03-01"), endDate: day("2027-02-28"), active: true, areas: ["Seilbahn A", "Übungslift"], paymentOpen: null },
  dayGuest: false,
  calculator: null,
  year: 2026,
  visitDays: 22,
  starts: 312,
  streakWeeks: 3,
  progress: [],
  level: {
    current: { id: 3, name: "Stammgast", metric: "VISIT_DAYS", period: "SEASON", threshold: 10, value: 22, reached: true, voucherLabel: null },
    next: { id: 4, name: "Saisonheld", metric: "VISIT_DAYS", period: "SEASON", threshold: 30, value: 22, reached: false, voucherLabel: null },
  },
  vouchers: [
    // Läuft bald ab und steht deshalb vorn (die Reihenfolge kommt von `loadRider`).
    {
      id: 75, code: "GS-4C09D7E1", label: "1 Kaffee gratis", source: "Challenge November-Starts", state: "open",
      expiresAt: day("2026-12-17"), redeemedAt: null, award: null,
    },
    {
      id: 71, code: "GS-7F3A91C2", label: "10 % auf Leihmaterial", source: "Award Stammgast (2026)", state: "open",
      expiresAt: day("2026-12-31"), redeemedAt: null,
      award: { id: 3, name: "Stammgast", tier: "SILVER", metric: "VISIT_DAYS", threshold: 10, key: null, voucherShort: "10 %" },
    },
    {
      id: 64, code: "GS-11AA22BB", label: "1 Getränk gratis", source: "Challenge Sommer-Starts", state: "redeemed",
      expiresAt: null, redeemedAt: new Date("2026-08-14T12:00:00.000Z"), award: null,
    },
  ],
  awards: AWARDS,
  unlocks: [
    {
      awardId: 901, milestoneId: 3, name: "Stammgast", tier: "SILVER", metric: "VISIT_DAYS", threshold: 10, key: null,
      text: "10 Besuchstage in einer Saison.", voucherLabel: "10 % auf Leihmaterial", skillLabel: null, bonus: null, voucherId: 71,
    },
  ],
  startsTotal: 1240,
  seasons: 3,
  seasonsSince: 2024,
  today: {
    starts: 14,
    firstStartAt: new Date("2026-12-08T11:05:00.000Z"),
    lastStartAt: new Date("2026-12-08T13:10:00.000Z"),
    bestBefore: 12,
    waterTemp: 6.4,
  },
};

const CHALLENGES: RiderChallenge[] = [
  {
    id: 4, name: "Dezember-Starts", description: "Wer fährt im Dezember am meisten?", kind: "TOP_X", metric: "STARTS", condition: "",
    phase: "running", startDate: day("2026-12-01"), endDate: day("2026-12-31"), endTime: null, voucherLabel: "Tageskarte", skillLabel: null,
    value: 12, threshold: null, topCount: 3, won: false, rank: 9, participants: 17,
    top: [
      { rank: 1, name: "Anonym", value: 59, me: false },
      { rank: 2, name: "Wakequeen", value: 41, me: false },
      { rank: 3, name: "Lenny", value: 38, me: false },
      { rank: 4, name: "Anonym", value: 30, me: false },
      { rank: 5, name: "Kicker-Kalle", value: 24, me: false },
      { rank: 9, name: "Du", value: 12, me: true, apart: true },
    ],
    gap: 26,
    voting: null,
  },
  {
    id: 5, name: "Nikolaus-Foto", description: "Zeig dein bestes Foto mit Mütze.", kind: "PHOTO", metric: "STARTS", condition: "",
    phase: "running", startDate: day("2026-12-06"), endDate: day("2026-12-13"), endTime: "18:00", voucherLabel: "Hoodie", skillLabel: null,
    value: 0, threshold: null, topCount: 1, won: false, rank: null, participants: 0, top: [], gap: null,
    voting: {
      entries: [
        { id: 31, name: "Du", mine: true, votes: null, rank: null, winner: false, voted: false, hidden: false },
        { id: 32, name: "Anonym", mine: false, votes: null, rank: null, winner: false, voted: true, hidden: false },
      ],
      myEntry: { id: 31, hidden: false },
      options: [],
      totalVotes: 5,
      myVoted: true,
      showResults: false,
    },
  },
  {
    id: 6, name: "Welche Musik im Frühjahr?", description: null, kind: "POLL", metric: "STARTS", condition: "",
    phase: "ended", startDate: day("2026-11-20"), endDate: day("2026-11-30"), endTime: null, voucherLabel: null, skillLabel: null,
    value: 0, threshold: null, topCount: null, won: false, rank: null, participants: 0, top: [], gap: null,
    voting: {
      entries: [],
      myEntry: null,
      options: [
        { id: 1, label: "Indie", votes: 12, percent: 60, voted: true },
        { id: 2, label: "House", votes: 8, percent: 40, voted: false },
      ],
      totalVotes: 20,
      myVoted: true,
      showResults: true,
    },
  },
  {
    id: 7, name: "10 Besuchstage im Advent", description: null, kind: "TASK", metric: "VISIT_DAYS", condition: "10 Besuchstage vom 10. bis 24.12.", phase: "upcoming",
    startDate: day("2026-12-10"), endDate: day("2026-12-24"), endTime: null, voucherLabel: null, skillLabel: "Außendusche · 5×",
    value: 0, threshold: 10, topCount: null, won: false, rank: null, participants: 0, top: [], gap: null, voting: null,
  },
];

const HELP_URL = "mailto:hilfe@example.com?subject=Ride%20Pass";

const MEMBERS = [
  { profileId: 12, token: "token-mara-0123456789ab", name: "Mara", adult: true, hasLogin: true, customerId: 5 },
  { profileId: 13, token: "token-jonas-0123456789a", name: "Jonas", adult: false, hasLogin: false, customerId: 5 },
];

const HOME: NativeHomeInput = {
  token: "token-mara-0123456789ab",
  rider: RIDER,
  relation: "self",
  viewerToken: "token-mara-0123456789ab",
  members: MEMBERS,
  news: [{ id: 3, title: "Nikolausfahren am 6.12.", text: "Glühwein und Kinderpunsch am Steg.", validFrom: day("2026-12-01"), validTo: null }],
  offers: [{ id: 8, title: "Winter-Wetsuits −20 %", text: null, validFrom: null, validTo: day("2026-12-24") }],
  challenges: CHALLENGES,
  occupancy: { riders: 6, starts: 48, level: "medium", percent: 55, at: new Date("2026-12-08T13:25:00.000Z"), thresholds: { mediumFrom: 5, highFrom: 12 } },
  opening: { open: true, text: "Heute geöffnet 12–16 Uhr", note: null },
  beach: null,
  beachOpening: null,
  air: 4.4,
  water: 6.42,
  holiday: null,
  birthday: null,
  musicVote: {
    where: "Insel",
    options: [
      { key: "p1", kind: "PLAYLIST", name: "Chill", votes: 2 },
      { key: "s3", kind: "STREAM", name: "1LIVE", votes: 1 },
    ],
    myOption: "p1",
    canVote: true,
    playingOption: "p1",
    playingName: "Chill",
    holdUntil: null,
    holdBy: null,
    nextSwitchAt: "2026-12-08T13:45:00.000Z",
    voters: 3,
  },
  skills: [
    {
      id: 2, name: "Außendusche", description: "Warmes Wasser am Steg.", kind: "DEVICE", left: 7, expiresAt: day("2027-02-28"),
      source: "Award Saisonheld (2025)", runs: "5 Min.", block: null, blockText: null, options: [],
    },
  ],
  konto: null,
  now: NOW,
};

test("nativeHome: Startseite, Awards und Gutscheine in einer Antwort", () => {
  const home = nativeHome(HOME);
  assert.equal(home.version, NATIVE_API_VERSION);
  assert.equal(home.greeting, "Hi Mara");
  assert.equal(home.passName, "Ride Pass");
  assert.deepEqual(home.temps, { air: "4°", water: "6,4°" });
  assert.deepEqual(home.persons.map((p) => [p.name, p.self, p.current]), [["Ich", true, true], ["Jonas", false, false]]);
  assert.equal(home.viewingName, null);
  // Die laufende Challenge, die noch nicht gewonnen ist.
  assert.equal(home.challenge?.id, 4);
  assert.equal(home.awards.length, AWARDS.length);
  assert.deepEqual(home.awardsSummary.unlocked, 3);
  assert.deepEqual(home.earnedAwardIds, [3, 1, 7]);
  assert.equal(home.nextVoucherText, "");
  assert.equal(home.vouchers.length, 3);
  assert.equal(home.vouchers[0].code, "GS-4C09D7E1");
  assert.equal(home.vouchers[0].expiresSoon, true);
  assert.equal(home.vouchers[1].expiresSoon, false);
  assert.ok(home.vouchersSoonText);
  assert.equal(home.unlocks.length, 1);
  assert.equal(home.season.summary, "22 Besuchstage · 312 Starts · 3 Wochen in Serie");
  assert.equal(home.abo.kind, "active");
  assert.equal(home.occupancy?.label, "Gut besucht");
  matchesFixture("home", home);
});

test("nativeHome: Partner sieht keine Freischalt-Momente, Beach Pass keinen Lift", () => {
  const partner = nativeHome({ ...HOME, token: MEMBERS[1].token, relation: "view" });
  assert.deepEqual(partner.unlocks, []);
  assert.equal(partner.viewingName, "Jonas");
  assert.equal(partner.konto, null);

  const beach = nativeHome({
    ...HOME,
    rider: { ...RIDER, pass: "BEACH" },
    beach: {
      areaName: "Strandbad", entries: 40, estimated: 120, capacity: 600, level: "low", percent: 20, at: NOW,
      settings: { factor: 3, mediumFrom: 150, highFrom: 350 },
    },
    beachOpening: { open: false, text: "Öffnet am Sa um 10 Uhr", note: null, scheduleName: "Strandbad" },
  });
  assert.equal(beach.passName, "Beach Pass");
  assert.equal(beach.occupancy, null);
  assert.equal(beach.musicVote, null);
  assert.equal(beach.beach?.label, "Viel Platz");
  assert.equal(beach.beachOpening?.scheduleName, "Strandbad");
  matchesFixture("home-beach", beach);
});

test("nativeHome: Tagesgast ohne Abo und ohne Zählung", () => {
  const guest = nativeHome({
    ...HOME,
    members: [],
    rider: {
      ...RIDER, abo: null, dayGuest: true, enabled: false, today: null, awards: [], vouchers: [], unlocks: [], visitDays: 0, starts: 0,
      streakWeeks: 0, level: { current: null, next: null },
      calculator: { tickets: 6, spentCents: 16_800, aboName: "Ride Abo", aboCents: 39_900 },
    },
    challenges: [],
    skills: [],
    musicVote: null,
  });
  assert.equal(guest.abo.kind, "none");
  assert.equal(guest.today, null);
  assert.deepEqual(guest.persons, []);
  assert.equal(guest.calculator?.title, "Lohnt sich ein Abo für dich?");
  assert.equal(guest.notes.length, 2);
  assert.equal(guest.season.showRecap, false);
  matchesFixture("home-guest", guest);
});

test("nativeChallenges: Abstimmen nur selbst, Hochladen nicht für den Partner", () => {
  const own = nativeChallenges({ rider: RIDER, challenges: CHALLENGES, relation: "self", eligible: true, now: NOW });
  assert.equal(own.canVote, true);
  assert.equal(own.canUpload, true);
  assert.equal(own.anonymousHint, null);
  assert.deepEqual(own.challenges.map((c) => c.id), [4, 5, 6, 7]);
  matchesFixture("challenges", own);

  const parent = nativeChallenges({ rider: { ...RIDER, nickname: null }, challenges: CHALLENGES, relation: "manage", eligible: false, now: NOW });
  assert.equal(parent.canVote, false);
  assert.equal(parent.canUpload, true);
  assert.match(parent.noVoteText, /nur selbst/);
  assert.match(parent.anonymousHint ?? "", /Anonym/);
  // In der Familienansicht steht der Name statt „Du“.
  assert.equal(parent.challenges[0].ranking?.rows.find((r) => r.me)?.name, "Mara");

  const partner = nativeChallenges({ rider: RIDER, challenges: CHALLENGES, relation: "view", eligible: false, now: NOW });
  assert.equal(partner.canUpload, false);
});

test("nativeProfile: eigenes Profil, Kind und Partner", () => {
  const person = {
    firstName: "Mara", lastName: "Muster", birthDate: "1990-04-12", photoUrl: "/api/rider/token-mara-0123456789ab/person/photo?v=3",
    email: "mara@example.com", fromAbo: false, birthDateLocked: false,
  };
  const auth = { id: 12, passwordHash: "x", passkeyCount: 1, familyId: 3, familyAdult: true };
  const own = nativeProfile({
    token: MEMBERS[0].token, rider: RIDER, relation: "self", person, auth, members: MEMBERS, childOfFamily: false, helpUrl: HELP_URL, now: NOW,
  });
  assert.equal(own.person.editable, true);
  assert.equal(own.person.managed, false);
  assert.equal(own.kasseCode, true);
  assert.equal(own.canEditNickname, true);
  assert.deepEqual(own.security, { hasPassword: true, passkeys: 1 });
  assert.equal(own.family?.members.length, 2);
  // Jonas kommt aus Maras Kundenkonto: gehört dazu, weder entfernen noch verlassen.
  assert.deepEqual(own.family?.members.map((m) => [m.detail, m.removable]), [["Du", false], ["Aus deinem Kundenkonto, von dir verwaltet", false]]);
  assert.equal(own.family?.canLeave, false);
  assert.equal(own.family?.leaveNote, null);
  const mixed = nativeProfile({
    token: MEMBERS[0].token, rider: RIDER, relation: "self", person, auth, childOfFamily: false, helpUrl: HELP_URL, now: NOW,
    members: [
      ...MEMBERS,
      { profileId: 14, token: "token-timo-0123456789ab", name: "Timo", adult: true, hasLogin: true, customerId: 9 },
      { profileId: 15, token: "token-lea-0123456789abc", name: "Lea", adult: false, hasLogin: false, customerId: null },
    ],
  });
  assert.deepEqual(mixed.family?.members.slice(2).map((m) => [m.detail, m.removable]), [["Partner, eigener Zugang", false], ["Kind, ohne eigenen Zugang", true]]);
  assert.equal(mixed.family?.canLeave, true);
  assert.equal(mixed.family?.leaveNote, "Jonas kommt aus deinem Kundenkonto mit und bleibt bei dir.");
  assert.equal(own.abo?.pillText, "aktiv");
  matchesFixture("profile", own);

  const child = nativeProfile({
    token: MEMBERS[1].token, rider: { ...RIDER, firstName: "Jonas", nickname: null }, relation: "manage",
    person: { ...person, firstName: "Jonas", email: null }, auth: null, members: MEMBERS, childOfFamily: false, helpUrl: HELP_URL, now: NOW,
  });
  assert.equal(child.person.managed, true);
  assert.equal(child.subtitle, "Du verwaltest dieses Profil");
  assert.equal(child.security, null);
  assert.equal(child.kasseCode, false);

  const partner = nativeProfile({
    token: MEMBERS[1].token, rider: RIDER, relation: "view", person, auth: null, members: MEMBERS, childOfFamily: false, helpUrl: HELP_URL, now: NOW,
  });
  assert.equal(partner.person.editable, false);
  assert.equal(partner.canEditNickname, false);

  // Rechtliches und Hilfe stehen in jedem Profil, „App-Konto löschen“ nur im eigenen.
  assert.deepEqual(own.links.map((l) => l.id), ["help", "privacy", "imprint"]);
  assert.equal(own.links[0].url, HELP_URL);
  assert.equal(own.deleteAccount?.needsPassword, true);
  assert.ok(own.deleteAccount?.familyNote, "Erwachsene einer Familie lesen den Hinweis zu den Kindern");
  assert.equal(nativeProfile({
    token: MEMBERS[0].token, rider: RIDER, relation: "self", person, auth: { ...auth, passwordHash: null, familyId: null, familyAdult: false },
    members: [], childOfFamily: false, helpUrl: HELP_URL, now: NOW,
  }).deleteAccount?.familyNote, null);
  assert.equal(child.deleteAccount, null);
  assert.equal(partner.deleteAccount, null);
  assert.equal(child.links.length, 3);
});

test("nativeRecap: Saison in Zahlen", () => {
  const recap = nativeRecap({
    rider: RIDER,
    data: {
      year: 2026,
      recap: {
        visitDays: 22, starts: 312, streakWeeks: 5, bestMonth: { name: "Juli", visitDays: 7 }, bestWeekday: { name: "Samstag", visitDays: 9 },
        bestDay: { day: "2026-07-18", starts: 31 }, firstDay: "2026-03-28", lastDay: "2026-12-08",
      },
      aheadOf: 82,
      air: { avg: 19.4, min: 3, max: 31, days: 22 },
      water: { avg: 17.2, min: 6.4, max: 24.1, days: 20 },
      waterSensor: true,
    },
    otherDays: 18,
  });
  assert.equal(recap.number, "22");
  assert.equal(recap.unit, "Tage auf dem Wasser");
  assert.equal(recap.otherYear, 2025);
  assert.ok(recap.lines.some((l) => l.includes("82 %")));
  assert.ok(recap.stats.length >= 4);
  matchesFixture("recap", recap);
});

test("nativeTimes: Monatskalender und leerer Zustand", () => {
  const spec: ScheduleSpec = {
    name: "Lift",
    seasons: [
      {
        name: "Winter",
        startMmDd: "11-01",
        endMmDd: "02-28",
        sortOrder: 0,
        periods: [
          { weekday: 5, opensAt: "12:00", closesAt: "16:00" },
          { weekday: 6, opensAt: "12:00", closesAt: "16:00" },
        ],
      },
    ],
    exceptions: [{ date: "2026-12-24", closed: true, opensAt: null, closesAt: null, note: "Heiligabend" }],
  };
  const today = "2026-12-08";
  const month = calendarMonth(spec, "2026-12", today);
  const schedules = [{ id: 1, name: "Lift" }, { id: 4, name: "Shop" }];
  const times = nativeTimes({ schedules, schedule: schedules[0], month, today });
  assert.equal(times.scheduleName, "Lift");
  assert.equal(times.emptyText, null);
  assert.equal(times.month?.key, "2026-12");
  assert.equal(times.month!.days.length % 7, 0);
  assert.equal(times.month?.listTitle, "Lift · ab heute");
  matchesFixture("times", times);

  const empty = nativeTimes({ schedules: [], schedule: null, month: null, today });
  assert.equal(empty.month, null);
  assert.match(empty.emptyText ?? "", /keine Öffnungszeiten/);
});

test("nativeAccess: einrichten, anmelden, gehört schon zu einem Konto", () => {
  const greeting = { firstName: "Jonas", accountName: "Tuttenbrocksee", abo: { name: "Kids Abo", endDate: day("2027-02-28") } };
  const base = { token: "token-jonas-0123456789a", greeting, hasPassword: false, hasPasskey: false, maskedEmail: null, holder: null };

  const setup = nativeAccess({ ...base, access: "setup", aboText: "Dein Kids Abo läuft bis 28.02.2027." });
  assert.equal(setup.label, "Willkommen bei Tuttenbrocksee");
  assert.equal(setup.title, "Hallo Jonas");
  assert.match(setup.text, /^Dein Kids Abo läuft bis 28\.02\.2027\. Richte einmal deinen Zugang ein/);
  matchesFixture("access-setup", setup);

  assert.equal(nativeAccessWhose("held", "Jonas"), "Jonas’");
  assert.equal(nativeAccessWhose("held", "Lisa"), "Lisas");
  assert.equal(nativeAccessWhose("setup", "Lisa"), "Dein");
  const held = nativeAccess({
    ...base, access: "held", aboText: "Jonas’ Kids Abo läuft bis 28.02.2027.", holder: { token: "token-mara-0123456789ab", name: "Mara" },
  });
  assert.equal(held.title, "Jonas ist schon dabei");
  assert.equal(held.holder?.name, "Mara");
  assert.match(held.text, /Konto von Mara/);

  const login = nativeAccess({
    ...base, access: "login", greeting: null, aboText: null, hasPassword: true, hasPasskey: true, maskedEmail: "m•••@example.com",
    holder: { token: "x", name: "y" },
  });
  assert.equal(login.title, "Anmelden");
  assert.equal(login.text, "");
  assert.equal(login.holder, null);
  matchesFixture("access-login", login);
});

test("nativeMailChoice: Personen des Kundenkontos oder Abos zur Adresse", () => {
  const persons = nativeMailChoice({
    email: "mara@example.com",
    persons: [
      { id: 5, firstName: "Mara", lastName: "Muster", birthDate: day("1990-04-12"), abos: ["Ride Abo"] },
      { id: 6, firstName: "Jonas", lastName: "Muster", birthDate: day("2015-12-09"), abos: [] },
    ],
    guess: 5,
    abos: [],
    now: NOW,
  });
  assert.equal(persons.kind, "persons");
  assert.deepEqual(persons.persons.map((p) => p.detail), ["Ride Abo · 36 Jahre", "kein laufendes Abo · 10 Jahre"]);
  assert.equal(persons.noneLabel, "Ich fahre selbst nicht");
  matchesFixture("mail-persons", persons);

  const abos = nativeMailChoice({
    email: "mara@example.com",
    persons: [],
    guess: null,
    abos: [
      { ticketId: 698, holder: "Mara Muster", aboName: "Ride Abo", endDate: day("2027-02-28") },
      { ticketId: 512, holder: "Mara Muster", aboName: "Ride Abo", endDate: day("2026-02-28") },
      { ticketId: 700, holder: "Jonas Muster", aboName: "Kids Abo", endDate: null },
    ],
    now: NOW,
  });
  assert.equal(abos.kind, "abos");
  assert.deepEqual(abos.abos.map((a) => [a.runtime, a.expired]), [["bis 28.02.2027", false], ["abgelaufen am 28.02.2026", true], ["ohne Enddatum", false]]);
  assert.match(abos.hint ?? "", /Kinder/);
  matchesFixture("mail-abos", abos);
});

test("apple-app-site-association: nur mit gültiger App-Kennung", () => {
  assert.deepEqual(iosAppIds({}), []);
  assert.deepEqual(iosAppIds({ IOS_APP_IDS: "kaputt, ABCDE12345.de.beispiel.ridepass ,ABCDE12345.de.beispiel.ridepass" }), ["ABCDE12345.de.beispiel.ridepass"]);
  assert.equal(appleAppSiteAssociation([]), null);
  const aasa = appleAppSiteAssociation(["ABCDE12345.de.beispiel.ridepass"])!;
  assert.deepEqual(aasa.webcredentials.apps, ["ABCDE12345.de.beispiel.ridepass"]);
  const components = aasa.applinks.details[0].components;
  // Die Ausnahme (Familien-Einladung) muss vor der Regel stehen: Apple nimmt den ersten Treffer.
  assert.equal(components[0].exclude, true);
  assert.deepEqual(components.filter((c) => !c.exclude).map((c) => c["/"]), ["/app/mail/*", "/beach/mail/*"]);
});
