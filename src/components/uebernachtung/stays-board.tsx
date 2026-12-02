"use client";

import { useMemo, useState } from "react";
import { BedDouble, FileText, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/search-input";
import { Segmented } from "@/components/ui/segmented";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  STAY_KIND_SHORT,
  formatRange,
  nightsBetween,
  nightsLabel,
  stayAmountLabel,
  stayPhase,
  type RoomRow,
  type StayKind,
  type StayRow,
} from "@/lib/lodging-rules";
import { currentSignature, signatureBadge } from "@/lib/lodging-signature";
import { cn } from "@/lib/utils";
import { StayDialog } from "./stay-dialog";

type Filter = "aktuell" | "vergangen" | "storniert" | "alle";

function statusBadge(stay: StayRow, today: string) {
  if (stay.status === "CANCELLED") return <Badge variant="neutral">Storniert</Badge>;
  const phase = stayPhase(stay, today);
  if (phase === "upcoming") return <Badge variant="info">Kommt</Badge>;
  if (phase === "past") return <Badge variant="neutral">Beendet</Badge>;
  if (stay.kind === "SHORT" && stay.endDate === today) return <Badge variant="warning">Reist heute ab</Badge>;
  if (stay.kind === "LONG" && stay.endDate === today) return <Badge variant="warning">Endet heute</Badge>;
  return <Badge variant="success">{stay.kind === "SHORT" ? "Im Haus" : "Läuft"}</Badge>;
}

/** Status der Unterschrift per Link, nur solange er etwas sagt. */
function signBadge(stay: StayRow) {
  if (stay.status === "CANCELLED") return null;
  const b = signatureBadge(stay.signatures);
  return b ? <Badge variant={b.tone}>{b.label}</Badge> : null;
}

/** Vertrag in der Liste: der unterschriebene, sonst der Entwurf aus den aktuellen Daten. */
function contractHref(stay: StayRow): string {
  const sig = currentSignature(stay.signatures);
  return sig?.state === "SIGNED" ? `/api/uebernachtung/signatures/${sig.id}/pdf` : `/api/uebernachtung/stays/${stay.id}/contract`;
}

function periodLabel(stay: StayRow): string {
  if (stay.kind === "SHORT" && stay.endDate) {
    return `${formatRange(stay.startDate, stay.endDate)} · ${nightsLabel(nightsBetween(stay.startDate, stay.endDate))}`;
  }
  return stay.endDate ? formatRange(stay.startDate, stay.endDate) : `${formatRange(stay.startDate, null)} · unbefristet`;
}

/**
 * Liste der Einzel- und Dauerübernachtungen mit Filter, Suche und dem
 * Vertrag je Zeile. Ein Klick auf die Zeile öffnet die Übernachtung.
 */
