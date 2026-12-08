"use client";

import { createElement, useEffect, useRef, useState } from "react";
import Script from "next/script";
import { ExternalLink } from "lucide-react";
import { ANNY_WIDGET } from "@/lib/rider-shop";

/** Adresse des Shops bei anny, für den Weg ohne eingebettetes Fenster. */
const SHOP_URL = `${ANNY_WIDGET.baseUrl}/b/de/${ANNY_WIDGET.organization}`;

/** So lange darf der Shop brauchen, bevor die App den Weg über den Browser nach vorn holt. */
const SLOW_MS = 10_000;

/** Ab dieser Höhe hat das anny-Widget sichtbar etwas aufgebaut. */
const WIDGET_MIN_PX = 100;

type ShopState = "loading" | "ready" | "slow" | "failed";

/**
 * Abo-Shop von anny.co, eingebettet über das offizielle anny-Widget
 * (`<a-organization-page>`, dasselbe wie auf tuttenbrocksee.com/shop). Das
 * Widget legt selbst ein iframe von embed.anny.co an und passt die Höhe an;
 * Buchen und Bezahlen laufen komplett bei anny.
 *
 * Bis das Fenster von anny steht, zeigt die weiße Fläche „Shop lädt …“ statt
 * nichts. Kommt es nicht (kein Netz, Skript gesperrt), sagt die Fläche das,
 * und der Link darunter öffnet denselben Shop im Browser.
 */
export function RiderAboShop() {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<ShopState>("loading");

  useEffect(() => {
    const el = box.current;
    const widget = el?.querySelector<HTMLElement>("a-organization-page");
    if (!el || !widget) return;
    let frame: HTMLIFrameElement | null = null;
    let settle = 0;
    const ready = () => setState((s) => (s === "failed" ? s : "ready"));
    // anny legt sein Fenster je nach Version in die Seite oder in einen eigenen Schattenbaum.
    const findFrame = () => el.querySelector("iframe") ?? widget.shadowRoot?.querySelector("iframe") ?? null;
    const look = () => {
      if (frame || settle) return;
      frame = findFrame();
      if (frame) {
        // Das Fenster zählt erst als da, wenn anny darin etwas geladen hat, spätestens nach vier Sekunden.
        frame.addEventListener("load", ready, { once: true });
        settle = window.setTimeout(ready, 4000);
      } else if (widget.offsetHeight >= WIDGET_MIN_PX) {
        // Fenster nicht einsehbar, aber das Widget hat Höhe bekommen: kurz warten, dann freigeben.
        settle = window.setTimeout(ready, 1500);
      }
    };
    look();
    const seen = new MutationObserver(look);
    seen.observe(el, { childList: true, subtree: true });
    const sized = new ResizeObserver(look);
    sized.observe(widget);
    const slow = window.setTimeout(() => setState((s) => (s === "loading" ? "slow" : s)), SLOW_MS);
    return () => {
      seen.disconnect();
      sized.disconnect();
      window.clearTimeout(slow);
      window.clearTimeout(settle);
      frame?.removeEventListener("load", ready);
    };
  }, []);

  const waiting = state !== "ready";

  return (
    <>
      <div ref={box} className="rd-shop" aria-busy={state === "loading"}>
        <Script src={ANNY_WIDGET.script} strategy="afterInteractive" onError={() => setState("failed")} />
        {waiting && (
          <div className="rd-shop-wait" role="status">
            {state === "loading" && (
              <>
                <span className="rd-shop-spin" aria-hidden />
                <span>Shop lädt …</span>
              </>
            )}
            {state === "slow" && <span>Der Shop braucht gerade länger. Du kannst ihn auch im Browser öffnen.</span>}
            {state === "failed" && <span>Der Shop lässt sich hier gerade nicht laden. Öffne ihn im Browser.</span>}
          </div>
        )}
        {createElement("a-organization-page", {
          "base-url": ANNY_WIDGET.baseUrl,
          organization: ANNY_WIDGET.organization,
          locale: "de",
          "default-list": ANNY_WIDGET.list,
          "hide-organization-header": "true",
          "hide-resource-header": "false",
          "primary-color": "#1a6d73",
          "primary-color-rgb": "26, 109, 115",
          "primary-color-hover": "#155a60",
          "primary-background": "#ffffff",
          "nav-height": "0px",
        })}
        <noscript>
          <a href={SHOP_URL}>Abos bei anny öffnen</a>
        </noscript>
      </div>
      <a
        className={state === "slow" || state === "failed" ? "rd-btn rd-btn-wide" : "rd-btn rd-btn-ghost rd-btn-wide"}
        href={SHOP_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        <span className="rd-btn-ico">
          <ExternalLink size={16} aria-hidden />
          Shop im Browser öffnen
        </span>
      </a>
    </>
  );
}
