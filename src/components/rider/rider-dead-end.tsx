"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

const TOKEN = "[A-Za-z0-9_-]{16,64}";
const HOME_RE = new RegExp(`^/(?:app|beach)/${TOKEN}(?:/als/${TOKEN})?`);

/** Startseite der Person aus der Adresse, auch in der Familien-Ansicht (`…/als/<Person>`); sonst null. */
export function riderHomeFromPath(pathname: string): string | null {
  return HOME_RE.exec(pathname)?.[0] ?? null;
}

/** Einstieg der laufenden App: `/beach` im Beach Pass, sonst `/app`. */
export function riderEntryFromPath(pathname: string): string {
  return pathname === "/beach" || pathname.startsWith("/beach/") ? "/beach" : "/app";
}

/** Taste „Zum Start“ für Seiten, die ihre Adresse nicht vom Server bekommen (not-found, error). */
export function RiderHomeLink({ ghost = false }: { ghost?: boolean }) {
  const pathname = usePathname();
  const home = riderHomeFromPath(pathname) ?? riderEntryFromPath(pathname);
  return (
    <Link href={home} className={`rd-btn rd-btn-wide${ghost ? " rd-btn-ghost" : ""}`}>
      <span>Zum Start</span>
    </Link>
  );
}

/** Taste zum Einstieg der App, wo man sich einen neuen Link schicken lässt. */
export function RiderEntryLink({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <Link href={riderEntryFromPath(pathname)} className="rd-btn rd-btn-wide">
      <span>{children}</span>
    </Link>
  );
}

/**
 * Fehlerseite der Kunden-App (error.tsx): statt der englischen Standardseite
 * eine Erklärung im Look der App, mit neuem Versuch und Weg zum Start.
 */
export function RiderErrorView({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <>
      <h1 className="rd-display rd-h1">Da ging etwas schief</h1>
      <div className="rd-card rd-soft" role="alert">
        Die Seite konnte gerade nicht geladen werden. Versuch es noch einmal. Klappt es weiter nicht, hilft dir das Team an der Kasse.
      </div>
      <button type="button" className="rd-btn rd-btn-wide" onClick={() => retry()}>
        <span>Noch einmal versuchen</span>
      </button>
      <RiderHomeLink ghost />
    </>
  );
}
