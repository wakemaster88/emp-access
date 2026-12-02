"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2, PenLine, RotateCcw, Save, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { SectionHeading } from "@/components/ui/section-heading";
import { Segmented } from "@/components/ui/segmented";
import { SignaturePad, type SignaturePadHandle } from "@/components/ui/signature-pad";
import { Textarea } from "@/components/ui/textarea";
import {
  CONTRACT_PLACEHOLDERS,
  DEFAULT_CHECK_IN,
  DEFAULT_CHECK_OUT,
  defaultContractText,
} from "@/lib/lodging-contract-text";
import { STAY_KIND_LABEL, type StayKind } from "@/lib/lodging-rules";

export interface LodgingSettingsData {
  landlordName: string | null;
  landlordAddress: string | null;
  landlordRepresentative: string | null;
  landlordContact: string | null;
  bankAccount: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  shortContractText: string | null;
  longContractText: string | null;
  houseRules: string | null;
  landlordSignature: string | null;
}

const norm = (v: string) => v.replace(/\r\n/g, "\n").trim();

/**
 * Einstellungen der Übernachtung: Vermieterangaben, An- und Abreisezeiten,
 * Vertragstexte je Art (Standardtext oder eigener Text mit Platzhaltern) und
 * die Hausordnung als Anlage. Ein gemeinsames „Speichern“ unten.
 */
