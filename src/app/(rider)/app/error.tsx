"use client";

import { RiderErrorView } from "@/components/rider/rider-dead-end";

/** Fehler außerhalb des angemeldeten Teils (Anmeldung, Einladung, Willkommen). */
export default function RiderError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="rd-main">
      <RiderErrorView error={error} retry={retry} />
    </main>
  );
}
