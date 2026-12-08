"use client";

import { useEffect, useRef, useState } from "react";
import { APP_ACCOUNT_DELETE as T } from "@/lib/rider-account-text";
import { clearRiderLocalData } from "@/lib/rider-local";
import { RiderPasswordInput } from "./rider-password-input";

/**
 * „App-Konto löschen“ am Ende des Profils. Erst die Taste, dann auf der Seite
 * die Erklärung, was gelöscht wird und was bleibt, und die Bestätigung (mit
 * Passwort, wenn eines gesetzt ist). Gelöscht wird nur, was in der App
 * gesammelt wurde (lib/rider-account-delete). Danach geht es zur Startseite
 * der App, lokal gespeicherte Seiten sind weg.
 */
export function RiderAccountDelete({ token, hasPassword, familyAdult }: { token: string; hasPassword: boolean; familyAdult: boolean }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const head = useRef<HTMLElement>(null);

  // Nach dem Öffnen steht der Fokus auf der Frage, damit Vorlesen und Tastatur dort weitermachen.
  useEffect(() => {
    if (open) head.current?.focus();
  }, [open]);

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/rider/${encodeURIComponent(token)}/auth/delete-account`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true, password: hasPassword ? password : undefined }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: unknown };
      if (!res.ok) {
        setError(typeof json.error === "string" ? json.error : "Das hat nicht geklappt.");
        setBusy(false);
        return;
      }
    } catch {
      setError("Keine Verbindung. Bitte noch einmal versuchen.");
      setBusy(false);
      return;
    }
    // Nichts von der Person bleibt auf dem Gerät: gespeicherte Seiten und kleine Merker der App.
    await clearRiderLocalData();
    try {
      for (const key of Object.keys(localStorage)) if (key.startsWith("rd-")) localStorage.removeItem(key);
      sessionStorage.clear();
    } catch {
      // Speicher gesperrt (Privatmodus): dann gibt es dort auch nichts.
    }
    // Bewusst ein ganzes Neuladen: Nichts aus dem Speicher der Seite soll die Löschung überleben.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/app?konto=geloescht");
  }

  if (!open) {
    return (
      <button type="button" className="rd-linkbtn rd-delete-open" onClick={() => setOpen(true)}>
        {T.title}
      </button>
    );
  }
  return (
    <form className="rd-card rd-delete" onSubmit={remove} aria-labelledby="rd-delete-head">
      <b id="rd-delete-head" ref={head} tabIndex={-1}>{T.question}</b>
      <span className="rd-soft">{T.intro}</span>
      <div>
        <div className="rd-label">{T.deletesTitle}</div>
        <ul className="rd-delete-list">
          {T.deletes.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </div>
      <div>
        <div className="rd-label">{T.keepsTitle}</div>
        <ul className="rd-delete-list">
          {T.keeps.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </div>
      {familyAdult && <span className="rd-muted">{T.familyNote}</span>}
      <span className="rd-muted">{T.after}</span>
      {hasPassword && (
        <div className="rd-field">
          <label htmlFor="rd-delete-pw">{T.passwordLabel}</label>
          <RiderPasswordInput id="rd-delete-pw" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </div>
      )}
      {error && <div className="rd-msg rd-msg-err" role="alert">{error}</div>}
      <div className="rd-row">
        <button type="submit" className="rd-btn rd-btn-danger rd-grow" disabled={busy || (hasPassword && !password)}>
          <span>{busy ? "Einen Moment …" : T.confirm}</span>
        </button>
        <button type="button" className="rd-btn rd-btn-ghost rd-grow" disabled={busy} onClick={() => { setOpen(false); setError(""); setPassword(""); }}>
          <span>{T.cancel}</span>
        </button>
      </div>
    </form>
  );
}
