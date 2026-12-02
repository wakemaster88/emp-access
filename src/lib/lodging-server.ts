import { NextResponse } from "next/server";
import { getSessionWithDb, isTenantAdminRole } from "@/lib/api-auth";
import type { TenantDb } from "@/lib/prisma";
import {
  contractNumber,
  dateToYmd,
  findConflicts,
  formatRange,
  isStayKind,
  ymdToDate,
  type RoomRow,
  type StayInput,
  type StayKind,
  type StayRow,
} from "@/lib/lodging-rules";
import type { ContractLandlord, ContractRoom, ContractStay } from "@/lib/lodging-contract-text";

/**
 * Sitzung für die Endpunkte unter /api/uebernachtung. Übernachtungen anlegen
 * und ändern darf jedes Team-Konto; Zimmer, Einstellungen und Löschen nur die
 * Verwaltung (`requireAdmin`). Der Super-Admin hat kein eigenes Konto.
 */
export async function lodgingSession(options: { requireAdmin?: boolean } = {}): Promise<
  { error: NextResponse } | { db: TenantDb; accountId: number; userName: string; isAdmin: boolean }
> {
  const s = await getSessionWithDb(options);
  if ("error" in s) return { error: s.error! };
  if (s.isSuperAdmin || !s.accountId) {
    return { error: NextResponse.json({ error: "Nur innerhalb eines Kontos möglich" }, { status: 403 }) };
  }
  return {
    db: s.db,
    accountId: s.accountId,
    userName: (s.session.user.name || s.session.user.email || "Unbekannt").slice(0, 120),
    isAdmin: isTenantAdminRole(s.session.user.role),
  };
}

