/**
 * Verknüpfung der Domain mit der nativen iOS-App (Ordner `ios/`), ausgeliefert
 * unter `/.well-known/apple-app-site-association`.
 *
 * - `applinks`: Der Link aus der Anmelde-Mail (`/app/mail/…`) öffnet die App
 *   statt Safari, wenn sie installiert ist. Einladungen in eine Familie
 *   (`?familie=`) bleiben im Browser, die native App kennt sie noch nicht.
 * - `webcredentials`: Passkeys und gespeicherte Passwörter der Domain gelten
 *   auch in der App.
 *
 * Welche App gemeint ist, steht in `IOS_APP_IDS` (Team-ID und Bundle-ID,
 * z. B. `ABCDE12345.de.beispiel.ridepass`, mehrere durch Komma). Das ist kein
 * Geheimnis: Apple liest die Datei öffentlich. Ohne den Wert gibt es die
 * Datei nicht (404), die Web-App bleibt davon unberührt.
 */

const APP_ID = /^[A-Z0-9]{10}\.[A-Za-z0-9][A-Za-z0-9.-]{0,154}$/;

export function iosAppIds(env: Partial<Record<string, string>> = process.env): string[] {
  return [...new Set((env.IOS_APP_IDS ?? "").split(",").map((v) => v.trim()).filter((v) => APP_ID.test(v)))];
}

export interface AppleAppSiteAssociation {
  applinks: { details: Array<{ appIDs: string[]; components: Array<Record<string, unknown>> }> };
  webcredentials: { apps: string[] };
}

export function appleAppSiteAssociation(appIds: string[]): AppleAppSiteAssociation | null {
  if (appIds.length === 0) return null;
  const mail = (prefix: string) => [
    { "/": `${prefix}/mail/*`, "?": { familie: "?*" }, exclude: true, comment: "Einladung in eine Familie: bleibt im Browser" },
    { "/": `${prefix}/mail/*`, comment: "Link aus der Anmelde-Mail" },
  ];
  return {
    applinks: { details: [{ appIDs: appIds, components: [...mail("/app"), ...mail("/beach")] }] },
    webcredentials: { apps: appIds },
  };
}
