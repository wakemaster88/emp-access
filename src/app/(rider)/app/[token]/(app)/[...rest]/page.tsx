import { notFound } from "next/navigation";

/**
 * Jede unbekannte Adresse unterhalb der eigenen App (`/app/<token>/…`) landet
 * auf der „Nicht gefunden“-Seite der App statt auf der weißen Standardseite.
 */
export default function RiderUnknownPage() {
  notFound();
}
