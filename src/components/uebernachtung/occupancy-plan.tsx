import { BedDouble } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  STAY_KIND_SHORT,
  addDays,
  formatRange,
  formatYmd,
  occupiesNight,
  type RoomRow,
  type StayRow,
} from "@/lib/lodging-rules";
import { cn } from "@/lib/utils";

const WEEKDAY = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

/** Zelle je Kind: Einzel kräftig, Dauer hell, frei als leere Kachel. */
const CELL = {
  SHORT: "bg-primary/75",
  LONG: "bg-primary/30",
  free: "bg-glass-tile ring-1 ring-inset ring-glass-border",
} as const;

/**
 * Belegungsplan: je Zimmer eine Zeile, je Nacht eine Zelle, ab heute
 * `days` Tage. Rein zur Ansicht; bearbeitet wird in der Liste darunter.
 * Auf dem Handy (360 px) passen 14 Zellen neben einen kurzen Namen.
 */
export function OccupancyPlan({ rooms, stays, today, days = 14 }: { rooms: RoomRow[]; stays: StayRow[]; today: string; days?: number }) {
  const dates = Array.from({ length: days }, (_, i) => addDays(today, i));
  const last = dates[dates.length - 1];
  const active = stays.filter((s) => s.status === "CONFIRMED");
  // Inaktive Zimmer nur, wenn sie im Zeitraum noch belegt sind.
  const visible = rooms.filter(
    (r) => r.active || active.some((s) => s.roomId === r.id && dates.some((d) => occupiesNight(s, d))),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Belegung nächste {days} Tage</CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{formatRange(today, last)}</span>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className={cn("size-2.5 rounded-[3px]", CELL.SHORT)} />Einzel</span>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className={cn("size-2.5 rounded-[3px]", CELL.LONG)} />Dauer</span>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className={cn("size-2.5 rounded-[3px]", CELL.free)} />frei</span>
        </CardDescription>
      </CardHeader>
      <CardContent>
        {visible.length === 0 ? (
          <EmptyState size="sm" icon={BedDouble} title="Noch keine Zimmer angelegt." description="Lege unter „Zimmer“ das erste Zimmer an." />
        ) : (
          <div className="grid grid-cols-[minmax(0,4.5rem)_repeat(14,minmax(0,1fr))] items-center gap-x-[3px] gap-y-1.5 sm:grid-cols-[minmax(0,9rem)_repeat(14,minmax(0,1fr))] sm:gap-x-1">
            <span aria-hidden />
            {dates.map((d) => {
              const wd = new Date(`${d}T12:00:00Z`).getUTCDay();
              return (
                <span
                  key={d}
                  aria-hidden
                  className={cn(
                    "flex flex-col items-center text-[10px] leading-tight tabular-nums text-muted-foreground",
                    d === today && "font-semibold text-primary",
                  )}
                >
                  <span className="max-sm:hidden">{WEEKDAY[wd]}</span>
                  <span className="sm:hidden">{WEEKDAY[wd].slice(0, 1)}</span>
                  <span>{d.slice(8, 10)}</span>
                </span>
              );
            })}
            {visible.map((room) => {
              const roomStays = active.filter((s) => s.roomId === room.id);
              const inWindow = roomStays.filter((s) => dates.some((d) => occupiesNight(s, d)));
              return (
                <div key={room.id} className="contents">
                  <span className="truncate pr-1 text-xs font-medium text-foreground sm:text-sm" title={room.name}>
                    {room.name}
                    <span className="sr-only">
                      {inWindow.length === 0
                        ? ": frei"
                        : `: ${inWindow.map((s) => `${s.firstName} ${s.lastName} ${formatRange(s.startDate, s.endDate)}`).join("; ")}`}
                    </span>
                  </span>
                  {dates.map((d) => {
                    const here = roomStays.filter((s) => occupiesNight(s, d));
                    const kind = here.some((s) => s.kind === "SHORT") ? "SHORT" : here.length > 0 ? "LONG" : null;
                    const title = here.length
                      ? `${formatYmd(d, { weekday: true, year: false })} ${here.map((s) => `${s.firstName} ${s.lastName} (${STAY_KIND_SHORT[s.kind]})`).join(", ")}`
                      : `${formatYmd(d, { weekday: true, year: false })} frei`;
                    return <span key={d} aria-hidden title={title} className={cn("h-7 rounded-[4px]", CELL[kind ?? "free"])} />;
                  })}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
