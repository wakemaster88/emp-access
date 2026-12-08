/**
 * „App-Konto löschen“ in der Kunden-App.
 *
 * Umfang (Aaron, 08.12.2026): Das Löschen beschränkt sich auf die in der App
 * gesammelten Daten, nicht auf das Abo oder vor Ort gesammelte Daten.
 *
 * Gelöscht wird:
 *  - die Anmeldung: bestätigte Adresse, Passwort, Passkeys, alle Sitzungen,
 *    der persönliche Link (neues Token) und die Push-Abos der Geräte,
 *  - Spitzname, Zustimmung zur Rangliste und das in der App gewählte Profilbild,
 *  - Fotos und Stimmen in Challenges, Stimmen für die Musik,
 *  - die Zugehörigkeit zur Familie in der App.
 *
 * Es bleibt:
 *  - Abo und Tickets, Kundenkonto, Bändchen,
 *  - Scans, Starts und Besuchstage (`RiderDayStat`), Awards und Gutscheine
 *    (hängen am Ticket), genutzte Skills und vergebene Geschenke,
 *  - Name, Geburtsdatum und das Foto von der Kasse.
 *
 * Statistik löschen gibt es nicht (Aaron, 20.11.2026). Hängt an der Person
 * nichts davon (kein Ticket, kein Kundenkonto, kein Bändchen), verschwindet
 * die ganze Zeile.
 */
import { deleteBlobs } from "./blob-store";
import { prisma } from "./prisma";
import { newRiderToken } from "./rider-app";
import { resetRiderLoginLocks } from "./rider-auth";
import { tidyFamily } from "./rider-family";

export interface DeletePlanInput {
  me: { id: number; familyId: number | null; familyAdult: boolean; customerId: number | null; tickets: number; chips: number };
  /** Alle Mitglieder der Familie (mit oder ohne die Person selbst). */
  family: Array<{ id: number; familyAdult: boolean; hasLogin: boolean }>;
}

export interface DeletePlan {
  /** Die Zeile der Person ganz löschen (an ihr hängt nichts von der Anlage), sonst nur die App-Daten leeren. */
  removeRow: boolean;
  /**
   * Kinder ohne eigenen Zugang, deren App-Daten mitgehen: Geht die letzte
   * Erwachsene der Familie, könnte sonst niemand mehr ihren Spitznamen oder
   * ihre Challenge-Fotos ändern oder löschen.
   */
  clearChildren: number[];
}

/** Was beim Löschen passiert; reine Funktion, damit sich die Regeln testen lassen. */
export function planAppAccountDelete({ me, family }: DeletePlanInput): DeletePlan {
  const others = family.filter((m) => m.id !== me.id);
  const lastAdult = me.familyId != null && me.familyAdult && !others.some((m) => m.familyAdult);
  return {
    removeRow: me.tickets === 0 && me.chips === 0 && me.customerId == null,
    clearChildren: lastAdult ? others.filter((m) => !m.familyAdult && !m.hasLogin).map((m) => m.id) : [],
  };
}

/**
 * Löscht die in der App gesammelten Daten einer Person. Antwort: ob die ganze
 * Zeile gelöscht wurde, oder null, wenn es die Person nicht gibt.
 */
export async function deleteRiderAppAccount(profileId: number, accountId: number): Promise<{ removed: boolean } | null> {
  const me = await prisma.riderProfile.findFirst({
    where: { id: profileId, accountId },
    select: { id: true, familyId: true, familyAdult: true, customerId: true, _count: { select: { tickets: true, chips: true } } },
  });
  if (!me) return null;
  const family =
    me.familyId != null
      ? await prisma.riderProfile.findMany({
          where: { familyId: me.familyId, accountId },
          select: { id: true, familyAdult: true, email: true, passwordHash: true, _count: { select: { passkeys: true } } },
        })
      : [];
  const plan = planAppAccountDelete({
    me: { id: me.id, familyId: me.familyId, familyAdult: me.familyAdult, customerId: me.customerId, tickets: me._count.tickets, chips: me._count.chips },
    family: family.map((m) => ({ id: m.id, familyAdult: m.familyAdult, hasLogin: m.email != null || m.passwordHash != null || m._count.passkeys > 0 })),
  });
  const ids = [me.id, ...plan.clearChildren];
  // Die Bilder der Challenge-Fotos liegen im Blob-Speicher: Pfade vor dem Löschen der Zeilen merken.
  const photos = await prisma.challengeEntry.findMany({
    where: { accountId, profileId: { in: ids } },
    select: { imageBlob: true, thumbBlob: true },
  });

  const removed = await prisma.$transaction(async (tx) => {
    await tx.riderPasskey.deleteMany({ where: { accountId, profileId: me.id } });
    await tx.riderPushSubscription.deleteMany({ where: { accountId, profileId: { in: ids } } });
    await tx.riderMusicVote.deleteMany({ where: { accountId, profileId: { in: ids } } });
    await tx.challengeVote.deleteMany({ where: { accountId, profileId: { in: ids } } });
    await tx.challengeEntry.deleteMany({ where: { accountId, profileId: { in: ids } } });
    // Kinder ohne eigenen Zugang: App-Daten leeren. Auch ihr Link wird neu, er stand in den Adressen der Familienansicht.
    for (const id of plan.clearChildren) {
      await tx.riderProfile.updateMany({
        where: { accountId, id },
        data: { token: newRiderToken(), sessionVersion: { increment: 1 }, nickname: null, showInRanking: false, photo: null, lastSeenAt: null },
      });
    }
    if (plan.removeRow) {
      // Nur, wenn bis jetzt nichts dazugekommen ist.
      const gone = await tx.riderProfile.deleteMany({
        where: { id: me.id, accountId, customerId: null, tickets: { none: {} }, chips: { none: {} } },
      });
      if (gone.count === 1) return true;
    }
    await tx.riderProfile.updateMany({
      where: { id: me.id, accountId },
      data: {
        // Neues Token: der bisherige Link und alle Sitzungen enden.
        token: newRiderToken(),
        sessionVersion: { increment: 1 },
        email: null,
        passwordHash: null,
        loginFailures: 0,
        loginLockedUntil: null,
        nickname: null,
        showInRanking: false,
        photo: null,
        lastSeenAt: null,
        familyId: null,
        familyAdult: false,
      },
    });
    return false;
  });

  await resetRiderLoginLocks(me.id);
  await deleteBlobs(photos.flatMap((p) => [p.imageBlob, p.thumbBlob]));
  // Ohne Erwachsene oder mit nur einem Mitglied löst sich die Familie auf.
  if (me.familyId != null) await tidyFamily(me.familyId, accountId);
  console.log(`[rider] account=${accountId} App-Konto gelöscht (Person ${me.id}, ${removed ? "ganz" : "App-Daten"})`);
  return { removed };
}