export function StaysBoard({
  stays,
  rooms,
  today,
  isAdmin,
}: {
  stays: StayRow[];
  rooms: RoomRow[];
  today: string;
  isAdmin: boolean;
}) {
  const [filter, setFilter] = useState<Filter>("aktuell");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<StayRow | null>(null);
  const [creating, setCreating] = useState<StayKind | null>(null);

  const counts = useMemo(() => {
    const c = { aktuell: 0, vergangen: 0, storniert: 0, alle: stays.length };
    for (const s of stays) {
      if (s.status === "CANCELLED") c.storniert++;
      else if (stayPhase(s, today) === "past") c.vergangen++;
      else c.aktuell++;
    }
    return c;
  }, [stays, today]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = stays.filter((s) => {
      if (filter === "storniert" && s.status !== "CANCELLED") return false;
      if (filter === "aktuell" && (s.status === "CANCELLED" || stayPhase(s, today) === "past")) return false;
      if (filter === "vergangen" && (s.status === "CANCELLED" || stayPhase(s, today) !== "past")) return false;
      if (!q) return true;
      return [s.firstName, s.lastName, s.roomName, s.contractNumber, s.email ?? "", s.phone ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
    // Aktuell: wer zuerst kommt, steht oben. Sonst neueste zuerst.
    return list.sort((a, b) =>
      filter === "aktuell" ? a.startDate.localeCompare(b.startDate) : b.startDate.localeCompare(a.startDate),
    );
  }, [stays, filter, query, today]);

  const hasRooms = rooms.some((r) => r.active);

  return (
    <Card flush>
      <CardHeader>
        <CardTitle>Übernachtungen&nbsp;({counts.aktuell})</CardTitle>
        <CardDescription>
          Einzelübernachtungen von Anreise bis Abreise, Dauerübernachtungen mit Monatsmiete. Je Übernachtung gibt es den passenden Mietvertrag als PDF.
        </CardDescription>
        {/* Eine Primärhandlung; Einzel oder Dauer wählt man im Dialog (docs/design-regeln.md, Abschnitt 13). */}
        <CardAction>
          <Button type="button" onClick={() => setCreating("SHORT")} disabled={!hasRooms} className="max-sm:h-11" aria-label="Übernachtung anlegen">
            <Plus />
            <span>
              Übernachtung<span className="max-sm:sr-only"> anlegen</span>
            </span>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="px-0 sm:px-0">
        <div className="mb-4 flex flex-col gap-3 px-4 sm:flex-row sm:items-center sm:px-[18px]">
          <Segmented
            aria-label="Filter"
            value={filter}
            onValueChange={setFilter}
            className="self-start"
            options={[
              { value: "aktuell", label: "Aktuell", count: counts.aktuell },
              { value: "vergangen", label: "Vergangen", count: counts.vergangen },
              { value: "storniert", label: "Storniert", count: counts.storniert },
              { value: "alle", label: "Alle", count: counts.alle },
            ]}
          />
          <SearchInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onClear={() => setQuery("")}
            placeholder="Name, Zimmer, Vertrag"
            aria-label="Übernachtungen durchsuchen"
            containerClassName="sm:ml-auto sm:w-64"
          />
        </div>
        <div className="border-t border-border">
          <Table edge>
            <TableHeader>
              <TableRow>
                <TableHead>{"Gast / Mieter"}</TableHead>
                <TableHead className="hidden md:table-cell">Zimmer</TableHead>
                <TableHead className="hidden sm:table-cell">Zeitraum</TableHead>
                <TableHead className="hidden lg:table-cell text-right">Betrag</TableHead>
                <TableHead className="hidden sm:table-cell text-right">Status</TableHead>
                <TableHead className="w-12 text-right md:w-[120px]">
                  <span className="sr-only">Vertrag</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.length === 0 && (
                <TableEmpty
                  colSpan={6}
                  icon={BedDouble}
                  title={
                    !hasRooms
                      ? "Lege zuerst unter „Zimmer“ ein Zimmer an."
                      : stays.length === 0
                        ? "Noch keine Übernachtungen angelegt."
                        : query
                          ? "Keine Übernachtung passt zur Suche."
                          : "Keine Übernachtungen in dieser Ansicht."
                  }
                  compact={false}
                />
              )}
              {visible.map((s) => (
                <TableRow key={s.id} className="cursor-pointer" onClick={() => setEditing(s)}>
                  <TableCell className="whitespace-normal">
                    <div className="flex min-w-0 items-center gap-2">
                      <Badge variant={s.kind === "SHORT" ? "accent" : "secondary"} className="shrink-0">
                        {STAY_KIND_SHORT[s.kind]}
                      </Badge>
                      <span className={cn("font-medium text-foreground", s.status === "CANCELLED" && "line-through decoration-muted-foreground/60")}>
                        {s.firstName} {s.lastName}
                      </span>
                    </div>
                    {/* Handy: Zimmer, Zeitraum und Status unter dem Namen statt eigener Spalten. */}
                    <div className="mt-1 text-xs text-muted-foreground md:hidden">
                      {s.roomName}
                      <span className="sm:hidden"> · {periodLabel(s)}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 sm:hidden">
                      {statusBadge(s, today)}
                      {signBadge(s)}
                      <span className="text-xs tabular-nums text-muted-foreground">{stayAmountLabel(s)}</span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-muted-foreground">{s.roomName}</TableCell>
                  <TableCell className="hidden sm:table-cell whitespace-normal tabular-nums text-muted-foreground">{periodLabel(s)}</TableCell>
                  <TableCell className="hidden lg:table-cell text-right tabular-nums">{stayAmountLabel(s)}</TableCell>
                  <TableCell className="hidden sm:table-cell text-right">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {signBadge(s)}
                      {statusBadge(s, today)}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="gap-1.5 max-md:size-11"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <a href={contractHref(s)} target="_blank" rel="noopener" aria-label={`Mietvertrag ${s.contractNumber} öffnen`}>
                        <FileText />
                        <span className="max-md:sr-only">Vertrag</span>
                      </a>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
      <StayDialog
        stay={editing}
        open={editing !== null || creating !== null}
        onClose={() => {
          setEditing(null);
          setCreating(null);
        }}
        rooms={rooms}
        today={today}
        isAdmin={isAdmin}
        initialKind={creating ?? "SHORT"}
      />
    </Card>
  );
}
