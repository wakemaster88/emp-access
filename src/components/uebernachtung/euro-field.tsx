"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseEuroInput } from "@/lib/lodging-rules";

/** Feldhöhe in Dialogen: auf dem Handy 44 px (docs/design-regeln.md, Abschnitt 16). */
export const DIALOG_FIELD = "h-11 sm:h-9";

/** Betrag in Euro mit „€“ rechts im Feld; leer ist erlaubt, Unsinn wird rot. */
export function EuroField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const invalid = parseEuroInput(value) === undefined;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0,00"
          aria-invalid={invalid || undefined}
          className={`${DIALOG_FIELD} pr-8 text-right tabular-nums`}
        />
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
          €
        </span>
      </div>
    </div>
  );
}
