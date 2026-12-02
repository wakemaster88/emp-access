/**
 * Klingel an der DoorBird als Signal für andere Hub-Teile (Lieferdienst am
 * Tor, delivery.ts), ohne dass doorbird.ts diese importieren muss.
 *
 * Merkt sich außerdem, wann der Hub für einen Lieferdienst geöffnet hat:
 * Das Telegram-Foto zur Klingel (doorbird.ts) sagt dann „Tor automatisch
 * geöffnet“ statt nach dem Öffnen zu fragen.
 */

type Listener = (doorbirdId: number, at: number) => void;

const lastRing = new Map<number, number>();
const listeners: Listener[] = [];
const deliveryOpens = new Map<number, { brand: string; ok: boolean; at: number }>();

/** Klingel an einer DoorBird (aus monitor.cgi). Fehler eines Empfängers stören die anderen nicht. */
export function noteDoorbell(doorbirdId: number, at = Date.now()): void {
  lastRing.set(doorbirdId, at);
  for (const l of listeners) {
    try {
      l(doorbirdId, at);
    } catch {
      /* Empfänger loggt selbst */
    }
  }
}

export function lastDoorbellAt(doorbirdId: number): number | null {
  return lastRing.get(doorbirdId) ?? null;
}

export function onDoorbell(listener: Listener): void {
  listeners.push(listener);
}

const pending = new Map<number, Promise<{ brand: string; ok: boolean }>>();

/** Öffnung (oder Versuch) für einen Lieferdienst an dieser DoorBird. */
export function noteDeliveryOpen(doorbirdId: number, brand: string, ok: boolean, at = Date.now()): void {
  deliveryOpens.set(doorbirdId, { brand, ok, at });
}

/**
 * Laufende Lieferdienst-Öffnung anmelden (Ergebnis true = offen). Wer
 * währenddessen fragt (deliveryOpenNear), wartet auf das Ergebnis.
 */
export function trackDeliveryOpen(doorbirdId: number, brand: string, opening: Promise<boolean>): void {
  const at = Date.now();
  const done = opening.then(
    (ok) => ok,
    () => false
  ).then((ok) => {
    noteDeliveryOpen(doorbirdId, brand, ok, at);
    if (pending.get(doorbirdId) === done) pending.delete(doorbirdId);
    return { brand, ok };
  });
  pending.set(doorbirdId, done);
}

/**
 * Lieferdienst-Öffnung an dieser DoorBird: läuft sie gerade, höchstens
 * `waitMs` auf das Ergebnis warten; sonst die letzte aus `withinMs`.
 */
export async function deliveryOpenNear(
  doorbirdId: number,
  withinMs: number,
  waitMs = 10_000
): Promise<{ brand: string; ok: boolean } | null> {
  const p = pending.get(doorbirdId);
  if (p) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>((res) => {
      timer = setTimeout(() => res(null), waitMs);
    });
    try {
      return await Promise.race([p, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
  return recentDeliveryOpen(doorbirdId, withinMs);
}

/** Lieferdienst-Öffnung an dieser DoorBird in den letzten `withinMs`. */
export function recentDeliveryOpen(
  doorbirdId: number,
  withinMs: number,
  now = Date.now()
): { brand: string; ok: boolean } | null {
  const e = deliveryOpens.get(doorbirdId);
  return e && now - e.at >= 0 && now - e.at <= withinMs ? { brand: e.brand, ok: e.ok } : null;
}
