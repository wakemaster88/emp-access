import { test } from "node:test";
import assert from "node:assert/strict";
import {
  VISION_MODEL_DEFAULT,
  VISION_MODEL_FALLBACKS,
  VISION_SWITCH_RETRY_MS,
  interimLine,
  modelInstalled,
  modelTag,
  pickVisionModel,
  sameModel,
  switchFailedLine,
  switchedLine,
  visionFallbackModels,
  visionModelWanted,
  visionSwitchDue,
} from "./vision-model-rules.js";

const MIN = 60_000;
const INSTRUCT = "qwen3-vl:8b-instruct";
const THINKING = "qwen3-vl:8b";

/* ------------------------------------------------------------ Namen */

test("modelTag, sameModel: ohne Tag gilt latest", () => {
  assert.equal(modelTag("qwen3-vl"), "qwen3-vl:latest");
  assert.equal(modelTag(" qwen3-vl:8b "), "qwen3-vl:8b");
  assert.equal(sameModel("qwen3-vl", "qwen3-vl:latest"), true);
  assert.equal(sameModel(THINKING, INSTRUCT), false);
  // Ein Tag, der mit demselben Wort beginnt, ist ein anderes Modell.
  assert.equal(sameModel("qwen3-vl:8b", "qwen3-vl:8b-instruct-q4_K_M"), false);
});

test("modelInstalled: vergleicht den ganzen Namen", () => {
  const installed = ["qwen3:30b-a3b-instruct-2507-q4_K_M", THINKING];
  assert.equal(modelInstalled(installed, THINKING), true);
  assert.equal(modelInstalled(installed, INSTRUCT), false);
  assert.equal(modelInstalled([], THINKING), false);
  assert.equal(modelInstalled(["llava:latest"], "llava"), true);
});

/* ------------------------------------------------------------ gewuenschtes Modell */

test("visionModelWanted: Vorgabe ist die Instruct-Ausgabe, HUB_AGENT_VISION_MODEL geht vor", () => {
  assert.equal(VISION_MODEL_DEFAULT, INSTRUCT);
  assert.equal(visionModelWanted(undefined), INSTRUCT);
  assert.equal(visionModelWanted(""), INSTRUCT);
  assert.equal(visionModelWanted("   "), INSTRUCT);
  assert.equal(visionModelWanted(" qwen3-vl:8b "), THINKING);
  assert.equal(visionModelWanted("qwen3-vl:32b"), "qwen3-vl:32b");
});

test("visionFallbackModels: bekannte Liste ohne das gewünschte Modell", () => {
  assert.deepEqual([...VISION_MODEL_FALLBACKS], [INSTRUCT, THINKING]);
  // Vorgabe: Das bisherige Modell ueberbrueckt den Download.
  assert.deepEqual(visionFallbackModels(undefined, INSTRUCT), [THINKING]);
  // Zurueck auf die Thinking-Ausgabe: Dann ueberbrueckt die Instruct-Ausgabe.
  assert.deepEqual(visionFallbackModels(undefined, THINKING), [INSTRUCT]);
  // Ein drittes Modell: beide bekannten duerfen ueberbruecken, die neue Vorgabe zuerst.
  assert.deepEqual(visionFallbackModels(undefined, "qwen3-vl:32b"), [INSTRUCT, THINKING]);
});

test("visionFallbackModels: eigene Liste, leer heißt keins", () => {
  assert.deepEqual(visionFallbackModels("", INSTRUCT), []);
  assert.deepEqual(visionFallbackModels(" , ", INSTRUCT), []);
  assert.deepEqual(visionFallbackModels("llava:13b, qwen3-vl:8b ,llava:13b", INSTRUCT), ["llava:13b", THINKING]);
  // Das gewuenschte Modell ist nie sein eigener Ersatz, auch nicht ohne Tag geschrieben.
  assert.deepEqual(visionFallbackModels("llava,qwen3-vl:8b", "llava:latest"), [THINKING]);
});

/* ------------------------------------------------------------ Auswahl */

