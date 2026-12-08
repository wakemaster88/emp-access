import { NextResponse } from "next/server";
import { riderApiFamily } from "@/lib/rider-auth";
import { nativeProfile } from "@/lib/rider-native";
import { nativeJson, nativeView } from "@/lib/rider-native-api";
import { loadRiderPerson } from "@/lib/rider-person";

export const dynamic = "force-dynamic";

/** GET: Seite „Profil“ der nativen App (Person, Abo, Spitzname, Familie, Anmeldung). */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await nativeView(token, "profile");
  if ("error" in view) return view.error;
  const { rider, relation, profile } = view;
  const [family, person] = await Promise.all([riderApiFamily(view), loadRiderPerson(token)]);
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
      now: new Date(),
    }),
  );
}
