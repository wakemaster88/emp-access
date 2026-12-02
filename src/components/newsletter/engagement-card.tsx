import { MailOpen, MousePointerClick, Percent, Smartphone } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { percent, type EngagementSummary } from "@/lib/newsletter/stats";
import { OpensChart, type OpensPoint } from "./opens-chart";

export interface LinkRow {
  label: string;
  /** Kurz: Rechner und Pfad ohne Zusätze. */
  short: string;
  url: string;
  mails: number;
  clicks: number;
}

const nf = new Intl.NumberFormat("de-DE");

/** Öffnungen und Klicks einer Aussendung (Detailseite). */
export function EngagementCard({
  engagement,
  links,
  chart,
  later,
}: {
  engagement: EngagementSummary;
  links: LinkRow[];
  chart: OpensPoint[];
  /** Erste Öffnungen nach dem Zeitraum des Diagramms. */
  later: number;
}) {
  const e = engagement;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MailOpen className="h-4 w-4 shrink-0 text-primary" />
          Öffnungen und Klicks
        </CardTitle>
        <CardDescription>
          Anonym gezählt: je Mail, nicht je Person. Bezug sind die {nf.format(e.base)} zugestellten Mails.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {!e.tracked ? (
          <p className="text-[13px] text-muted-foreground">
            Für diese Aussendung gibt es keine Öffnungszahlen. Sie ging raus, bevor emp-access gezählt hat, oder das
            Zählen war in den Einstellungen aus. Rückwirkend lässt sich das nicht nachholen.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatCard
                variant="tile"
                size="sm"
                label="Geöffnet"
                value={e.opened}
                icon={MailOpen}
                tone="success"
                progress={e.base ? e.opened / e.base : undefined}
                hint={percent(e.opened, e.base)}
              />
              <StatCard
                variant="tile"
                size="sm"
                label="Nur Apple Mail"
                value={e.appleOnly}
                icon={Smartphone}
                tone="neutral"
                hint={e.appleOnly ? `zusammen bis ${percent(e.opened + e.appleOnly, e.base)}` : "keine"}
              />
              <StatCard
                variant="tile"
                size="sm"
                label="Geklickt"
                value={e.clicked}
                icon={MousePointerClick}
                tone="primary"
                progress={e.base ? e.clicked / e.base : undefined}
                hint={percent(e.clicked, e.base)}
              />
              <StatCard
                variant="tile"
                size="sm"
                label="Klicks der Öffner"
                value={percent(e.clicked, e.opened)}
                icon={Percent}
                tone="info"
                hint="geklickt von geöffnet"
              />
            </div>

            <div className="space-y-2">
              <p className="text-sm font-semibold text-foreground">Erste Öffnungen je Stunde</p>
              {e.opened === 0 ? (
                <p className="text-[13px] text-muted-foreground">Noch keine Öffnung gezählt.</p>
              ) : (
                <>
                  <div
                    className="h-40 w-full"
                    role="img"
                    aria-label={`Erste Öffnungen je Stunde, meiste ${nf.format(Math.max(...chart.map((p) => p.count)))} in einer Stunde`}
                  >
                    <OpensChart data={chart} />
                  </div>
                  {later > 0 && (
                    <p className="text-xs text-muted-foreground">Danach noch {nf.format(later)} zum ersten Mal geöffnet.</p>
                  )}
                </>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-sm font-semibold text-foreground">Klicks je Link</p>
              {links.length === 0 ? (
                <p className="text-[13px] text-muted-foreground">Noch kein Klick.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {links.map((l) => (
                    <li key={l.url} className="flex min-h-11 items-center justify-between gap-3 py-2">
                      <div className="min-w-0">
                        <p className="break-words text-[13px] font-medium text-foreground">{l.label}</p>
                        <a
                          href={l.url}
                          target="_blank"
                          rel="noreferrer"
                          className="block break-all text-xs text-muted-foreground hover:underline"
                        >
                          {l.short}
                        </a>
                      </div>
                      <div className="shrink-0 text-right text-[13px] tabular-nums">
                        <p className="font-semibold text-foreground">
                          {nf.format(l.mails)} {l.mails === 1 ? "Mail" : "Mails"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {nf.format(l.clicks)} {l.clicks === 1 ? "Klick" : "Klicks"}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <p className="text-xs text-muted-foreground">
              Richtwert: Apple Mail lädt Bilder schon beim Zustellen, solche Mails stehen unter „Nur Apple Mail“. Outlook
              und manche Firmen-Postfächer zeigen Bilder erst nach Erlaubnis, dort zählt erst der Klick. Virenscanner
              und Link-Vorschauen zählen nicht, soweit sie erkennbar sind.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
