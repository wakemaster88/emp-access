import { RiderHomeLink } from "@/components/rider/rider-dead-end";

/** Award, Gutschein oder Seite gibt es nicht (mehr): Erklärung in der App, die Leiste bleibt. */
export default function RiderPageNotFound() {
  return (
    <>
      <h1 className="rd-display rd-h1">Nicht gefunden</h1>
      <div className="rd-card rd-soft">
        Diese Seite gibt es nicht oder nicht mehr. Vielleicht wurde der Award oder Gutschein inzwischen entfernt.
      </div>
      <RiderHomeLink />
    </>
  );
}
