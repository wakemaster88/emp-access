/**
 * Gemeinsame Teile der Challenge-Karten (Seite „Challenges“ und Startseite):
 * Zeit-Marke, Regeltext und Gewinn-Kasten.
 */
import { Gift } from "lucide-react";
import type { RiderChallenge } from "@/lib/rider-challenges";
import { challengeRuleText, challengeStandText, challengeTimeText } from "@/lib/rider-challenge-text";

// Die Texte stehen in lib/rider-challenge-text (auch für die native App).
export { challengeRuleText, challengeStandText, challengeTimeText };

/** Gewinn als hervorgehobener Kasten, die Regel klein darunter; ohne Gewinn nur die Regel. */
export function ChallengePrize({ c }: { c: RiderChallenge }) {
  if (!c.voucherLabel && !c.skillLabel) return <div className="rd-muted">{challengeRuleText(c)}</div>;
  return (
    <div className="rd-prize">
      <Gift className="rd-prize-icon" aria-hidden />
      <div className="rd-grow">
        <div className="rd-label">{c.won ? "Dein Gewinn" : "Gewinn"}</div>
        {c.voucherLabel && <b>{c.voucherLabel}</b>}
        {c.skillLabel && <b>Skill: {c.skillLabel}</b>}
        <div className="rd-muted">{challengeRuleText(c)}</div>
      </div>
    </div>
  );
}
