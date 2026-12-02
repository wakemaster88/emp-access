import { BedDouble, CalendarDays, Settings2 } from "lucide-react";
import { SegmentedLinks } from "@/components/ui/segmented-links";

export type UebernachtungTab = "belegung" | "zimmer" | "einstellungen";

/** Umschalter Belegung, Zimmer und (nur Verwaltung) Einstellungen. */
export function UebernachtungTabs({ value, isAdmin }: { value: UebernachtungTab; isAdmin: boolean }) {
  return (
    <SegmentedLinks
      aria-label="Übernachtung"
      value={value}
      options={[
        { value: "belegung", label: "Belegung", icon: CalendarDays, href: "/uebernachtung" },
        { value: "zimmer", label: "Zimmer", icon: BedDouble, href: "/uebernachtung/zimmer" },
        ...(isAdmin
          ? [{ value: "einstellungen" as const, label: "Einstellungen", icon: Settings2, href: "/uebernachtung/einstellungen" }]
          : []),
      ]}
    />
  );
}
