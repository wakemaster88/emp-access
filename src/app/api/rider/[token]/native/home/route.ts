import { loadMusicVoteView } from "@/lib/music-vote";
import { riderApiFamily } from "@/lib/rider-auth";
import { loadRiderBirthday } from "@/lib/rider-birthday";
import { loadRiderChallenges } from "@/lib/rider-challenges";
import { loadRiderHoliday } from "@/lib/rider-holiday";
import { homeAir, homeBeachOccupancy, homeBeachOpening, homeOccupancy, homeOffers, homeOpening, homeWater } from "@/lib/rider-home-cache";
import { kontoRidersFor } from "@/lib/rider-konto";
import { nativeHome } from "@/lib/rider-native";
import { nativeJson, nativeView } from "@/lib/rider-native-api";
import { loadRiderSkills } from "@/lib/rider-skills";

export const dynamic = "force-dynamic";

/**
 * GET: Start, Awards und Gutscheine der nativen App in einer Antwort
 * (dieselben Daten wie die Startseite `/app/<token>`, lib/rider-native).
 * Die App hält sie lokal vor und lädt beim Öffnen und beim Herunterziehen neu.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await nativeView(token, "home");
  if ("error" in view) return view.error;
  const { rider, relation, viewer } = view;

  const [news, offers, challenges, occupancy, opening, family, beach, air, water, holiday, musicVote, skills, birthday, beachOpening, konto] =
    await Promise.all([
      homeOffers(rider.accountId, rider.pass, "NEWS"),
      homeOffers(rider.accountId, rider.pass, "OFFER"),
      loadRiderChallenges(rider),
      homeOccupancy(rider.accountId).catch(() => null),
      homeOpening(rider.accountId).catch(() => null),
      riderApiFamily(view),
      homeBeachOccupancy(rider.accountId).catch(() => null),
      homeAir(rider.accountId).catch(() => null),
      homeWater(rider.accountId).catch(() => null),
      loadRiderHoliday(rider).catch((e) => {
        console.error("[rider-holiday]", e);
        return null;
      }),
      loadMusicVoteView(rider.accountId, rider.profileId).catch(() => null),
      loadRiderSkills(rider).catch((e) => {
        console.error("[rider-skills]", e);
        return [];
      }),
      loadRiderBirthday(rider).catch((e) => {
        console.error("[rider-birthday]", e);
        return null;
      }),
      rider.pass === "BEACH" ? homeBeachOpening(rider.accountId).catch(() => null) : Promise.resolve(null),
      // Neue Abos des Kundenkontos ohne Fahrer: nur im eigenen Profil fragen.
      relation === "self" ? kontoRidersFor(rider.profileId) : Promise.resolve(null),
    ]);

  return nativeJson(
    nativeHome({
      token,
      rider,
      relation,
      viewerToken: viewer.token,
      members: family.members,
      news,
      offers,
      challenges,
      occupancy,
      opening,
      beach,
      beachOpening,
      air,
      water,
      holiday,
      birthday,
      musicVote,
      skills,
      konto,
      now: new Date(),
    }),
  );
}