export function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function jsonError(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

// ─── Zeilen für die Oberfläche ──────────────────────────────────────────────

type DbRoom = {
  id: number;
  name: string;
  address: string | null;
  equipment: string | null;
  beds: number;
  shared: boolean;
  sizeSqm: number | null;
  nightlyPriceCents: number | null;
  monthlyRentCents: number | null;
  utilitiesCents: number | null;
  depositCents: number | null;
  active: boolean;
  notes: string | null;
  sortOrder: number;
};

type DbStay = {
  id: number;
  roomId: number;
  kind: string;
  status: string;
  firstName: string;
  lastName: string;
  birthDate: Date | null;
  street: string | null;
  zip: string | null;
  city: string | null;
  country: string | null;
  email: string | null;
  phone: string | null;
  persons: number;
  startDate: Date;
  endDate: Date | null;
  nightlyPriceCents: number | null;
  cleaningFeeCents: number | null;
  monthlyRentCents: number | null;
  utilitiesCents: number | null;
  depositCents: number | null;
  terms: string | null;
  notes: string | null;
};

export function serializeRoom(room: DbRoom, stayCount = 0): RoomRow {
  return {
    id: room.id,
    name: room.name,
    address: room.address,
    equipment: room.equipment,
    beds: room.beds,
    shared: room.shared,
    sizeSqm: room.sizeSqm,
    nightlyPriceCents: room.nightlyPriceCents,
    monthlyRentCents: room.monthlyRentCents,
    utilitiesCents: room.utilitiesCents,
    depositCents: room.depositCents,
    active: room.active,
    notes: room.notes,
    sortOrder: room.sortOrder,
    stayCount,
  };
}

export function serializeStay(stay: DbStay, roomName: string): StayRow {
  const kind: StayKind = isStayKind(stay.kind) ? stay.kind : "SHORT";
  const startDate = dateToYmd(stay.startDate);
  return {
    id: stay.id,
    roomId: stay.roomId,
    roomName,
    kind,
    status: stay.status === "CANCELLED" ? "CANCELLED" : "CONFIRMED",
    firstName: stay.firstName,
    lastName: stay.lastName,
    birthDate: stay.birthDate ? dateToYmd(stay.birthDate) : null,
    street: stay.street,
    zip: stay.zip,
    city: stay.city,
    country: stay.country,
    email: stay.email,
    phone: stay.phone,
    persons: stay.persons,
    startDate,
    endDate: stay.endDate ? dateToYmd(stay.endDate) : null,
    nightlyPriceCents: stay.nightlyPriceCents,
    cleaningFeeCents: stay.cleaningFeeCents,
    monthlyRentCents: stay.monthlyRentCents,
    utilitiesCents: stay.utilitiesCents,
    depositCents: stay.depositCents,
    terms: stay.terms,
    notes: stay.notes,
    contractNumber: contractNumber({ id: stay.id, kind, startDate }),
  };
}

/** Felder für Prisma: Kalendertage als Date 00:00 UTC (`@db.Date`). */
export function stayData(d: StayInput) {
  return {
    ...d,
    birthDate: d.birthDate ? ymdToDate(d.birthDate) : null,
    startDate: ymdToDate(d.startDate),
    endDate: d.endDate ? ymdToDate(d.endDate) : null,
  };
}

// ─── Belegung prüfen ────────────────────────────────────────────────────────

/**
 * Meldung, wenn die Übernachtung nicht ins Zimmer passt, sonst null.
 * Stornierte Übernachtungen belegen nichts.
 */
export async function roomConflictMessage(
  db: TenantDb,
  accountId: number,
  room: { id: number; name: string; beds: number; shared: boolean },
  stay: { id: number; kind: StayKind; startDate: string; endDate: string | null; persons: number },
): Promise<string | null> {
  if (stay.persons > room.beds) {
    return `${room.name} hat nur ${room.beds === 1 ? "einen Schlafplatz" : `${room.beds} Schlafplätze`}.`;
  }
  const others = await db.lodgingStay.findMany({
    where: { accountId, roomId: room.id, status: "CONFIRMED", id: { not: stay.id } },
    select: { id: true, kind: true, startDate: true, endDate: true, persons: true, firstName: true, lastName: true },
  });
  const occupying = others.map((o) => ({
    id: o.id,
    kind: (isStayKind(o.kind) ? o.kind : "SHORT") as StayKind,
    startDate: dateToYmd(o.startDate),
    endDate: o.endDate ? dateToYmd(o.endDate) : null,
    persons: o.persons,
  }));
  const conflicts = findConflicts(stay, room, occupying);
  if (conflicts.length === 0) return null;
  const first = conflicts[0];
  const who = others.find((o) => o.id === first.id);
  const name = who ? `${who.firstName} ${who.lastName}` : "eine andere Übernachtung";
  const more = conflicts.length > 1 ? ` und ${conflicts.length - 1} weitere` : "";
  return `${room.name} ist in diesem Zeitraum belegt: ${name} (${formatRange(first.startDate, first.endDate)})${more}.`;
}

// ─── Vertrag ────────────────────────────────────────────────────────────────

export interface LandlordContext {
  byKind: Record<StayKind, ContractLandlord>;
  /** Unterschrift des Vermieters (PNG-Data-URL) für Verträge per Link. */
  signature: string | null;
}

/** Vermieterangaben für beide Vertragsarten mit einer Abfrage. */
export async function loadLandlords(db: TenantDb, accountId: number): Promise<LandlordContext> {
  const [settings, account] = await Promise.all([
    db.lodgingSettings.findFirst({ where: { accountId } }),
    db.account.findFirst({ where: { id: accountId }, select: { name: true } }),
  ]);
  const base = (kind: StayKind): ContractLandlord => ({
    name: settings?.landlordName?.trim() || account?.name || "Vermieter",
    address: settings?.landlordAddress ?? null,
    representative: settings?.landlordRepresentative ?? null,
    contact: settings?.landlordContact ?? null,
    bankAccount: settings?.bankAccount ?? null,
    checkInTime: settings?.checkInTime ?? null,
    checkOutTime: settings?.checkOutTime ?? null,
    contractText: (kind === "SHORT" ? settings?.shortContractText : settings?.longContractText) ?? null,
    houseRules: settings?.houseRules ?? null,
  });
  return { byKind: { SHORT: base("SHORT"), LONG: base("LONG") }, signature: settings?.landlordSignature ?? null };
}

export async function loadLandlord(db: TenantDb, accountId: number, kind: StayKind): Promise<ContractLandlord> {
  return (await loadLandlords(db, accountId)).byKind[kind];
}

export function contractRoom(room: DbRoom): ContractRoom {
  return { name: room.name, address: room.address, equipment: room.equipment, beds: room.beds, sizeSqm: room.sizeSqm };
}

export function contractStay(row: StayRow): ContractStay {
  return {
    id: row.id,
    kind: row.kind,
    firstName: row.firstName,
    lastName: row.lastName,
    birthDate: row.birthDate,
    street: row.street,
    zip: row.zip,
    city: row.city,
    country: row.country,
    email: row.email,
    phone: row.phone,
    persons: row.persons,
    startDate: row.startDate,
    endDate: row.endDate,
    nightlyPriceCents: row.nightlyPriceCents,
    cleaningFeeCents: row.cleaningFeeCents,
    monthlyRentCents: row.monthlyRentCents,
    utilitiesCents: row.utilitiesCents,
    depositCents: row.depositCents,
    terms: row.terms,
  };
}
