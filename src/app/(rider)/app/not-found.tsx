import { RiderEntryLink } from "@/components/rider/rider-dead-end";

/**
 * Persönlicher Link, den es nicht (mehr) gibt, z. B. nach „Zugang
 * zurücksetzen“ an der Kasse: Die App auf dem Startbildschirm öffnet dann
 * weiter den alten Link. Statt der englischen Standardseite der Weg zum neuen.
 */
export default function RiderLinkNotFound() {
  return (
    <main className="rd-main">
      <p className="rd-label">Deine Saison</p>
      <h1 className="rd-display rd-h1">Link ungültig</h1>
      <p className="rd-soft" style={{ margin: 0 }}>
        Diesen Link gibt es nicht mehr. Das passiert zum Beispiel, wenn dein Zugang neu eingerichtet wurde. Fordere einen neuen Link an, dann bist du gleich wieder drin.
      </p>
      <RiderEntryLink>Neuen Link anfordern</RiderEntryLink>
      <p className="rd-muted" style={{ margin: 0 }}>
        Liegt die App auf deinem Startbildschirm? Dann speichere sie nach dem Anmelden einmal neu, damit sie den neuen Link öffnet.
      </p>
    </main>
  );
}
