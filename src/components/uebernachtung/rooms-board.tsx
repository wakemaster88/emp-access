"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BedDouble, ChevronRight, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmStep } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { IconChip } from "@/components/ui/icon-chip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { SectionHeading } from "@/components/ui/section-heading";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  centsToInput,
  formatCents,
  formatYmd,
  parseEuroInput,
  type RoomRow,
} from "@/lib/lodging-rules";
import { DIALOG_FIELD, EuroField } from "./euro-field";

/** Belegung eines Zimmers heute, vom Server berechnet. */
export interface RoomOccupancy {
  /** Wer heute Nacht im Zimmer ist (Namen), leer = frei. */
  guests: string[];
  /** Belegt bis (letzter Tag) bzw. null = unbefristet; nur wenn belegt. */
  until: string | null;
  /** Nächste Anreise ab morgen, wenn frei. */
  next: string | null;
}

const FIELD = DIALOG_FIELD;

function roomFacts(r: RoomRow): string {
  const parts = [
    r.beds === 1 ? "1 Schlafplatz" : `${r.beds} Schlafplätze`,
    r.shared ? "Betten einzeln" : null,
    r.sizeSqm ? `${String(r.sizeSqm).replace(".", ",")} m²` : null,
    r.nightlyPriceCents != null ? `${formatCents(r.nightlyPriceCents)} je Nacht` : null,
    r.monthlyRentCents != null ? `${formatCents(r.monthlyRentCents)} im Monat` : null,
  ];
  return parts.filter(Boolean).join(" · ");
}

function occupancyBadge(room: RoomRow, occ: RoomOccupancy | undefined) {
  if (!room.active) return <Badge variant="neutral">Inaktiv</Badge>;
  if (occ && occ.guests.length > 0) {
    return <Badge variant="warning">{occ.until ? `Belegt bis ${formatYmd(occ.until, { year: false })}` : "Dauerhaft belegt"}</Badge>;
  }
  return <Badge variant="success">Frei</Badge>;
}

