"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, ExternalLink, FileText, Loader2, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmStep } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { IconChip } from "@/components/ui/icon-chip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Notice } from "@/components/ui/notice";
import { SectionHeading } from "@/components/ui/section-heading";
import { Segmented } from "@/components/ui/segmented";
import { Textarea } from "@/components/ui/textarea";
import {
  STAY_KIND_LABEL,
  STAY_PARTY_LABEL,
  addDays,
  centsToInput,
  formatCents,
  isYmd,
  longStayMonthly,
  nightsBetween,
  nightsLabel,
  parseEuroInput,
  shortStayTotal,
  type RoomRow,
  type StayKind,
  type StayRow,
} from "@/lib/lodging-rules";
import { DIALOG_FIELD, EuroField } from "./euro-field";

interface Form {
  kind: StayKind;
  roomId: string;
  startDate: string;
  endDate: string;
  persons: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  street: string;
  zip: string;
  city: string;
  country: string;
  email: string;
  phone: string;
  nightly: string;
  cleaning: string;
  rent: string;
  utilities: string;
  deposit: string;
  terms: string;
  notes: string;
  cancelled: boolean;
}

function pricesFromRoom(room: RoomRow | undefined, kind: StayKind): Pick<Form, "nightly" | "cleaning" | "rent" | "utilities" | "deposit"> {
  return {
    nightly: kind === "SHORT" ? centsToInput(room?.nightlyPriceCents) : "",
    cleaning: "",
    rent: kind === "LONG" ? centsToInput(room?.monthlyRentCents) : "",
    utilities: kind === "LONG" ? centsToInput(room?.utilitiesCents) : "",
    deposit: centsToInput(room?.depositCents),
  };
}

function emptyForm(kind: StayKind, rooms: RoomRow[], today: string): Form {
  const room = rooms.find((r) => r.active);
  return {
    kind,
    roomId: room ? String(room.id) : "",
    startDate: today,
    endDate: kind === "SHORT" ? addDays(today, 1) : "",
    persons: "1",
    firstName: "",
    lastName: "",
    birthDate: "",
    street: "",
    zip: "",
    city: "",
    country: "",
    email: "",
    phone: "",
    ...pricesFromRoom(room, kind),
    terms: "",
    notes: "",
    cancelled: false,
  };
}

function formFromStay(s: StayRow): Form {
  return {
    kind: s.kind,
    roomId: String(s.roomId),
    startDate: s.startDate,
    endDate: s.endDate ?? "",
    persons: String(s.persons),
    firstName: s.firstName,
    lastName: s.lastName,
    birthDate: s.birthDate ?? "",
    street: s.street ?? "",
    zip: s.zip ?? "",
    city: s.city ?? "",
    country: s.country ?? "",
    email: s.email ?? "",
    phone: s.phone ?? "",
    nightly: centsToInput(s.nightlyPriceCents),
    cleaning: centsToInput(s.cleaningFeeCents),
    rent: centsToInput(s.monthlyRentCents),
    utilities: centsToInput(s.utilitiesCents),
    deposit: centsToInput(s.depositCents),
    terms: s.terms ?? "",
    notes: s.notes ?? "",
    cancelled: s.status === "CANCELLED",
  };
}

const FIELD = DIALOG_FIELD;

/**
 * Einzel- oder Dauerübernachtung anlegen und bearbeiten. Nach dem Anlegen
 * bleibt der Dialog offen und bietet den Vertrag gleich zum Drucken an.
 */
