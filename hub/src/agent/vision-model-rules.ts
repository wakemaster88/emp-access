/**
 * Welches Bildmodell der Hub nimmt, und was beim Wechsel auf ein anderes
 * geschieht. Reine Logik, ohne Netz und ohne Uhr.
 *
 *  - Gewuenscht ist HUB_AGENT_VISION_MODEL, sonst die Vorgabe
 *    (visionModelWanted).
 *  - Ist das gewuenschte Modell noch nicht geladen, aber ein anderes bekanntes
 *    Bildmodell liegt schon auf der Platte, arbeitet der Hub vorerst damit
 *    weiter (pickVisionModel) und laedt das gewuenschte im Hintergrund. So
 *    bewertet der Waechter auch waehrend des Downloads (rund 6 GB) jedes
 *    Kamera-Ereignis.
 *  - Scheitert der Wechsel (Download, erster Aufruf), bleibt es beim
 *    bisherigen Modell; der naechste Versuch folgt fruehestens nach
 *    VISION_SWITCH_RETRY_MS (visionSwitchDue).
 */

/**
 * Vorgabe: die Instruct-Ausgabe. Sie schreibt die Antwort ohne Denkschritt;
 * `qwen3-vl:8b` (Thinking-Ausgabe) schrieb vor jeder Antwort einen Denktext
 * (hub/IMPROVE.md, 2026-12-08).
 */
export const VISION_MODEL_DEFAULT = "qwen3-vl:8b-instruct";

/**
 * Bildmodelle, mit denen der Hub vorerst weiterarbeiten darf, solange das
 * gewuenschte noch fehlt, in dieser Reihenfolge (HUB_AGENT_VISION_FALLBACK_MODELS
 * ersetzt die Liste).
 */
export const VISION_MODEL_FALLBACKS: readonly string[] = ["qwen3-vl:8b-instruct", "qwen3-vl:8b"];

/** Ollama fuehrt ein Modell ohne Tag als `<name>:latest`. */
export function modelTag(model: string): string {
  const m = model.trim();
  return m.includes(":") ? m : `${m}:latest`;
}

export function sameModel(a: string, b: string): boolean {
  return modelTag(a) === modelTag(b);
}

/** Steht das Modell in der Liste der geladenen Modelle (Ollama `/api/tags`, Felder name und model)? */
export function modelInstalled(installed: readonly string[], model: string): boolean {
  return installed.some((name) => sameModel(name, model));
}

/** Das gewuenschte Bildmodell: HUB_AGENT_VISION_MODEL, leer oder nicht gesetzt = Vorgabe. */
export function visionModelWanted(raw: string | undefined): string {
  return raw?.trim() || VISION_MODEL_DEFAULT;
}

/**
 * Modelle fuer die Zwischenzeit, ohne das gewuenschte und ohne Doppelte.
 * `raw` ist HUB_AGENT_VISION_FALLBACK_MODELS (Komma-getrennt): nicht gesetzt =
 * die bekannte Liste; gesetzt, aber leer = keins (dann wartet der Hub auf das
 * gewuenschte Modell).
 */
export function visionFallbackModels(raw: string | undefined, wanted: string): string[] {
  const list = raw === undefined ? [...VISION_MODEL_FALLBACKS] : raw.split(",");
  const out: string[] = [];
  for (const entry of list) {
    const model = entry.trim();
    if (!model || sameModel(model, wanted) || out.some((m) => sameModel(m, model))) continue;
    out.push(model);
  }
  return out;
}

export interface VisionPick {
  /** Mit diesem Modell arbeitet der Hub jetzt; null = keins ist da, das gewuenschte wird geladen und so lange gewartet. */
  model: string | null;
  /** Es ist nicht das gewuenschte: Das gewuenschte wird im Hintergrund geladen. */
  interim: boolean;
}

/** Das Modell fuer jetzt: das gewuenschte, wenn es geladen ist, sonst das erste vorhandene aus `fallbacks`. */
export function pickVisionModel(wanted: string, fallbacks: readonly string[], installed: readonly string[]): VisionPick {
  if (modelInstalled(installed, wanted)) return { model: wanted, interim: false };
  const interim = fallbacks.find((m) => !sameModel(m, wanted) && modelInstalled(installed, m));
  return interim ? { model: interim, interim: true } : { model: null, interim: false };
}

/** Abstand zwischen zwei Versuchen, auf das gewuenschte Modell zu wechseln. */
export const VISION_SWITCH_RETRY_MS = 30 * 60_000;

export interface VisionSwitch {
  /** Mit diesem Modell arbeitet der Hub gerade. */
  current: string;
  wanted: string;
  /** Ein Wechsel laeuft gerade (Download oder erster Aufruf). */
  running: boolean;
  /** Beginn des letzten Versuchs; null = noch keiner. */
  lastTryAt: number | null;
  now: number;
}

/** Soll der Wechsel auf das gewuenschte Modell jetzt (wieder) beginnen? Nie zwei zugleich, hoechstens alle 30 Minuten. */
export function visionSwitchDue(s: VisionSwitch): boolean {
  if (sameModel(s.current, s.wanted) || s.running) return false;
  return s.lastTryAt === null || s.now - s.lastTryAt >= VISION_SWITCH_RETRY_MS;
}

/** Log-Zeile, wenn der Hub vorerst mit einem anderen Bildmodell arbeitet. */
export function interimLine(interim: string, wanted: string): string {
  return `Assistent: Bildmodell arbeitet vorerst mit ${interim}, lade ${wanted} im Hintergrund`;
}

/** Log-Zeile nach dem Wechsel. */
export function switchedLine(wanted: string, from: string): string {
  return `Assistent: Bildmodell umgestellt auf ${wanted} (vorher ${from})`;
}

/** Log-Zeile, wenn der Wechsel nicht gelungen ist; sie steht nur bei geaendertem Grund im Log. */
export function switchFailedLine(wanted: string, from: string, error: string): string {
  return `Assistent: Bildmodell: Wechsel auf ${wanted} noch nicht gelungen (${error}), es bleibt bei ${from}; neuer Versuch frühestens in ${VISION_SWITCH_RETRY_MS / 60_000} Minuten`;
}
