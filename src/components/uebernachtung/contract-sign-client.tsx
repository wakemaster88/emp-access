"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Download, ExternalLink, Loader2, ShieldAlert, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { IconChip, type ChipTone } from "@/components/ui/icon-chip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { SignaturePad, type SignaturePadHandle } from "@/components/ui/signature-pad";
import { formatDateTime, type SignState } from "@/lib/lodging-signature";

interface ContractView {
  subtitle: string;
  partyLabel: string;
  guestName: string;
  landlordLines: string[];
  partyLines: string[];
  facts: { label: string; value: string; strong?: boolean }[];
  body: string;
  terms: string | null;
  houseRules: string | null;
  landlordSignature: string | null;
  consent: string;
}

interface Payload {
  state: SignState;
  number: string;
  title: string;
  landlordName: string;
  landlordContact: string | null;
  expiresAt: string;
  signedAt: string | null;
  signedName: string | null;
  pdfAvailable: boolean;
  contract?: ContractView;
}

/**
 * Öffentliche Seite „Mietvertrag unterschreiben“. Mobil zuerst: Vertrag
 * lesen, Satz bestätigen, mit dem Finger unterschreiben. Danach gibt es das
 * unterschriebene PDF zum Speichern.
 */
export function ContractSignClient({ token }: { token: string }) {
  const padRef = useRef<SignaturePadHandle>(null);
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [name, setName] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [padEmpty, setPadEmpty] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [signedAt, setSignedAt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/mietvertrag/${token}`, { cache: "no-store" });
        if (!res.ok) {
          if (!cancelled) setMissing(true);
          return;
        }
        const payload = (await res.json()) as Payload;
        if (cancelled) return;
        setData(payload);
        setName(payload.contract?.guestName ?? "");
      } catch {
        if (!cancelled) setMissing(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const submit = useCallback(async () => {
    const signatureImage = padRef.current?.toDataUrl({ trim: true });
    if (!signatureImage) {
      setError("Bitte unterschreib im Feld.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`/api/mietvertrag/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signedName: name.trim(), signatureImage, accepted: true }),
      });
      const payload = (await res.json().catch(() => null)) as { error?: string; signedAt?: string } | null;
      if (!res.ok || !payload?.signedAt) {
        setError(payload?.error ?? `Das hat nicht geklappt (${res.status}). Bitte versuch es noch einmal.`);
        return;
      }
      setSignedAt(payload.signedAt);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("Keine Verbindung. Bitte versuch es noch einmal.");
    } finally {
      setSubmitting(false);
    }
  }, [token, name]);

  const pdfUrl = `/api/mietvertrag/${token}/pdf`;

  if (loading) {
    return (
      <Shell>
        <Card className="flex-row items-center justify-center gap-2 py-16 text-sm text-muted-foreground sm:py-16">
          <Loader2 className="size-5 animate-spin" />
          Lädt …
        </Card>
      </Shell>
    );
  }

  if (missing || !data) {
    return (
      <Shell>
        <StateCard icon={ShieldAlert} tone="neutral" title="Link nicht gefunden" text="Dieser Link ist ungültig. Bitte prüfe, ob du ihn vollständig geöffnet hast." />
      </Shell>
    );
  }

  const contact = data.landlordContact?.trim() ? ` (${data.landlordContact.trim().split(/\r?\n/).join(", ")})` : "";

  if (signedAt || data.state === "SIGNED") {
    const when = formatDateTime(signedAt ?? data.signedAt ?? new Date().toISOString());
    const canDownload = Boolean(signedAt) || data.pdfAvailable;
    return (
      <Shell accountName={data.landlordName}>
        <StateCard
          icon={CheckCircle2}
          tone="success"
          title={signedAt ? "Danke, der Vertrag ist unterschrieben" : "Schon unterschrieben"}
          text={`${data.title} ${data.number}, unterschrieben am ${when}.${canDownload ? " Speicher dir das PDF für deine Unterlagen." : ""}`}
        />
        {canDownload ? (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Button asChild className="h-11">
              <a href={`${pdfUrl}?download=1`}>
                <Download /> PDF speichern
              </a>
            </Button>
            <Button asChild variant="outline" className="h-11">
              <a href={pdfUrl} target="_blank" rel="noreferrer">
                <ExternalLink /> PDF ansehen
              </a>
            </Button>
          </div>
        ) : (
          <p className="mt-4 text-center text-sm text-muted-foreground">Eine Kopie bekommst du bei {data.landlordName}{contact}.</p>
        )}
      </Shell>
    );
  }

  if (data.state !== "OPEN" || !data.contract) {
    const revoked = data.state === "REVOKED";
    return (
      <Shell accountName={data.landlordName}>
        <StateCard
          icon={revoked ? ShieldAlert : Clock}
          tone={revoked ? "neutral" : "warning"}
          title={revoked ? "Dieser Link gilt nicht mehr" : "Link abgelaufen"}
          text={
            revoked
              ? `Der Vertrag wurde geändert, du bekommst einen neuen Link. Fragen beantwortet ${data.landlordName}${contact}.`
              : `Der Link galt bis ${formatDateTime(data.expiresAt)}. Bitte frag bei ${data.landlordName}${contact} nach einem neuen.`
          }
        />
      </Shell>
    );
  }

  const c = data.contract;
  const canSubmit = name.trim().length >= 3 && accepted && !padEmpty && !submitting;

  return (
    <Shell accountName={data.landlordName}>
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{data.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Nr. {data.number} · für {c.guestName}
          </p>
        </div>

        <Notice tone="info" compact title="Bitte lies den Vertrag und unterschreib ganz unten.">
          Der Link gilt bis {formatDateTime(data.expiresAt)}.
        </Notice>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Vertragsparteien</h2>
            </CardTitle>
            <CardDescription>{c.subtitle}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Party title="Vermieter" lines={c.landlordLines} />
            <Party title={c.partyLabel} lines={c.partyLines} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Vertragsdaten</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border">
              {c.facts.map((f) => (
                <div key={f.label} className="grid grid-cols-1 gap-0.5 py-2 first:pt-0 last:pb-0 sm:grid-cols-[11rem_1fr] sm:gap-3">
                  <dt className="text-xs text-muted-foreground sm:text-sm">{f.label}</dt>
                  <dd className={`whitespace-pre-line text-sm text-foreground ${f.strong ? "font-semibold" : ""}`}>{f.value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Vertragstext</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ContractText text={c.body} />
          </CardContent>
        </Card>

        {c.terms && (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Besondere Vereinbarungen</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ContractText text={c.terms} />
            </CardContent>
          </Card>
        )}

        {c.houseRules && (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Anlage: Hausordnung</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ContractText text={c.houseRules} />
            </CardContent>
          </Card>
        )}

        <Button asChild variant="outline" className="h-11 w-full">
          <a href={pdfUrl} target="_blank" rel="noreferrer">
            <ExternalLink /> Vertrag als PDF ansehen
          </a>
        </Button>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Unterschreiben</h2>
            </CardTitle>
            <CardDescription>
              {c.landlordSignature ? `${data.landlordName} hat bereits unterschrieben.` : `${data.landlordName} hat den Vertrag zur Unterschrift bereitgestellt.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {c.landlordSignature && (
              <div className="glass-tile flex items-center gap-3 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- Data-URL, kein Bild-Server nötig */}
                <img src={c.landlordSignature} alt={`Unterschrift ${data.landlordName}`} className="h-12 w-auto max-w-[60%] rounded bg-white object-contain p-1" />
                <span className="text-xs text-muted-foreground">Vermieter</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="sign-name">Vor- und Nachname</Label>
              <Input id="sign-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="h-11 text-base" />
            </div>

            <div className="space-y-1.5">
              <Label>Deine Unterschrift</Label>
              <SignaturePad ref={padRef} onChangeEmpty={setPadEmpty} height={180} />
            </div>

            <label className="glass-tile flex w-full cursor-pointer items-start gap-3 p-3 text-left">
              <Checkbox checked={accepted} onCheckedChange={(v) => setAccepted(v === true)} className="mt-px" />
              <span className="text-sm text-foreground/90">{c.consent}</span>
            </label>

            {error && <Notice tone="danger" compact icon={AlertTriangle} title={error} />}

            <Button onClick={submit} disabled={!canSubmit} size="lg" className="h-12 w-full text-base">
              {submitting ? <Loader2 className="size-5 animate-spin" /> : "Verbindlich unterschreiben"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Mit dem Absenden werden Zeitpunkt, IP-Adresse und Gerät als Nachweis im Vertrag festgehalten.
            </p>
          </CardContent>
        </Card>
      </div>
    </Shell>
  );
}

/** Vertragstext: Zeilen mit „§“ werden Überschriften, Leerzeilen trennen Absätze. */
function ContractText({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-foreground/90">
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return <div key={i} className="h-1" aria-hidden />;
        if (line.startsWith("§")) {
          return (
            <h3 key={i} className="pt-2 text-sm font-semibold text-foreground first:pt-0">
              {line}
            </h3>
          );
        }
        return <p key={i}>{line}</p>;
      })}
    </div>
  );
}

function Party({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="glass-tile p-3">
      <p className="text-label mb-1">{title}</p>
      {lines.map((l, i) => (
        <p key={i} className={i === 0 ? "text-sm font-semibold text-foreground" : "text-sm text-muted-foreground"}>
          {l}
        </p>
      ))}
    </div>
  );
}

/** Rahmen der Seite: Farbgrund (folgt Hell/Dunkel des Geräts), schmale Spalte. */
function Shell({ children, accountName }: { children: React.ReactNode; accountName?: string }) {
  return (
    <main className="page-ambient min-h-dvh px-4 py-6">
      <div className="mx-auto w-full max-w-xl">
        {accountName && <p className="text-label mb-3">{accountName}</p>}
        {children}
      </div>
    </main>
  );
}

function StateCard({ icon, tone, title, text }: { icon: LucideIcon; tone: ChipTone; title: string; text: string }) {
  return (
    <Card className="items-center gap-3 px-6 py-10 text-center sm:py-10">
      <IconChip icon={icon} tone={tone} size="lg" className="size-14 rounded-tile [&_svg]:size-7" />
      <p className="text-base font-semibold text-foreground">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
    </Card>
  );
}
