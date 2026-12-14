import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCampaignColor, parseCampaignInput } from "./campaign-input";

test("parseCampaignColor: leer = Standard, sonst #RRGGBB klein", () => {
  assert.equal(parseCampaignColor(undefined), null);
  assert.equal(parseCampaignColor("  "), null);
  assert.equal(parseCampaignColor(" #B91C1C "), "#b91c1c");
  assert.deepEqual(parseCampaignColor("#b91c1"), { error: "Farbe: als #RRGGBB, z. B. #b91c1c" });
  assert.deepEqual(parseCampaignColor("red"), { error: "Farbe: als #RRGGBB, z. B. #b91c1c" });
});

test("parseCampaignInput: Farbe wird mitgenommen, falsche Farbe abgelehnt", () => {
  const ok = parseCampaignInput({ subject: "Weihnachten", brandColor: "#b91c1c", blocks: [], groupIds: [] });
  assert.ok(!("error" in ok));
  assert.equal(ok.brandColor, "#b91c1c");
  const none = parseCampaignInput({ subject: "Ferienkurs", blocks: [] });
  assert.ok(!("error" in none));
  assert.equal(none.brandColor, null);
  assert.deepEqual(parseCampaignInput({ subject: "X", brandColor: "rot", blocks: [] }), { error: "Farbe: als #RRGGBB, z. B. #b91c1c" });
});
