"use client";

import { RiderErrorView } from "@/components/rider/rider-dead-end";

/** Fehler auf einer Seite der App: die Leiste bleibt stehen, die Seite erklärt sich. */
export default function RiderPageError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RiderErrorView error={error} retry={retry} />;
}