export function LodgingSettingsForm({ initial, accountName }: { initial: LodgingSettingsData; accountName: string }) {
  const router = useRouter();
  const [form, setForm] = useState(() => ({
    landlordName: initial.landlordName ?? "",
    landlordAddress: initial.landlordAddress ?? "",
    landlordRepresentative: initial.landlordRepresentative ?? "",
    landlordContact: initial.landlordContact ?? "",
    bankAccount: initial.bankAccount ?? "",
    checkInTime: initial.checkInTime ?? "",
    checkOutTime: initial.checkOutTime ?? "",
    shortContractText: initial.shortContractText ?? defaultContractText("SHORT"),
    longContractText: initial.longContractText ?? defaultContractText("LONG"),
    houseRules: initial.houseRules ?? "",
  }));
  const [kind, setKind] = useState<StayKind>("SHORT");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  // Unterschrift des Vermieters: gespeichertes Bild zeigen oder neu zeichnen.
  const padRef = useRef<SignaturePadHandle>(null);
  const [signature, setSignature] = useState<string | null>(initial.landlordSignature);
  const [drawing, setDrawing] = useState(!initial.landlordSignature);
  const [padEmpty, setPadEmpty] = useState(true);
  const [signatureRemoved, setSignatureRemoved] = useState(false);

  type Key = keyof typeof form;
  const set = (key: Key, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(false);
    setDirty(true);
  };

  const textKey: Key = kind === "SHORT" ? "shortContractText" : "longContractText";
  const isDefault = norm(form[textKey]) === norm(defaultContractText(kind));

  /** Platzhalter an der Schreibmarke einfügen. */
  function insertPlaceholder(key: string) {
    const el = textRef.current;
    const token = `{${key}}`;
    const value = form[textKey];
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    set(textKey, value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  }

  async function save() {
    setSaving(true);
    setError(null);
    setSaved(false);
    // Nur mitschicken, was sich an der Unterschrift geändert hat.
    const drawn = drawing && !padEmpty ? padRef.current?.toDataUrl({ trim: true }) ?? null : null;
    const signatureChange = drawn ? { landlordSignature: drawn } : signatureRemoved ? { landlordSignature: null } : {};
    try {
      const res = await fetch("/api/uebernachtung/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, ...signatureChange }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? `Speichern hat nicht geklappt (${res.status}).`);
        return;
      }
      if (drawn) {
        setSignature(drawn);
        setDrawing(false);
        setPadEmpty(true);
      }
      setSignatureRemoved(false);
      setSaved(true);
      setDirty(false);
      router.refresh();
    } catch {
      setError("Keine Verbindung. Bitte erneut versuchen.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Vermieter</CardTitle>
          <CardDescription>Steht oben in jedem Mietvertrag. Die Bankverbindung erscheint bei den Zahlungsregeln.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ls-name">Name oder Firma</Label>
              <Input id="ls-name" value={form.landlordName} onChange={(e) => set("landlordName", e.target.value)} placeholder={accountName} maxLength={160} />
              <p className="text-xs text-muted-foreground">Leer: {accountName}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ls-rep">Vertreten durch</Label>
              <Input id="ls-rep" value={form.landlordRepresentative} onChange={(e) => set("landlordRepresentative", e.target.value)} placeholder="z. B. vertreten durch den Geschäftsführer" maxLength={200} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ls-address">Anschrift</Label>
              <Textarea id="ls-address" value={form.landlordAddress} onChange={(e) => set("landlordAddress", e.target.value)} rows={3} maxLength={400} placeholder={"Straße Hausnummer\nPLZ Ort"} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ls-contact">Kontakt</Label>
              <Textarea id="ls-contact" value={form.landlordContact} onChange={(e) => set("landlordContact", e.target.value)} rows={3} maxLength={300} placeholder={"Telefon\nE-Mail"} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ls-bank">Bankverbindung</Label>
              <Textarea id="ls-bank" value={form.bankAccount} onChange={(e) => set("bankAccount", e.target.value)} rows={2} maxLength={300} placeholder={"Kontoinhaber\nIBAN, Bank"} />
              <p className="text-xs text-muted-foreground">Leer: „Bankverbindung laut Rechnung“.</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Unterschrift des Vermieters</CardTitle>
          <CardDescription>
            Steht in Verträgen, die Gäste per Link unterschreiben. Einmal hier unterschreiben reicht. Ohne Unterschrift steht dort nur, wer den Vertrag bereitgestellt hat.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!drawing && signature ? (
            <div className="glass-tile flex flex-wrap items-center gap-3 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- Data-URL aus der Datenbank */}
              <img src={signature} alt="Gespeicherte Unterschrift" className="h-16 w-auto max-w-full rounded bg-white object-contain p-1" />
              <div className="flex gap-2 max-sm:w-full sm:ml-auto">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="max-sm:h-11 max-sm:flex-1"
                  onClick={() => {
                    setDrawing(true);
                    setSaved(false);
                  }}
                >
                  <PenLine /> Neu unterschreiben
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="max-sm:h-11 max-sm:flex-1"
                  onClick={() => {
                    setSignature(null);
                    setSignatureRemoved(true);
                    setDrawing(true);
                    setSaved(false);
                    setDirty(true);
                  }}
                >
                  <Trash2 /> Entfernen
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5 sm:max-w-md">
              <SignaturePad
                ref={padRef}
                height={150}
                onChangeEmpty={(empty) => {
                  setPadEmpty(empty);
                  if (!empty) {
                    setSaved(false);
                    setDirty(true);
                  }
                }}
              />
              {signature && (
                <Button type="button" variant="ghost" size="sm" className="max-sm:h-11" onClick={() => setDrawing(false)}>
                  Gespeicherte Unterschrift behalten
                </Button>
              )}
              {signatureRemoved && <p className="text-xs text-muted-foreground">Wird beim Speichern entfernt.</p>}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Vertragstexte</CardTitle>
          <CardDescription>
            Je Art ein Text. Zeilen mit „§“ werden Überschriften, Platzhalter in geschweiften Klammern füllt das System aus den Daten der Übernachtung.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Notice tone="warning" compact title="Die Standardtexte sind Vorlagen">
            Sie ersetzen keine Rechtsberatung. Lass beide Verträge vor dem ersten Einsatz rechtlich prüfen und passe sie hier an.
          </Notice>

          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              aria-label="Vertragsart"
              value={kind}
              onValueChange={setKind}
              options={[
                { value: "SHORT", label: STAY_KIND_LABEL.SHORT },
                { value: "LONG", label: STAY_KIND_LABEL.LONG },
              ]}
            />
            <Badge variant={isDefault ? "neutral" : "accent"}>{isDefault ? "Standardtext" : "Eigener Text"}</Badge>
          </div>

          {kind === "SHORT" && (
            <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
              <div className="space-y-1.5">
                <Label htmlFor="ls-in">Anreise ab</Label>
                <Input id="ls-in" type="time" value={form.checkInTime} onChange={(e) => set("checkInTime", e.target.value)} placeholder={DEFAULT_CHECK_IN} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ls-out">Abreise bis</Label>
                <Input id="ls-out" type="time" value={form.checkOutTime} onChange={(e) => set("checkOutTime", e.target.value)} placeholder={DEFAULT_CHECK_OUT} />
              </div>
              <p className="col-span-2 -mt-1 text-xs text-muted-foreground">Leer: {DEFAULT_CHECK_IN} und {DEFAULT_CHECK_OUT} Uhr.</p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="ls-text">Text {STAY_KIND_LABEL[kind]}</Label>
            <Textarea
              id="ls-text"
              ref={textRef}
              value={form[textKey]}
              onChange={(e) => set(textKey, e.target.value)}
              rows={18}
              maxLength={30000}
              className="leading-relaxed"
            />
          </div>

          <div className="space-y-2">
            <SectionHeading title="Platzhalter einfügen" />
            <div className="flex flex-wrap gap-2">
              {CONTRACT_PLACEHOLDERS.filter((p) => p.kinds.includes(kind)).map((p) => (
                <Button key={p.key} type="button" variant="secondary" size="sm" title={p.hint} onClick={() => insertPlaceholder(p.key)}>
                  {`{${p.key}}`}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={isDefault} onClick={() => set(textKey, defaultContractText(kind))}>
              <RotateCcw /> Standardtext einsetzen
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={`/api/uebernachtung/contract-sample?kind=${kind}`} target="_blank" rel="noopener">
                <ExternalLink /> Muster ansehen
              </a>
            </Button>
            {dirty && <span className="self-center text-xs text-muted-foreground">Das Muster zeigt den gespeicherten Stand.</span>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Hausordnung</CardTitle>
          <CardDescription>Kommt als Anlage an beide Verträge. Leer: keine Anlage.</CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            aria-label="Hausordnung"
            value={form.houseRules}
            onChange={(e) => set("houseRules", e.target.value)}
            rows={8}
            maxLength={20000}
            placeholder={"z. B.\nNachtruhe von 22 bis 7 Uhr.\nRauchen nur draußen.\nMüll bitte trennen."}
          />
        </CardContent>
      </Card>

      {error && <Notice tone="danger" compact title={error} />}
      {saved && <Notice tone="success" compact title="Gespeichert. Neue Verträge nutzen die Angaben ab sofort." />}
      <div className="flex justify-end">
        <Button type="button" onClick={save} disabled={saving} className="gap-1.5 max-sm:h-11 max-sm:w-full">
          {saving ? <Loader2 className="animate-spin" /> : <Save />}
          Speichern
        </Button>
      </div>
    </div>
  );
}
