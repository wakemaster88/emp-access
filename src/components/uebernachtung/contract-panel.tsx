"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Copy, Download, ExternalLink, FileText, Loader2, Mail, PenLine, QrCode, Share2, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconChip } from "@/components/ui/icon-chip";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import type { StayRow } from "@/lib/lodging-rules";
import { currentSignature, formatDateTime, signPath, type SignatureSummary } from "@/lib/lodging-signature";

/**
 * Mietvertrag in der Übernachtung: PDF zum Drucken und das Unterschreiben
 * per Link. Der Gast bekommt den Link (kopieren, teilen, QR-Code oder Mail),
 * unterschreibt auf dem eigenen Gerät, und das unterschriebene PDF liegt
 * danach hier.
 */
export function ContractPanel({
  stay,
  dirty,
  onStay,
}: {
  stay: StayRow;
  /** Formular hat ungespeicherte Änderungen: erst speichern, dann Link. */
  dirty: boolean;
  onStay: (stay: StayRow) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<null | "create" | "revoke" | "mail">(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState(false);

  const draftUrl = `/api/uebernachtung/stays/${stay.id}/contract`;
  const list = stay.signatures ?? [];
  const sig = currentSignature(list);
  const signedOlder = list.filter((s) => s.state === "SIGNED" && s.id !== sig?.id);
  const cancelled = stay.status === "CANCELLED";

  async function call(kind: "create" | "revoke" | "mail", url: string, method: "POST" | "DELETE") {
    setBusy(kind);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch(url, { method });
      const data = (await res.json().catch(() => ({}))) as { error?: string; stay?: StayRow; to?: string };
      if (!res.ok) {
        setError(data.error ?? `Das hat nicht geklappt (${res.status}).`);
        return;
      }
      if (data.stay) onStay(data.stay);
      if (kind === "create") setShowQr(false);
      if (kind === "mail") setInfo(`Link an ${data.to} geschickt.`);
      if (kind === "revoke") setInfo("Link zurückgezogen. Er öffnet nichts mehr.");
      router.refresh();
    } catch {
      setError("Keine Verbindung. Bitte erneut versuchen.");
    } finally {
      setBusy(null);
    }
  }

  const createLink = () => call("create", `/api/uebernachtung/stays/${stay.id}/signature`, "POST");

  return (
    <div className="space-y-2">
      <div className="glass-tile flex flex-wrap items-center gap-3 px-3 py-2.5">
        <IconChip icon={FileText} tone="primary" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Mietvertrag {stay.contractNumber}</p>
          <p className="text-xs text-muted-foreground">PDF aus dem gespeicherten Stand, zum Drucken</p>
        </div>
        <div className="flex gap-2 max-sm:w-full">
          <Button asChild variant="outline" size="sm" className="max-sm:h-11 max-sm:flex-1">
            <a href={draftUrl} target="_blank" rel="noopener">
              <ExternalLink /> Öffnen
            </a>
          </Button>
          <Button asChild variant="outline" size="sm" className="max-sm:h-11 max-sm:flex-1">
            <a href={`${draftUrl}?download=1`}>
              <Download /> Herunterladen
            </a>
          </Button>
        </div>
      </div>

      {sig?.state === "SIGNED" ? (
        <SignedTile sig={sig} />
      ) : sig?.state === "OPEN" ? (
        <OpenTile
          sig={sig}
          stay={stay}
          busy={busy}
          showQr={showQr}
          copied={copied}
          onToggleQr={() => setShowQr((v) => !v)}
          onCopied={() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          onError={setError}
          onMail={() => call("mail", `/api/uebernachtung/signatures/${sig.id}/mail`, "POST")}
          onRevoke={() => call("revoke", `/api/uebernachtung/signatures/${sig.id}`, "DELETE")}
        />
      ) : (
        !cancelled && (
          <div className="glass-tile flex flex-wrap items-center gap-3 px-3 py-2.5">
            <IconChip icon={PenLine} tone="neutral" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Digital unterschreiben lassen</p>
              <p className="text-xs text-muted-foreground">
                {sig?.state === "EXPIRED"
                  ? `Der letzte Link ist am ${formatDateTime(sig.expiresAt)} abgelaufen.`
                  : "Der Gast bekommt einen Link und unterschreibt auf dem eigenen Handy."}
              </p>
            </div>
            <Button type="button" size="sm" onClick={createLink} disabled={busy !== null || dirty} className="max-sm:h-11 max-sm:w-full">
              {busy === "create" ? <Loader2 className="animate-spin" /> : <PenLine />}
              Link erzeugen
            </Button>
          </div>
        )
      )}

      {sig?.stale && !cancelled && (
        <Notice
          tone="warning"
          compact
          title={sig.state === "SIGNED" ? "Seit der Unterschrift geändert" : "Seit dem Link geändert"}
          action={
            <Button type="button" variant="outline" size="sm" onClick={createLink} disabled={busy !== null || dirty} className="max-sm:h-11">
              {busy === "create" ? <Loader2 className="animate-spin" /> : null}
              {sig.state === "SIGNED" ? "Neu unterschreiben lassen" : "Neuen Link erzeugen"}
            </Button>
          }
        >
          {sig.state === "SIGNED"
            ? "Übernachtung, Zimmer oder Vertragstexte sind anders als beim Unterschreiben. Der unterschriebene Vertrag bleibt beim alten Stand."
            : "Der Gast sieht noch den alten Stand. Ein neuer Link ersetzt den alten."}
        </Notice>
      )}

      {dirty && !sig?.stale && sig?.state !== "SIGNED" && (
        <p className="text-xs text-muted-foreground">Erst speichern: Der Link nimmt den gespeicherten Stand.</p>
      )}

      {signedOlder.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Frühere unterschriebene Fassungen</p>
          {signedOlder.map((s) => (
            <a
              key={s.id}
              href={`/api/uebernachtung/signatures/${s.id}/pdf`}
              target="_blank"
              rel="noopener"
              className="glass-tile flex items-center justify-between gap-3 px-3 py-2 text-sm hover:text-primary max-sm:min-h-11"
            >
              <span>
                {s.signedName} · {formatDateTime(s.signedAt!)}
              </span>
              <ExternalLink className="size-4 shrink-0" />
            </a>
          ))}
        </div>
      )}

      {error && <Notice tone="danger" compact title={error} />}
      {info && <Notice tone="success" compact title={info} />}
    </div>
  );
}

function SignedTile({ sig }: { sig: SignatureSummary }) {
  const url = `/api/uebernachtung/signatures/${sig.id}/pdf`;
  return (
    <div className="glass-tile flex flex-wrap items-center gap-3 px-3 py-2.5">
      <IconChip icon={CheckCircle2} tone="success" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Unterschrieben von {sig.signedName}</p>
        <p className="text-xs text-muted-foreground">am {formatDateTime(sig.signedAt!)}, PDF mit Unterschriftsprotokoll abgelegt</p>
      </div>
      <div className="flex gap-2 max-sm:w-full">
        <Button asChild variant="outline" size="sm" className="max-sm:h-11 max-sm:flex-1">
          <a href={url} target="_blank" rel="noopener">
            <ExternalLink /> Öffnen
          </a>
        </Button>
        <Button asChild variant="outline" size="sm" className="max-sm:h-11 max-sm:flex-1">
          <a href={`${url}?download=1`}>
            <Download /> Herunterladen
          </a>
        </Button>
      </div>
    </div>
  );
}

function OpenTile({
  sig,
  stay,
  busy,
  showQr,
  copied,
  onToggleQr,
  onCopied,
  onError,
  onMail,
  onRevoke,
}: {
  sig: SignatureSummary;
  stay: StayRow;
  busy: null | "create" | "revoke" | "mail";
  showQr: boolean;
  copied: boolean;
  onToggleQr: () => void;
  onCopied: () => void;
  onError: (msg: string) => void;
  onMail: () => void;
  onRevoke: () => void;
}) {
  const url = typeof window === "undefined" ? signPath(sig.token!) : `${window.location.origin}${signPath(sig.token!)}`;
  // Der Dialog rendert nur im Browser, daher reicht die Prüfung beim ersten Rendern.
  const [canShare] = useState(() => typeof navigator !== "undefined" && typeof navigator.share === "function");

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      onCopied();
    } catch {
      onError("Kopieren ging nicht. Markiere den Link und kopiere ihn selbst.");
    }
  }

  function share() {
    void navigator.share({ title: `Mietvertrag ${stay.contractNumber}`, text: `Hallo ${stay.firstName}, hier ist dein Mietvertrag zum Unterschreiben:`, url }).catch(() => {});
  }

  return (
    <div className="glass-tile space-y-3 px-3 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <IconChip icon={PenLine} tone="warning" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
            Wartet auf Unterschrift <Badge variant="warning">offen</Badge>
          </p>
          <p className="text-xs text-muted-foreground">
            {sig.viewedAt ? `Vom Gast geöffnet am ${formatDateTime(sig.viewedAt)}` : "Noch nicht geöffnet"} · gültig bis {formatDateTime(sig.expiresAt)}
          </p>
        </div>
      </div>

      <div className="flex gap-2">
        <Input readOnly value={url} onClick={(e) => e.currentTarget.select()} aria-label="Link zum Unterschreiben" className="h-11 min-w-0 flex-1 font-mono text-xs sm:h-9" />
        <Button type="button" variant="outline" onClick={copy} className="h-11 shrink-0 sm:h-9">
          <Copy /> {copied ? "Kopiert" : "Kopieren"}
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {canShare && (
          <Button type="button" variant="outline" size="sm" onClick={share} className="max-sm:h-11 max-sm:flex-1">
            <Share2 /> Teilen
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onMail}
          disabled={busy !== null || !stay.email}
          title={stay.email ? `An ${stay.email}` : "In der Übernachtung fehlt die E-Mail-Adresse"}
          className="max-sm:h-11 max-sm:flex-1"
        >
          {busy === "mail" ? <Loader2 className="animate-spin" /> : <Mail />} Per E-Mail
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onToggleQr} aria-pressed={showQr} className="max-sm:h-11 max-sm:flex-1">
          <QrCode /> QR-Code
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onRevoke} disabled={busy !== null} className="text-muted-foreground max-sm:h-11 max-sm:flex-1">
          {busy === "revoke" ? <Loader2 className="animate-spin" /> : <Undo2 />} Zurückziehen
        </Button>
      </div>
      {!stay.email && <p className="text-xs text-muted-foreground">Für „Per E-Mail“ fehlt die E-Mail-Adresse des Gastes.</p>}
      {showQr && <LinkQr url={url} />}
    </div>
  );
}

/** QR-Code zum Scannen am Empfang, auf weißem Grund. */
function LinkQr({ url }: { url: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    void import("qrcode").then((m) => m.default.toCanvas(canvas, url, { width: 220, margin: 1, color: { dark: "#111215", light: "#ffffff" } }));
  }, [url]);
  return (
    <div className="flex flex-col items-center gap-1.5 pt-1">
      <canvas ref={ref} className="rounded-md bg-white p-1" />
      <p className="text-xs text-muted-foreground">Der Gast scannt den Code mit dem Handy.</p>
    </div>
  );
}
