import { NextResponse } from "next/server";
import { riderApiFamily } from "@/lib/rider-auth";
import { nativeProfile } from "@/lib/rider-native";
import { nativeJson, nativeView } from "@/lib/rider-native-api";
import { loadRiderPerson } from "@/lib/rider-person";
import { prisma } from "@/lib/prisma";
import { riderHelpUrl } from "@/lib/rider-account-text";
import { PASS_NAME } from "@/lib/rider-pass";

export const dynamic = "force-dynamic";

/** GET: Seite „Profil“ der nativen App (Person, Abo, Spitzname, Familie, Anmeldung, Rechtliches, Konto löschen). */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await nativeView(token, "profile");
  if ("error" in view) return view.error;
  const { rider, relation, profile } = view;
  const [family, person, mail] = await Promise.all([
    riderApiFamily(view),
    loadRiderPerson(token),
    // Nur die drei Angaben für „Hilfe“; scheitert die Abfrage, geht der Link zur Website.
    prisma.emailConfig
      .findUnique({ where: { accountId: rider.accountId }, select: { replyTo: true, fromEmail: true, websiteUrl: true } })
      .catch(() => null),
  ]);
  if (!person) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  return nativeJson(
    nativeProfile({
      token,
      rider,
      relation,
      person,
      auth: profile,
      members: family.members,
      childOfFamily: family.childOfFamily,
      helpUrl: riderHelpUrl(mail, PASS_NAME[rider.pass]),
      now: new Date(),
    }),
  );
}