/** Zimmerliste mit Belegung heute; Anlegen und Bearbeiten nur für die Verwaltung. */
export function RoomsBoard({
  rooms,
  occupancy,
  isAdmin,
}: {
  rooms: RoomRow[];
  occupancy: Record<number, RoomOccupancy>;
  isAdmin: boolean;
}) {
  const [editing, setEditing] = useState<RoomRow | null>(null);
  const [creating, setCreating] = useState(false);
  const activeCount = rooms.filter((r) => r.active).length;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Zimmer&nbsp;({activeCount})</CardTitle>
        <CardDescription>
          Preise sind Vorschläge für neue Übernachtungen. Lage und Ausstattung stehen im Mietvertrag.
        </CardDescription>
        {isAdmin && (
          <CardAction>
            <Button type="button" onClick={() => setCreating(true)} className="max-sm:h-11" aria-label="Zimmer anlegen">
              <Plus />
              <span>
                Zimmer<span className="max-sm:sr-only"> anlegen</span>
              </span>
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-2">
        {rooms.length === 0 && (
          <EmptyState
            icon={BedDouble}
            title="Noch keine Zimmer angelegt."
            description={isAdmin ? "Lege das erste Zimmer an, dann kannst du Übernachtungen darauf buchen." : "Zimmer legt die Verwaltung an."}
            compact
          />
        )}
        {rooms.map((r) => {
          const occ = occupancy[r.id];
          const body = (
            <>
              <IconChip icon={BedDouble} tone="primary" active={r.active && !!occ?.guests.length} className={r.active ? undefined : "opacity-60"} />
              <div className="min-w-0 flex-1 text-left">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-medium text-foreground">{r.name}</span>
                  {occupancyBadge(r, occ)}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{roomFacts(r)}</p>
                {occ && occ.guests.length > 0 && (
                  <p className="mt-0.5 text-xs text-muted-foreground">Heute: {occ.guests.join(", ")}</p>
                )}
                {occ && occ.guests.length === 0 && occ.next && r.active && (
                  <p className="mt-0.5 text-xs text-muted-foreground">Nächste Anreise {formatYmd(occ.next, { weekday: true, year: false })}</p>
                )}
              </div>
              {isAdmin && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
            </>
          );
          return isAdmin ? (
            <button
              key={r.id}
              type="button"
              onClick={() => setEditing(r)}
              className="glass-tile press flex w-full min-h-11 items-center gap-3 px-3 py-2.5 hover:bg-glass-strong focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              aria-label={`${r.name} bearbeiten`}
            >
              {body}
            </button>
          ) : (
            <div key={r.id} className="glass-tile flex items-center gap-3 px-3 py-2.5">
              {body}
            </div>
          );
        })}
      </CardContent>
      {isAdmin && (
        <RoomDialog
          room={editing}
          open={creating || editing !== null}
          onClose={() => {
            setEditing(null);
            setCreating(false);
          }}
          nextSortOrder={rooms.length}
        />
      )}
    </Card>
  );
}

interface RoomForm {
  name: string;
  address: string;
  equipment: string;
  beds: string;
  shared: boolean;
  sizeSqm: string;
  nightly: string;
  rent: string;
  utilities: string;
  deposit: string;
  active: boolean;
  notes: string;
  sortOrder: string;
}

function roomForm(r: RoomRow | null, nextSortOrder: number): RoomForm {
  return {
    name: r?.name ?? "",
    address: r?.address ?? "",
    equipment: r?.equipment ?? "",
    beds: String(r?.beds ?? 1),
    shared: r?.shared ?? false,
    sizeSqm: r?.sizeSqm != null ? String(r.sizeSqm).replace(".", ",") : "",
    nightly: centsToInput(r?.nightlyPriceCents),
    rent: centsToInput(r?.monthlyRentCents),
    utilities: centsToInput(r?.utilitiesCents),
    deposit: centsToInput(r?.depositCents),
    active: r?.active ?? true,
    notes: r?.notes ?? "",
    sortOrder: String(r?.sortOrder ?? nextSortOrder),
  };
}

function RoomDialog({
  room,
  open,
  onClose,
  nextSortOrder,
}: {
  room: RoomRow | null;
  open: boolean;
  onClose: () => void;
  nextSortOrder: number;
}) {
  const router = useRouter();
  const isNew = !room;
  const [form, setForm] = useState<RoomForm>(() => roomForm(room, nextSortOrder));
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Beim Öffnen neu befüllen (während des Renderns statt im Effekt).
  const openKey = open ? String(room?.id ?? "neu") : null;
  const [lastOpenKey, setLastOpenKey] = useState<string | null>(openKey);
  if (openKey !== lastOpenKey) {
    setLastOpenKey(openKey);
    if (openKey) {
      setForm(roomForm(room, nextSortOrder));
      setError(null);
      setConfirmDelete(false);
    }
  }

  const set = <K extends keyof RoomForm>(key: K, value: RoomForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function save() {
    setError(null);
    const euro: Record<string, number | null> = {};
    for (const [key, target, label] of [
      ["nightly", "nightlyPriceCents", "Preis je Nacht"],
      ["rent", "monthlyRentCents", "Miete"],
      ["utilities", "utilitiesCents", "Nebenkosten"],
      ["deposit", "depositCents", "Kaution"],
    ] as const) {
      const v = parseEuroInput(form[key]);
      if (v === undefined) {
        setError(`${label}: Betrag ungültig, z. B. 45,00`);
        return;
      }
      euro[target] = v;
    }
    const size = form.sizeSqm.trim() ? Number(form.sizeSqm.replace(",", ".")) : null;
    if (size !== null && !Number.isFinite(size)) {
      setError("Größe: Zahl in m², z. B. 18,5");
      return;
    }
    const payload = {
      name: form.name,
      address: form.address,
      equipment: form.equipment,
      beds: Number.parseInt(form.beds, 10) || 0,
      shared: form.shared,
      sizeSqm: size,
      ...euro,
      active: form.active,
      notes: form.notes,
      sortOrder: Number.parseInt(form.sortOrder, 10) || 0,
    };
    setSaving(true);
    try {
      const res = await fetch(isNew ? "/api/uebernachtung/rooms" : `/api/uebernachtung/rooms/${room!.id}`, {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? `Speichern hat nicht geklappt (${res.status}).`);
        return;
      }
      router.refresh();
      onClose();
    } catch {
      setError("Keine Verbindung. Bitte erneut versuchen.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!room) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/uebernachtung/rooms/${room.id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? `Löschen hat nicht geklappt (${res.status}).`);
        setConfirmDelete(false);
        return;
      }
      router.refresh();
      onClose();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isNew ? "Zimmer anlegen" : `${room!.name} bearbeiten`}</DialogTitle>
          <DialogDescription>Lage und Ausstattung erscheinen im Mietvertrag.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <section className="space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="col-span-2 space-y-1.5 sm:col-span-4">
                <Label htmlFor="rm-name">Name *</Label>
                <Input id="rm-name" value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={80} placeholder="z. B. Zimmer 1 oder Apartment Seeblick" className={FIELD} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rm-beds">Schlafplätze *</Label>
                <Input id="rm-beds" type="number" inputMode="numeric" min={1} max={50} value={form.beds} onChange={(e) => set("beds", e.target.value)} className={FIELD} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rm-size">Größe m²</Label>
                <Input id="rm-size" inputMode="decimal" value={form.sizeSqm} onChange={(e) => set("sizeSqm", e.target.value)} placeholder="18" className={FIELD} />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="rm-sort">Reihenfolge</Label>
                <Input id="rm-sort" type="number" inputMode="numeric" min={0} value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} className={FIELD} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rm-address">Lage oder Anschrift</Label>
              <Textarea id="rm-address" value={form.address} onChange={(e) => set("address", e.target.value)} rows={2} maxLength={300} placeholder="z. B. Haupthaus, 1. OG – leer: Anschrift des Vermieters" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rm-equipment">Ausstattung</Label>
              <Textarea id="rm-equipment" value={form.equipment} onChange={(e) => set("equipment", e.target.value)} rows={2} maxLength={1000} placeholder="z. B. Bett 140 cm, Schrank, Schreibtisch, Dusche/WC, WLAN" />
            </div>
          </section>

          <section className="space-y-3">
            <SectionHeading title="Preisvorschläge" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <EuroField id="rm-nightly" label="Je Nacht" value={form.nightly} onChange={(v) => set("nightly", v)} />
              <EuroField id="rm-rent" label="Miete im Monat" value={form.rent} onChange={(v) => set("rent", v)} />
              <EuroField id="rm-utilities" label="Nebenkosten" value={form.utilities} onChange={(v) => set("utilities", v)} />
              <EuroField id="rm-deposit" label="Kaution" value={form.deposit} onChange={(v) => set("deposit", v)} />
            </div>
          </section>

          <section className="space-y-2">
            <SwitchRow
              id="rm-shared"
              label="Betten einzeln vergeben"
              hint="Mehrbettzimmer: mehrere Übernachtungen zugleich, solange die Schlafplätze reichen."
              checked={form.shared}
              onChange={(v) => set("shared", v)}
            />
            <SwitchRow
              id="rm-active"
              label="Aktiv"
              hint="Inaktive Zimmer lassen sich nicht neu belegen; bestehende Übernachtungen bleiben."
              checked={form.active}
              onChange={(v) => set("active", v)}
            />
          </section>

          <div className="space-y-1.5">
            <Label htmlFor="rm-notes">Interne Notiz</Label>
            <Textarea id="rm-notes" value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={2} maxLength={1000} />
          </div>

          {error && <Notice tone="danger" title={error} />}

          {confirmDelete ? (
            <ConfirmStep
              title={`${room?.name ?? "Zimmer"} löschen?`}
              description="Geht nur, solange es keine Übernachtungen darauf gibt."
              pending={deleting}
              onConfirm={remove}
              onCancel={() => setConfirmDelete(false)}
            />
          ) : (
            <DialogFooter
              className="pt-1"
              start={
                !isNew ? (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setConfirmDelete(true)}
                    disabled={saving || deleting}
                    className="h-11 gap-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive sm:h-9"
                  >
                    <Trash2 /> Löschen
                  </Button>
                ) : null
              }
            >
              <Button type="button" variant="outline" onClick={onClose} disabled={saving} className="h-11 sm:h-9">
                Abbrechen
              </Button>
              <Button type="button" onClick={save} disabled={saving || deleting} className="h-11 gap-1.5 sm:h-9">
                {saving ? <Loader2 className="animate-spin" /> : <Save />}
                Speichern
              </Button>
            </DialogFooter>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SwitchRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="glass-tile flex min-h-11 items-center gap-3 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <Label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
        </Label>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