test("pickVisionModel: das gewünschte Modell, wenn es da ist", () => {
  assert.deepEqual(pickVisionModel(INSTRUCT, [THINKING], [THINKING, INSTRUCT]), { model: INSTRUCT, interim: false });
  assert.deepEqual(pickVisionModel(INSTRUCT, [THINKING], [INSTRUCT]), { model: INSTRUCT, interim: false });
});

test("pickVisionModel: fehlt das gewünschte, überbrückt ein vorhandenes anderes", () => {
  // Der Stand am Hub beim Wechsel der Vorgabe: nur die Thinking-Ausgabe liegt auf der Platte.
  const installed = ["qwen3:30b-a3b-instruct-2507-q4_K_M", THINKING];
  assert.deepEqual(pickVisionModel(INSTRUCT, [THINKING], installed), { model: THINKING, interim: true });
  // Reihenfolge der Liste entscheidet.
  assert.deepEqual(pickVisionModel("qwen3-vl:32b", [INSTRUCT, THINKING], [THINKING, INSTRUCT]), { model: INSTRUCT, interim: true });
  assert.deepEqual(pickVisionModel("qwen3-vl:32b", [INSTRUCT, THINKING], [THINKING]), { model: THINKING, interim: true });
});

test("pickVisionModel: ist keins da, wird auf das gewünschte gewartet", () => {
  assert.deepEqual(pickVisionModel(INSTRUCT, [THINKING], ["qwen3:30b"]), { model: null, interim: false });
  assert.deepEqual(pickVisionModel(INSTRUCT, [], [THINKING]), { model: null, interim: false });
  assert.deepEqual(pickVisionModel(INSTRUCT, [THINKING], []), { model: null, interim: false });
  // Steht das gewuenschte Modell selbst in der Liste, ist es kein Ersatz fuer sich.
  assert.deepEqual(pickVisionModel(INSTRUCT, [INSTRUCT], [THINKING]), { model: null, interim: false });
});

/* ------------------------------------------------------------ Wechsel */

test("visionSwitchDue: nur mit einem anderen Modell, nie zwei zugleich, höchstens alle 30 Minuten", () => {
  const base = { current: THINKING, wanted: INSTRUCT, running: false, lastTryAt: null as number | null, now: 100 * MIN };
  assert.equal(VISION_SWITCH_RETRY_MS, 30 * MIN);
  assert.equal(visionSwitchDue(base), true);
  // Schon auf dem gewuenschten Modell.
  assert.equal(visionSwitchDue({ ...base, current: INSTRUCT }), false);
  // Ein Wechsel laeuft.
  assert.equal(visionSwitchDue({ ...base, running: true }), false);
  // Nach einem gescheiterten Versuch: erst nach 30 Minuten wieder.
  assert.equal(visionSwitchDue({ ...base, lastTryAt: 100 * MIN - 1 }), false);
  assert.equal(visionSwitchDue({ ...base, lastTryAt: 71 * MIN }), false);
  assert.equal(visionSwitchDue({ ...base, lastTryAt: 70 * MIN }), true);
  assert.equal(visionSwitchDue({ ...base, lastTryAt: 0 }), true);
});

test("Log-Zeilen des Wechsels nennen beide Modelle", () => {
  assert.equal(interimLine(THINKING, INSTRUCT), "Assistent: Bildmodell arbeitet vorerst mit qwen3-vl:8b, lade qwen3-vl:8b-instruct im Hintergrund");
  assert.equal(switchedLine(INSTRUCT, THINKING), "Assistent: Bildmodell umgestellt auf qwen3-vl:8b-instruct (vorher qwen3-vl:8b)");
  assert.equal(
    switchFailedLine(INSTRUCT, THINKING, "Zeitüberschreitung"),
    "Assistent: Bildmodell: Wechsel auf qwen3-vl:8b-instruct noch nicht gelungen (Zeitüberschreitung), es bleibt bei qwen3-vl:8b; neuer Versuch frühestens in 30 Minuten"
  );
});
