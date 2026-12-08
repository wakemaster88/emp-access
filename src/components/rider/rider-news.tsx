"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { NEWS_READ_COOKIE, newsReadValue, parseNewsRead } from "@/lib/rider-news-read";

export interface RiderNewsItem {
  id: number;
  title: string;
  text: string | null;
  /** „06.12.“ oder null. */
  dateText: string | null;
}

const MEGAPHONE = (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 11v3a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" />
  </svg>
);
const CHEVRON = (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9l6 6 6-6" />
  </svg>
);

/** Nach so vielen Sekunden auf dem Bildschirm gilt eine News als gelesen. */
const READ_AFTER_MS = 4000;
const KEEP_SECONDS = 180 * 24 * 60 * 60;

const subscribeNoop = () => () => {};

function readCookie(): number[] {
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${NEWS_READ_COOKIE}=`));
  return parseNewsRead(hit?.slice(NEWS_READ_COOKIE.length + 1));
}

function writeCookie(value: string): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${NEWS_READ_COOKIE}=${value}; Path=/; Max-Age=${KEEP_SECONDS}; SameSite=Lax${secure}`;
}

/**
 * News oben auf der Startseite. Eine neue News steht ausgeklappt da; war sie
 * einmal ein paar Sekunden zu sehen, zeigt die App sie ab dem nächsten Öffnen
 * nur noch als eine Zeile mit dem Titel. Tippen klappt sie wieder auf.
 *
 * `read` ist der Stand des Cookies beim Rendern auf dem Server. Kommt die Seite
 * aus dem lokalen Zwischenspeicher, gleicht der Browser mit dem Cookie ab.
 */
export function RiderNews({ items, read }: { items: RiderNewsItem[]; read: number[] }) {
  const isClient = useSyncExternalStore(subscribeNoop, () => true, () => false);
  // Stand beim Öffnen der Seite: bleibt stehen, damit nichts einklappt, während jemand liest.
  const atLoad = useMemo(() => (isClient ? readCookie() : null), [isClient]);
  const readIds = useMemo(() => new Set(atLoad ?? read), [atLoad, read]);
  const [toggled, setToggled] = useState<Record<number, boolean>>({});

  const unread = useMemo(() => (atLoad ? items.filter((n) => !atLoad.includes(n.id)).map((n) => n.id) : []), [atLoad, items]);
  const unreadKey = unread.join(".");
  useEffect(() => {
    if (!unreadKey) return;
    const ids = unreadKey.split(".").map(Number);
    const mark = () => {
      if (document.visibilityState === "visible") writeCookie(newsReadValue(readCookie(), ids));
    };
    const timer = window.setTimeout(mark, READ_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [unreadKey]);

  return (
    <>
      {items.map((n) => {
        const open = toggled[n.id] ?? !readIds.has(n.id);
        const toggle = () => {
          setToggled((t) => ({ ...t, [n.id]: !open }));
          // Von Hand eingeklappt heißt gelesen, auch vor Ablauf der Sekunden.
          if (open) writeCookie(newsReadValue(readCookie(), [n.id]));
        };
        return (
          <section key={n.id} className={`rd-card rd-news${open ? "" : " rd-news-min"}`} aria-label={`News: ${n.title}`}>
            <button type="button" className="rd-news-head" aria-expanded={open} onClick={toggle}>
              <span className="rd-news-icon">{MEGAPHONE}</span>
              {open ? (
                <>
                  <span className="rd-label rd-grow">News</span>
                  {n.dateText && <span className="rd-muted rd-news-date">{n.dateText}</span>}
                </>
              ) : (
                <b className="rd-grow rd-news-line">{n.title}</b>
              )}
              <span className={`rd-news-chev${open ? " rd-news-chev-open" : ""}`}>{CHEVRON}</span>
              <span className="rd-sr">{open ? "News einklappen" : "News aufklappen"}</span>
            </button>
            {open && (
              <>
                <b className="rd-news-title">{n.title}</b>
                {n.text && <span className="rd-soft">{n.text}</span>}
              </>
            )}
          </section>
        );
      })}
    </>
  );
}
