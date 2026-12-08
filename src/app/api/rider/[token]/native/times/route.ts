import { NextRequest } from "next/server";
import { berlinYmd } from "@/lib/berlin-day";
import { calendarMonth, calendarMonthKey } from "@/lib/rider-calendar";
import { nativeTimes } from "@/lib/rider-native";
import { nativeJson, nativeView } from "@/lib/rider-native-api";
import { loadRiderSchedules } from "@/lib/rider-opening";

export const dynamic = "force-dynamic";

/** GET: Öffnungszeiten als Monatskalender (`?monat=YYYY-MM&bereich=<id>`), Lift bzw. Strandbad zuerst. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await nativeView(token, "times");
  if ("error" in view) return view.error;
  const { rider } = view;
  const query = request.nextUrl.searchParams;
  const schedules = await loadRiderSchedules(rider.accountId, rider.pass === "BEACH" ? "BEACH" : "LIFT");
  const today = berlinYmd(new Date());
  const schedule = schedules.find((s) => String(s.id) === query.get("bereich")) ?? schedules[0] ?? null;
  const month = schedule ? calendarMonth(schedule.spec, calendarMonthKey(query.get("monat") ?? undefined, today), today) : null;
  return nativeJson(nativeTimes({ schedules, schedule, month, today }));
}
