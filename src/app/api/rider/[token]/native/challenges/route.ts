import { mayVote } from "@/lib/challenge-voting";
import { loadRiderChallenges } from "@/lib/rider-challenges";
import { nativeChallenges } from "@/lib/rider-native";
import { nativeJson, nativeView } from "@/lib/rider-native-api";

export const dynamic = "force-dynamic";

/** GET: Seite „Challenges“ der nativen App (laufend, demnächst, beendet; mit Rangliste und Abstimmung). */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await nativeView(token, "challenges");
  if ("error" in view) return view.error;
  const { rider, relation, profile } = view;
  const [challenges, eligible] = await Promise.all([
    loadRiderChallenges(rider),
    relation === "self" ? mayVote(profile) : Promise.resolve(false),
  ]);
  return nativeJson(nativeChallenges({ rider, challenges, relation, eligible, now: new Date() }));
}