export function StayDialog({
  stay,
  open,
  onClose,
  rooms,
  today,
  isAdmin,
  initialKind = "SHORT",
}: {
  stay: StayRow | null;
  open: boolean;
  onClose: () => void;
  rooms: RoomRow[];
  today: string;
  isAdmin: boolean;
  initialKind?: StayKind;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState<StayRow | null>(stay);
  const [form, setForm] = useState<Form>(() => (stay ? formFromStay(stay) : emptyForm(initialKind, rooms, today)));
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justCreated, setJustCreated] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  // Beim Öffnen neu befüllen (während des Renderns statt im Effekt), nicht
  // nach jedem router.refresh().
  const openKey = open ? `${stay?.id ?? "neu"}-${initialKind}` : null;
  const [lastOpenKey, setLastOpenKey] = useState<string | null>(openKey);
  if (openKey !== lastOpenKey) {
    setLastOpenKey(openKey);
    if (openKey) {
      setCurrent(stay);
      setForm(stay ? formFromStay(stay) : emptyForm(initialKind, rooms, today));
      setError(null);
      setConfirmDelete(false);
      setJustCreated(false);
    }
  }

  const isNew = !current;
  const party = STAY_PARTY_LABEL[form.kind];
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  // Neue Übernachtung: nur aktive Zimmer. Beim Bearbeiten bleibt das bisherige stehen.
  const roomOptions = rooms.filter((r) => r.active || String(r.id) === form.roomId);

  function changeKind(kind: StayKind) {
    const room = rooms.find((r) => String(r.id) === form.roomId);
    setForm((f) => ({
      ...f,
      kind,
      endDate: kind === "SHORT" ? (f.endDate && f.endDate > f.startDate ? f.endDate : addDays(f.startDate, 1)) : "",
      ...pricesFromRoom(room, kind),
    }));
  }

  function changeRoom(roomId: string) {
    const room = rooms.find((r) => String(r.id) === roomId);
    setForm((f) => ({ ...f, roomId, ...(isNew ? pricesFromRoom(room, f.kind) : {}) }));
  }

  function changeStart(value: string) {
    setForm((f) => {
      // Einzel: Abreise rückt mit, wenn sie sonst vor der Anreise läge.
      const endDate = f.kind === "SHORT" && isYmd(value) && (!f.endDate || f.endDate <= value) ? addDays(value, 1) : f.endDate;
      return { ...f, startDate: value, endDate };
    });
  }

  const money = useMemo(() => {
    const val = (s: string) => parseEuroInput(s) ?? null;
    return {
      kind: form.kind,
      startDate: form.startDate,
      endDate: form.endDate || null,
      nightlyPriceCents: val(form.nightly),
      cleaningFeeCents: val(form.cleaning),
      monthlyRentCents: val(form.rent),
      utilitiesCents: val(form.utilities),
    };
  }, [form]);

  const summary = useMemo(() => {
    if (form.kind === "SHORT") {
      if (!isYmd(form.startDate) || !isYmd(form.endDate) || form.endDate <= form.startDate) return null;
      const nights = nightsBetween(form.startDate, form.endDate);
      const total = shortStayTotal(money);
      return `${nightsLabel(nights)}${total != null ? ` · Gesamtpreis ${formatCents(total)}` : ""}`;
    }
    const monthly = longStayMonthly(money);
    return monthly != null ? `Gesamtmiete ${formatCents(monthly)} im Monat` : null;
  }, [form, money]);

  async function save() {
    setError(null);
    const euro: Record<string, number | null> = {};
    const fields: [keyof Form, string, string][] =
      form.kind === "SHORT"
        ? [["nightly", "nightlyPriceCents", "Preis je Nacht"], ["cleaning", "cleaningFeeCents", "Endreinigung"], ["deposit", "depositCents", "Kaution"]]
        : [["rent", "monthlyRentCents", "Miete"], ["utilities", "utilitiesCents", "Nebenkosten"], ["deposit", "depositCents", "Kaution"]];
    for (const [key, target, label] of fields) {
      const v = parseEuroInput(String(form[key]));
      if (v === undefined) {
        setError(`${label}: Betrag ungültig, z. B. 45,00`);
        return;
      }
      euro[target] = v;
    }
    const persons = Number.parseInt(form.persons, 10);
    const payload = {
      roomId: Number(form.roomId),
      kind: form.kind,
      status: form.cancelled ? "CANCELLED" : "CONFIRMED",
      firstName: form.firstName,
      lastName: form.lastName,
      birthDate: form.birthDate || null,
      street: form.street,
      zip: form.zip,
      city: form.city,
      country: form.country,
      email: form.email,
      phone: form.phone,
      persons: Number.isFinite(persons) ? persons : 0,
      startDate: form.startDate,
      endDate: form.endDate || null,
      ...euro,
      terms: form.terms,
      notes: form.notes,
    };
    setSaving(true);
    try {
      const res = await fetch(isNew ? "/api/uebernachtung/stays" : `/api/uebernachtung/stays/${current!.id}`, {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; stay?: StayRow };
      if (!res.ok || !data.stay) {
        setError(data.error ?? `Speichern hat nicht geklappt (${res.status}).`);
        return;
      }
      router.refresh();
      if (isNew) {
        // Gleich weiter zum Vertrag: der Dialog wird zur Ansicht der neuen Übernachtung.
        setCurrent(data.stay);
        setForm(formFromStay(data.stay));
        setJustCreated(true);
        // Nach oben, wo jetzt der Vertrag steht.
        requestAnimationFrame(() => topRef.current?.closest('[data-slot="dialog-content"]')?.scrollTo({ top: 0, behavior: "smooth" }));
        return;
      }
      onClose();
    } catch {
      setError("Keine Verbindung. Bitte erneut versuchen.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!current) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/uebernachtung/stays/${current.id}`, { method: "DELETE" });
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

  const contractUrl = current ? `/api/uebernachtung/stays/${current.id}/contract` : null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {isNew ? `${STAY_KIND_LABEL[form.kind]} anlegen` : `${STAY_KIND_LABEL[form.kind]} · ${current!.firstName} ${current!.lastName}`}
          </DialogTitle>
          <DialogDescription>
            {isNew
              ? "Aus diesen Angaben entsteht der passende Mietvertrag als PDF."
              : `Vertrag ${current!.contractNumber}. Änderungen gelten auch für den Vertrag.`}
          </DialogDescription>
        </DialogHeader>

        <div ref={topRef} className="space-y-5">
          {justCreated && <Notice tone="success" compact title="Gespeichert. Der Mietvertrag ist bereit zum Drucken." />}

          {contractUrl && (
            <div className="glass-tile flex flex-wrap items-center gap-3 px-3 py-2.5">
              <IconChip icon={FileText} tone="primary" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">Mietvertrag {current!.contractNumber}</p>
                <p className="text-xs text-muted-foreground">PDF aus dem gespeicherten Stand</p>
              </div>
              <div className="flex gap-2 max-sm:w-full">
                <Button asChild variant="outline" size="sm" className="max-sm:h-11 max-sm:flex-1">
                  <a href={contractUrl} target="_blank" rel="noopener">
                    <ExternalLink /> Öffnen
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm" className="max-sm:h-11 max-sm:flex-1">
                  <a href={`${contractUrl}?download=1`}>
                    <Download /> Herunterladen
                  </a>
                </Button>
              </div>
            </div>
          )}

          {isNew && (
            <Segmented
              aria-label="Art der Übernachtung"
              stretch
              value={form.kind}
              onValueChange={changeKind}
              options={[
                { value: "SHORT", label: "Einzelübernachtung" },
                { value: "LONG", label: "Dauerübernachtung" },
              ]}
            />
          )}

          <section className="space-y-3">
            <SectionHeading title="Zimmer und Zeitraum" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="st-room">Zimmer *</Label>
                <NativeSelect id="st-room" value={form.roomId} onChange={(e) => changeRoom(e.target.value)} className={FIELD}>
                  {roomOptions.length === 0 && <option value="">Kein Zimmer angelegt</option>}
                  {roomOptions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                      {r.beds > 1 ? ` · ${r.beds} Schlafplätze` : ""}
                      {r.active ? "" : " (inaktiv)"}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-start">{form.kind === "SHORT" ? "Anreise *" : "Mietbeginn *"}</Label>
                <Input id="st-start" type="date" value={form.startDate} onChange={(e) => changeStart(e.target.value)} className={FIELD} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-end">{form.kind === "SHORT" ? "Abreise *" : "Mietende"}</Label>
                <Input
                  id="st-end"
                  type="date"
                  value={form.endDate}
                  min={form.kind === "SHORT" && isYmd(form.startDate) ? addDays(form.startDate, 1) : form.startDate}
                  onChange={(e) => set("endDate", e.target.value)}
                  className={FIELD}
                />
                {form.kind === "LONG" && <p className="text-xs text-muted-foreground">Leer lassen für unbefristet.</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-persons">Personen *</Label>
                <Input
                  id="st-persons"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={50}
                  value={form.persons}
                  onChange={(e) => set("persons", e.target.value)}
                  className={FIELD}
                />
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <SectionHeading title={party} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="st-first">Vorname *</Label>
                <Input id="st-first" value={form.firstName} onChange={(e) => set("firstName", e.target.value)} maxLength={80} autoComplete="off" className={FIELD} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-last">Nachname *</Label>
                <Input id="st-last" value={form.lastName} onChange={(e) => set("lastName", e.target.value)} maxLength={80} autoComplete="off" className={FIELD} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-birth">Geburtsdatum</Label>
                <Input id="st-birth" type="date" value={form.birthDate} max={today} onChange={(e) => set("birthDate", e.target.value)} className={FIELD} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-phone">Telefon</Label>
                <Input id="st-phone" type="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} maxLength={40} className={FIELD} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="st-email">E-Mail</Label>
                <Input id="st-email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} maxLength={200} className={FIELD} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="st-street">Straße und Hausnummer</Label>
                <Input id="st-street" value={form.street} onChange={(e) => set("street", e.target.value)} maxLength={120} className={FIELD} />
              </div>
              <div className="grid grid-cols-[minmax(0,6rem)_minmax(0,1fr)] gap-3 sm:col-span-2 sm:grid-cols-[minmax(0,7rem)_minmax(0,1fr)_minmax(0,10rem)]">
                <div className="space-y-1.5">
                  <Label htmlFor="st-zip">PLZ</Label>
                  <Input id="st-zip" value={form.zip} onChange={(e) => set("zip", e.target.value)} maxLength={12} inputMode="numeric" className={FIELD} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="st-city">Ort</Label>
                  <Input id="st-city" value={form.city} onChange={(e) => set("city", e.target.value)} maxLength={80} className={FIELD} />
                </div>
                <div className="col-span-2 space-y-1.5 sm:col-span-1">
                  <Label htmlFor="st-country">Land</Label>
                  <Input id="st-country" value={form.country} onChange={(e) => set("country", e.target.value)} maxLength={60} placeholder="Deutschland" className={FIELD} />
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <SectionHeading title="Preise" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {form.kind === "SHORT" ? (
                <>
                  <EuroField id="st-nightly" label="Preis je Nacht" value={form.nightly} onChange={(v) => set("nightly", v)} />
                  <EuroField id="st-cleaning" label="Endreinigung" value={form.cleaning} onChange={(v) => set("cleaning", v)} />
                </>
              ) : (
                <>
                  <EuroField id="st-rent" label="Miete je Monat" value={form.rent} onChange={(v) => set("rent", v)} />
                  <EuroField id="st-utilities" label="Nebenkosten je Monat" value={form.utilities} onChange={(v) => set("utilities", v)} />
                </>
              )}
              <EuroField id="st-deposit" label="Kaution" value={form.deposit} onChange={(v) => set("deposit", v)} />
            </div>
            {summary && <p className="text-sm font-medium text-foreground">{summary}</p>}
          </section>

          <section className="space-y-3">
            <SectionHeading title="Vereinbarungen" />
            <div className="space-y-1.5">
              <Label htmlFor="st-terms">Besondere Vereinbarungen</Label>
              <Textarea
                id="st-terms"
                value={form.terms}
                onChange={(e) => set("terms", e.target.value)}
                rows={3}
                maxLength={4000}
                placeholder="z. B. Frühstück inklusive, Parkplatz am Haus"
              />
              <p className="text-xs text-muted-foreground">Steht im Vertrag.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-notes">Interne Notiz</Label>
              <Textarea id="st-notes" value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={2} maxLength={2000} />
              <p className="text-xs text-muted-foreground">Nur hier sichtbar, nicht im Vertrag.</p>
            </div>
          </section>

          {!isNew && (
            <div className="glass-tile flex items-center gap-3 pl-3">
              <Checkbox id="st-cancelled" checked={form.cancelled} onCheckedChange={(c) => set("cancelled", c === true)} />
              <Label htmlFor="st-cancelled" className="min-h-11 flex-1 cursor-pointer pr-3 text-sm font-medium text-foreground">
                Storniert (das Zimmer ist dann wieder frei)
              </Label>
            </div>
          )}

          {error && <Notice tone="danger" compact title={error} />}

          {confirmDelete ? (
            <ConfirmStep
              title="Übernachtung endgültig löschen?"
              description="Der Vertrag lässt sich danach nicht mehr erzeugen. Zum Absagen reicht „Storniert“."
              pending={deleting}
              onConfirm={remove}
              onCancel={() => setConfirmDelete(false)}
            />
          ) : (
            <DialogFooter
              className="pt-1"
              start={
                !isNew && isAdmin ? (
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
                {justCreated ? "Schließen" : "Abbrechen"}
              </Button>
              <Button type="button" onClick={save} disabled={saving || deleting || roomOptions.length === 0} className="h-11 gap-1.5 sm:h-9">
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
