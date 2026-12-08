/**
 * Texte zu „App-Konto löschen“ und die Links zu Datenschutz, Impressum und
 * Hilfe. Ohne Datenbank und ohne React: dieselben Sätze stehen in der Web-App
 * (Profil) und kommen über `native/profile` in die native App.
 *
 * Umfang (Aaron, 08.12.2026): Gelöscht wird nur, was in der App gesammelt
 * wurde. Das Abo und alles, was vor Ort gezählt oder an der Kasse erfasst
 * wurde, bleibt. Die Regeln dazu stehen in lib/rider-account-delete.
 */
import { RIDER_WEBSITE } from "./rider-shop";

/** Rechtliches liegt auf der Website der Anlage. */
export const RIDER_LEGAL = {
  privacy: `${RIDER_WEBSITE}/datenschutz`,
  imprint: `${RIDER_WEBSITE}/impressum`,
} as const;

export interface RiderLink {
  id: "privacy" | "imprint" | "help";
  label: string;
  url: string;
}

/**
 * Ziel für „Hilfe“: die Antwortadresse aus den Mail-Einstellungen des Kontos
 * (nie eine no-reply-Adresse), sonst die Website. Die Adresse steht damit
 * nirgends im Code.
 */
export function riderHelpUrl(mail: { replyTo: string | null; fromEmail: string | null; websiteUrl: string | null } | null, subject: string): string {
  const usable = (a: string | null | undefined) => (a && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(a) && !/no-?reply/i.test(a) ? a : null);
  const address = usable(mail?.replyTo?.trim()) ?? usable(mail?.fromEmail?.trim());
  if (address) return `mailto:${address}?subject=${encodeURIComponent(subject)}`;
  const site = mail?.websiteUrl?.trim();
  return site && /^https:\/\//i.test(site) ? site : RIDER_WEBSITE;
}

/** Die drei Links unter „Rechtliches und Hilfe“. */
export function riderLinks(helpUrl: string): RiderLink[] {
  return [
    { id: "help", label: helpUrl.startsWith("mailto:") ? "Hilfe: schreib uns" : "Hilfe und Kontakt", url: helpUrl },
    { id: "privacy", label: "Datenschutz", url: RIDER_LEGAL.privacy },
    { id: "imprint", label: "Impressum", url: RIDER_LEGAL.imprint },
  ];
}

/** Sätze zu „App-Konto löschen“. */
export const APP_ACCOUNT_DELETE = {
  title: "App-Konto löschen",
  question: "App-Konto löschen?",
  intro: "Gelöscht wird, was du in der App angelegt hast. Dein Abo und alles, was am See gezählt wurde, bleibt.",
  deletesTitle: "Das wird gelöscht",
  deletes: [
    "Deine Anmeldung: E-Mail-Adresse, Passwort und Passkeys",
    "Spitzname, Profilbild und die Zustimmung zur Rangliste",
    "Deine Fotos und Stimmen in Challenges und deine Stimmen für die Musik",
    "Benachrichtigungen auf deinen Geräten",
    "Deine Verbindung zur Familie in der App",
  ],
  keepsTitle: "Das bleibt",
  keeps: [
    "Dein Abo und was dazu an der Kasse und beim Buchen gespeichert ist",
    "Starts, Besuchstage, Awards und Gutscheine",
    "Name, Geburtsdatum und das Foto von der Kasse",
  ],
  /** Nur für Erwachsene einer Familie. */
  familyNote: "Verwaltet danach niemand mehr eure Familie, löschen wir auch Spitzname, Profilbild, Challenge-Fotos und Stimmen der Kinder ohne eigenen Zugang.",
  after: "Dein bisheriger Link gilt danach nicht mehr. Mit deinem Abo kannst du dir jederzeit einen neuen Zugang einrichten.",
  passwordLabel: "Zur Bestätigung dein Passwort",
  confirm: "Endgültig löschen",
  cancel: "Abbrechen",
  done: "Dein App-Konto ist gelöscht. Abo und Statistik bleiben bei uns gespeichert.",
} as const;
