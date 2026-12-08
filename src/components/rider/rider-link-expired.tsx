"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { APP_ACCOUNT_DELETE } from "@/lib/rider-account-text";

/**
 * Hinweis auf `/app?link=abgelaufen` und `/app?konto=geloescht`. Im Browser
 * gelesen, damit `/app` statisch bleibt; schwebt oben über der Seite, damit
 * nach dem Laden nichts verrutscht (Lighthouse 21.11.2026: CLS 0,15 als Block
 * im Fluss). Oben und zum Schließen, damit er das E-Mail-Feld weiter unten
 * nicht verdeckt.
 */
export function RiderLinkExpired() {
  const query = useSearchParams();
  const expired = query.get("link") === "abgelaufen";
  const deleted = query.get("konto") === "geloescht";
  const [open, setOpen] = useState(true);
  if ((!expired && !deleted) || !open) return null;
  return (
    <div className="rd-install rd-install-top rd-update" role="region" aria-label={deleted ? "App-Konto gelöscht" : "Link abgelaufen"}>
      <div className="rd-install-card rd-expired-card">
        <span className="rd-grow" role={deleted ? "status" : "alert"}>
          {deleted
            ? APP_ACCOUNT_DELETE.done
            : "Dieser Link gilt nicht mehr. Fordere unten einfach einen neuen an."}
        </span>
        <button type="button" className="rd-install-close" onClick={() => setOpen(false)} aria-label="Hinweis schließen">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </div>
  );
}
