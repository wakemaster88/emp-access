/**
 * Lokales Sprachmodell ueber Ollama.
 *
 * Beim Start: Ollama suchen, fehlt es, einmal `brew install ollama` und
 * `brew services start ollama` (laeuft dann als eigener LaunchAgent, auch
 * wenn der Hub neu startet). Danach das Modell einmal laden (`/api/pull`).
 * Alles im Hintergrund – der Hub arbeitet waehrenddessen normal weiter.
 *
 * Speicher: Das Modell bleibt nach der letzten Anfrage HUB_AGENT_KEEP_ALIVE
 * im Speicher (Vorgabe 30 min) und wird dann entladen. Auf dem iMac hatte ein
 * vergessener Runner 14 GB festgehalten (hub/IMPROVE.md), das soll hier nicht
 * wieder passieren.
 */
import { noteModelWork } from "./ai-load.js";
import {
  interimLine,
  modelInstalled,
  pickVisionModel,
  switchFailedLine,
  switchedLine,
  visionFallbackModels,
  visionModelWanted,
  visionSwitchDue,
} from "./vision-model-rules.js";
import { visionErrorText } from "./vision-rules.js";
import {
  answerCutOff,
  cutOffText,
  numPredictText,
  readNumPredict,
  readVisionOutput,
  readVisionTiming,
  type VisionOutput,
  type VisionTiming,
} from "./vision-timing-rules.js";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import { promisify } from "node:util";
import { log } from "../config.js";
import { recordHubEvent } from "../state.js";

const execFileAsync = promisify(execFile);

export const OLLAMA_URL = (process.env.HUB_AGENT_OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
/**
 * MoE mit 3B aktiven Parametern: schnell, gutes Tool-Calling, ~19 GB.
 * Instruct-Variante ohne Denkmodus – `qwen3:30b` (hybrid) schrieb trotz
 * think:false englische Denktexte in die Antwort.
 */
export const AGENT_MODEL = process.env.HUB_AGENT_MODEL?.trim() || "qwen3:30b-a3b-instruct-2507-q4_K_M";
const KEEP_ALIVE = process.env.HUB_AGENT_KEEP_ALIVE?.trim() || "30m";
const NUM_CTX = Number(process.env.HUB_AGENT_NUM_CTX) > 0 ? Number(process.env.HUB_AGENT_NUM_CTX) : 16384;

const OLLAMA_CANDIDATES = ["/opt/homebrew/bin/ollama", "/usr/local/bin/ollama", "/Applications/Ollama.app/Contents/Resources/ollama"];
const BREW_CANDIDATES = ["/opt/homebrew/bin/brew", "/usr/local/bin/brew"];

export interface ChatToolCall {
  function: { name: string; arguments: Record<string, unknown> | string };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: ChatToolCall[];
  /** Ollama: Name des Werkzeugs bei role "tool". */
  tool_name?: string;
  images?: string[];
}

export interface ToolSpec {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export const LLM = {
  ready: false,
  installing: false,
  model: AGENT_MODEL,
  error: null as string | null,
  lastReplyMs: null as number | null,
  /** Was gerade passiert (Dashboard-Kachel), z. B. „Modell wird geladen“. */
  phase: null as string | null,
  /** Fortschritt des Modell-Downloads in Prozent. */
  pullPct: null as number | null,
};

async function first(paths: string[]): Promise<string | null> {
  for (const p of paths) {
    try {
      await fs.access(p, fs.constants.X_OK);
      return p;
    } catch {
      /* weiter */
    }
  }
  return null;
}

async function serverUp(): Promise<boolean> {
  try {
    const res = await fetch(`${OLLAMA_URL}/api/version`, { signal: AbortSignal.timeout(2_000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function brew(args: string[], timeoutMs: number): Promise<void> {
  const bin = await first(BREW_CANDIDATES);
  if (!bin) throw new Error("Homebrew nicht gefunden – bitte `brew install ollama`");
  await execFileAsync(bin, args, {
    timeout: timeoutMs,
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, HOMEBREW_NO_INSTALL_CLEANUP: "1", HOMEBREW_NO_ENV_HINTS: "1" },
  });
}

async function hasModel(model = AGENT_MODEL): Promise<boolean> {
  const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(5_000) });
  if (!res.ok) return false;
  const body = (await res.json()) as { models?: Array<{ name: string; model?: string }> };
  const want = model.includes(":") ? model : `${model}:latest`;
  return (body.models ?? []).some((m) => m.name === want || m.model === want);
}

/**
 * Namen aller Modelle, die bei Ollama auf der Platte liegen. Antwortet die
 * Liste nicht, ist das ein Fehler und keine leere Liste: Sonst hielte der Hub
 * ein vorhandenes Bildmodell fuer fehlend und wartete auf einen Download.
 */
async function installedModels(): Promise<string[]> {
  const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(5_000) });
  if (!res.ok) throw new Error(`Ollama: Modellliste nicht lesbar (HTTP ${res.status})`);
  const body = (await res.json()) as { models?: Array<{ name?: unknown; model?: unknown }> };
  const names: string[] = [];
  for (const m of body.models ?? []) {
    if (typeof m.name === "string") names.push(m.name);
    if (typeof m.model === "string") names.push(m.model);
  }
  return names;
}

/**
 * `quiet`: ohne die Zeile „lade Modell“. Der Wiederanlauf des Bildmodells
 * versucht es alle 5 min; die Zeile kommt nur beim ersten Versuch seit dem
 * letzten Erfolg, danach steht nur ein geaenderter Grund im Log.
 */
async function pullModel(model = AGENT_MODEL, opts: { quiet?: boolean } = {}): Promise<void> {
  if (!opts.quiet) log(`Assistent: lade Modell ${model} (einmalig, mehrere GB) …`);
  LLM.phase = "Modell wird geladen";
  LLM.pullPct = 0;
  const res = await fetch(`${OLLAMA_URL}/api/pull`, {
    method: "POST",
    body: JSON.stringify({ model, stream: true }),
    signal: AbortSignal.timeout(3 * 60 * 60_000),
  });
  if (!res.ok || !res.body) throw new Error(`Modell laden: HTTP ${res.status}`);
  // NDJSON: {status, digest?, total?, completed?} je Zeile, am Ende {status:"success"}.
  const decoder = new TextDecoder();
  let buf = "";
  let lastStatus = "";
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buf += decoder.decode(chunk, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      let ev: { status?: string; total?: number; completed?: number; error?: string };
      try {
        ev = JSON.parse(line);
      } catch {
        continue;
      }
      if (ev.error) throw new Error(`Modell laden: ${ev.error}`);
      if (ev.status) lastStatus = ev.status;
      if (ev.total && ev.total > 100 * 1024 * 1024 && ev.completed != null) {
        LLM.pullPct = Math.min(100, Math.floor((ev.completed / ev.total) * 100));
      }
    }
  }
  if (lastStatus !== "success") throw new Error(`Modell laden abgebrochen (${lastStatus || "ohne Status"})`);
  LLM.pullPct = null;
  log(`Assistent: Modell ${model} geladen`);
}

/** Ollama + Modell bereitstellen. Gibt true zurueck, sobald Anfragen gehen. */
export async function ensureOllama(): Promise<boolean> {
  if (LLM.ready) return true;
  if (LLM.installing) return false;
  LLM.installing = true;
  try {
    if (!(await serverUp())) {
      const setup = process.env.HUB_AGENT_OLLAMA_SETUP !== "0" && process.platform === "darwin";
      if (!setup) throw new Error(`Ollama antwortet nicht unter ${OLLAMA_URL}`);
      if (!(await first(OLLAMA_CANDIDATES))) {
        LLM.phase = "Ollama wird installiert";
        log("Assistent: Ollama fehlt – installiere über Homebrew …");
        await brew(["install", "ollama"], 45 * 60_000);
        recordHubEvent({ kind: "system", severity: "info", where: "Assistent", title: "Ollama installiert" });
      }
      log("Assistent: starte Ollama-Dienst (brew services) …");
      await brew(["services", "start", "ollama"], 60_000);
      for (let i = 0; i < 30 && !(await serverUp()); i++) await new Promise((r) => setTimeout(r, 1_000));
      if (!(await serverUp())) throw new Error("Ollama-Dienst startet nicht");
    }
    if (!(await hasModel())) {
      // Altes Modell vorhanden (z. B. nach Modellwechsel)? Solange damit weiterarbeiten
      // und das neue im Hintergrund laden – der Chat soll nicht stundenlang stumm sein.
      const fallback = (process.env.HUB_AGENT_FALLBACK_MODELS || "qwen3:30b").split(",").map((m) => m.trim()).filter(Boolean);
      let interim: string | null = null;
      for (const m of fallback) if (m !== AGENT_MODEL && (await hasModel(m))) interim = interim ?? m;
      if (interim) {
        LLM.model = interim;
        LLM.ready = true;
        log(`Assistent: arbeite vorerst mit ${interim}, lade ${AGENT_MODEL} im Hintergrund`);
        void pullModel()
          .then(() => {
            LLM.model = AGENT_MODEL;
            log(`Assistent: umgestellt auf ${AGENT_MODEL}`);
          })
          .catch((e) => log(`Assistent: ${e instanceof Error ? e.message : e}`));
        void ensureVisionModel();
        return true;
      }
      await pullModel();
    }
    LLM.ready = true;
    LLM.error = null;
    // Bildmodell danach im Hintergrund (Chat geht schon vorher).
    void ensureVisionModel();
    recordHubEvent({ kind: "system", severity: "info", where: "Assistent", title: `Sprachmodell bereit (${AGENT_MODEL})` });
    return true;
  } catch (e) {
    LLM.error = e instanceof Error ? e.message.split("\n")[0] : String(e);
    log(`Assistent: ${LLM.error}`);
    recordHubEvent({ kind: "system", severity: "warn", where: "Assistent", title: "Sprachmodell nicht bereit", detail: LLM.error });
    return false;
  } finally {
    LLM.installing = false;
    LLM.phase = null;
  }
}

/** Eine Runde mit dem Modell. Gibt die Antwort des Assistenten zurueck. */
export async function chat(messages: ChatMessage[], tools: ToolSpec[]): Promise<ChatMessage> {
  const started = Date.now();
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    body: JSON.stringify({
      model: LLM.model,
      messages,
      tools: tools.length ? tools : undefined,
      stream: false,
      // Kein langes Nachdenken fuer Chat-Antworten; der Bericht darf mehr.
      think: false,
      keep_alive: KEEP_ALIVE,
      options: { num_ctx: NUM_CTX, temperature: 0.3 },
    }),
    signal: AbortSignal.timeout(180_000),
  });
  const body = (await res.json().catch(() => ({}))) as { message?: ChatMessage; error?: string };
  if (!res.ok || !body.message) {
    // Modell weg (z. B. geloescht) → beim naechsten Mal neu bereitstellen.
    if (res.status === 404) LLM.ready = false;
    throw new Error(body.error ?? `Ollama HTTP ${res.status}`);
  }
  LLM.lastReplyMs = Date.now() - started;
  noteModelWork(started, Date.now());
  return body.message;
}

/* ------------------------------------------------------------ Anzeige */

/** Ob das Modell gerade im RAM liegt (Ollama `/api/ps`), fuer Systeme im Dashboard. */
export const LLM_LOADED = { loaded: false, sizeBytes: 0, checkedAt: 0 };
let psRunning = false;

/** Hoechstens alle 30 s eine Abfrage anstossen; blockiert das Dashboard nie. */
export function refreshLoadedModel(): void {
  if (psRunning || !LLM.ready || Date.now() - LLM_LOADED.checkedAt < 30_000) return;
  psRunning = true;
  LLM_LOADED.checkedAt = Date.now();
  fetch(`${OLLAMA_URL}/api/ps`, { signal: AbortSignal.timeout(2_000) })
    .then((res) => (res.ok ? res.json() : { models: [] }))
    .then((body: { models?: Array<{ name: string; model?: string; size?: number }> }) => {
      const want = LLM.model.includes(":") ? LLM.model : `${LLM.model}:latest`;
      const m = (body.models ?? []).find((x) => x.name === want || x.model === want);
      LLM_LOADED.loaded = Boolean(m);
      LLM_LOADED.sizeBytes = m?.size ?? 0;
    })
    .catch(() => {
      LLM_LOADED.loaded = false;
    })
    .finally(() => {
      psRunning = false;
    });
}

/* ------------------------------------------------------------ Bilder */

/**
 * Bildmodell fuer Kamerabilder und Fotos (~6 GB, passt neben das Chatmodell).
 * Vorgabe ist die Instruct-Ausgabe `qwen3-vl:8b-instruct`: Sie antwortet ohne
 * Denkschritt. `qwen3-vl:8b` ist in der Ollama-Bibliothek die Thinking-Ausgabe
 * (gleicher Digest wie `qwen3-vl:8b-thinking`) und schrieb trotz think:false
 * vor jeder Antwort einen Denktext. Ob ein Denktext anfaellt, zeigt die
 * Zeitzeile des Waechters (vision-timing-rules.ts).
 *
 * VISION_MODEL ist das gewuenschte Modell. Liegt es noch nicht auf der Platte,
 * aber eines aus VISION_FALLBACKS, arbeitet der Hub vorerst damit weiter und
 * laedt das gewuenschte im Hintergrund (vision-model-rules.ts); womit gerade
 * gearbeitet wird, steht in VISION.model.
 */
export const VISION_MODEL = visionModelWanted(process.env.HUB_AGENT_VISION_MODEL);
const VISION_FALLBACKS = visionFallbackModels(process.env.HUB_AGENT_VISION_FALLBACK_MODELS, VISION_MODEL);
const VISION_KEEP_ALIVE = process.env.HUB_AGENT_VISION_KEEP_ALIVE?.trim() || "10m";
/** Kontextfenster des Bildmodells in Token (Bild, Prompt und Antwort zusammen). */
export const VISION_NUM_CTX = 8192;
/**
 * Obergrenze der Antwort-Token je Bewertung des Waechters
 * (HUB_AGENT_VISION_NUM_PREDICT, Ollama `num_predict`); null = keine Grenze
 * (Standard, auch bei einem ungueltigen Wert). Fragen und Fotos im Chat
 * bleiben ohne Grenze.
 */
export const VISION_NUM_PREDICT = readNumPredict(process.env.HUB_AGENT_VISION_NUM_PREDICT);

export const VISION = {
  /** Das Bildmodell ist eingeschaltet (HUB_AGENT_VISION=0 schaltet es ab). */
  enabled: process.env.HUB_AGENT_VISION !== "0",
  ready: false,
  /** Seit wann `ready` so steht (ms): Grundlage fuer den Befund „Bildmodell nicht bereit“. */
  since: Date.now(),
  installing: false,
  /** Woran das Bereitstellen zuletzt gescheitert ist. */
  error: null as string | null,
  /** Mit diesem Modell wird gerade gearbeitet: das gewuenschte oder vorerst ein vorhandenes anderes. */
  model: VISION_MODEL,
  /** Das gewuenschte Modell wird im Hintergrund geladen; gearbeitet wird so lange mit `model`. */
  switching: false,
  lastMs: null as number | null,
  /** Gescheiterte Aufrufe in Folge (askVision); der erste gelungene setzt auf 0. */
  failStreak: 0,
  /** Fehlertext des letzten gescheiterten Aufrufs. */
  lastError: null as string | null,
};

function setVisionReady(ready: boolean): void {
  if (VISION.ready === ready) return;
  VISION.ready = ready;
  VISION.since = Date.now();
  // Neu bereitgestellt: Die Fehler davor zaehlen nicht mehr.
  if (ready) {
    VISION.failStreak = 0;
    VISION.lastError = null;
  }
}

/** Die Zeile „lade Modell“ fuer das Bildmodell steht seit dem letzten Erfolg schon im Log. */
let visionPullAnnounced = false;
/** Die Zeile zur Obergrenze der Antwort steht schon im Log (einmal je Start, nur wenn die Variable gesetzt ist). */
let numPredictAnnounced = false;

/**
 * Bildmodell bereitstellen: Ollama muss antworten. Liegt das gewuenschte
 * Modell auf der Platte, wird damit gearbeitet. Fehlt es, aber ein anderes aus
 * VISION_FALLBACKS ist da, arbeitet der Hub vorerst damit und laedt das
 * gewuenschte im Hintergrund (startVisionSwitch); ist gar keins da, wird das
 * gewuenschte geladen und so lange gewartet. Laeuft schon ein Versuch, kommt
 * sofort false zurueck (nie zwei Downloads zugleich). Woran es scheitert,
 * steht in VISION.error und im Log, dort nur, wenn sich der Grund aendert.
 */
export async function ensureVisionModel(): Promise<boolean> {
  if (VISION.ready) {
    // Vorerst mit einem anderen Modell bereit: den Wechsel nachholen, wenn er faellig ist.
    startVisionSwitch();
    return true;
  }
  if (VISION.installing || !VISION.enabled) return false;
  VISION.installing = true;
  try {
    if (!(await serverUp())) throw new Error(`Ollama antwortet nicht unter ${OLLAMA_URL}`);
    const pick = pickVisionModel(VISION_MODEL, VISION_FALLBACKS, await installedModels());
    if (pick.model === null) {
      const quiet = visionPullAnnounced;
      visionPullAnnounced = true;
      await pullModel(VISION_MODEL, { quiet });
    }
    VISION.model = pick.model ?? VISION_MODEL;
    setVisionReady(true);
    VISION.error = null;
    visionPullAnnounced = false;
    if (!numPredictAnnounced) {
      numPredictAnnounced = true;
      const limitText = numPredictText(process.env.HUB_AGENT_VISION_NUM_PREDICT, VISION_NUM_PREDICT);
      if (limitText) log(`Assistent: Bildmodell: ${limitText}`);
    }
    recordHubEvent({ kind: "system", severity: "info", where: "Assistent", title: `Bildmodell bereit (${VISION.model})` });
    if (pick.interim) {
      log(interimLine(VISION.model, VISION_MODEL));
      startVisionSwitch();
    }
    return true;
  } catch (e) {
    const error = e instanceof Error ? e.message.split("\n")[0] : String(e);
    if (error !== VISION.error) log(`Assistent: Bildmodell: ${error}`);
    VISION.error = error;
    return false;
  } finally {
    VISION.installing = false;
  }
}

/** Beginn des letzten Wechsel-Versuchs auf das gewuenschte Bildmodell; null = noch keiner. */
let visionSwitchTriedAt: number | null = null;
/** Woran der Wechsel zuletzt gescheitert ist (im Log steht nur ein geaenderter Grund). */
let visionSwitchError: string | null = null;
/** Die Zeile „lade Modell“ fuer den Wechsel steht seit dem letzten Erfolg schon im Log. */
let visionSwitchAnnounced = false;

/**
 * Wechsel auf das gewuenschte Bildmodell im Hintergrund, waehrend der Hub mit
 * dem bisherigen weiterarbeitet: laden, einmal kurz aufrufen (probeVisionModel)
 * und erst dann umstellen. Scheitert etwas davon, bleibt es beim bisherigen
 * Modell; der naechste Versuch beginnt fruehestens nach 30 Minuten mit der
 * naechsten Bewertung (vision-model-rules.ts, visionSwitchDue). Wartet nie auf
 * das Ergebnis.
 */
function startVisionSwitch(): void {
  if (!VISION.enabled) return;
  const now = Date.now();
  if (!visionSwitchDue({ current: VISION.model, wanted: VISION_MODEL, running: VISION.switching, lastTryAt: visionSwitchTriedAt, now })) return;
  VISION.switching = true;
  visionSwitchTriedAt = now;
  const from = VISION.model;
  void (async () => {
    try {
      if (!modelInstalled(await installedModels(), VISION_MODEL)) {
        const quiet = visionSwitchAnnounced;
        visionSwitchAnnounced = true;
        await pullModel(VISION_MODEL, { quiet });
      }
      await probeVisionModel(VISION_MODEL);
      VISION.model = VISION_MODEL;
      visionSwitchError = null;
      visionSwitchAnnounced = false;
      log(switchedLine(VISION_MODEL, from));
      recordHubEvent({ kind: "system", severity: "info", where: "Assistent", title: `Bildmodell umgestellt (${VISION_MODEL})`, detail: `vorher ${from}` });
      // Das bisherige Modell sofort aus dem Speicher nehmen, statt es bis zum Ablauf von keep_alive daneben zu halten.
      void unloadModel(from);
    } catch (e) {
      const error = visionErrorText(e);
      if (error !== visionSwitchError) log(switchFailedLine(VISION_MODEL, from, error));
      visionSwitchError = error;
    } finally {
      VISION.switching = false;
    }
  })();
}

/**
 * Ein kurzer Aufruf ohne Bild, mit denselben Angaben wie die Bewertungen des
 * Waechters (think, format, num_ctx): Das Modell laesst sich laden und nimmt
 * die Anfrage an. Erst danach stellt der Hub darauf um. Derselbe num_ctx
 * heisst auch: Die erste Bewertung muss das Modell nicht noch einmal laden.
 */
async function probeVisionModel(model: string): Promise<void> {
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: 'Antworte nur mit dem JSON-Objekt {"ok": true}.' }],
      stream: false,
      think: false,
      format: "json",
      keep_alive: VISION_KEEP_ALIVE,
      options: { temperature: 0.1, num_ctx: VISION_NUM_CTX, num_predict: 32 },
    }),
    signal: AbortSignal.timeout(180_000),
  });
  const body = (await res.json().catch(() => ({}))) as { message?: { content?: string }; error?: string };
  if (!res.ok || !body.message) throw new Error(body.error ?? `Ollama HTTP ${res.status}`);
}

/** Ein Modell sofort aus dem Speicher nehmen (Ollama: leere Anfrage mit keep_alive 0). Gelingt es nicht, laeuft keep_alive einfach ab. */
async function unloadModel(model: string): Promise<void> {
  try {
    await fetch(`${OLLAMA_URL}/api/generate`, {
      method: "POST",
      body: JSON.stringify({ model, keep_alive: 0 }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    /* bleibt bis zum Ablauf von keep_alive im Speicher */
  }
}

/** Antwort des Bildmodells mit den Zeitangaben von Ollama (vision-timing-rules.ts). */
export interface VisionAnswer {
  text: string;
  timing: VisionTiming;
  /** Laengen von Antwort- und Denktext und done_reason, fuer die Zeitzeile des Waechters. */
  output: VisionOutput;
}

/**
 * Die Antwort ist an der Obergrenze VISION_NUM_PREDICT abgebrochen: Der
 * Aufruf zaehlt als gescheitert (VISION.failStreak, im Waechter wie jeder
 * andere Fehler des Bildmodells). Zeitangaben und Laengen kommen mit, damit
 * die Zeitzeile zeigt, wofuer die Token verbraucht wurden.
 */
export class VisionCutOffError extends Error {
  readonly answer: VisionAnswer;
  constructor(answer: VisionAnswer, limit: number) {
    super(cutOffText(limit));
    this.name = "VisionCutOffError";
    this.answer = answer;
  }
}

/**
 * Ein Bild (JPEG) mit einer Frage an das Bildmodell. `json` = Antwort als
 * JSON-Objekt erzwingen (fuer die Ereignis-Bewertung). Jeder gescheiterte
 * Aufruf des bereiten Modells zaehlt in VISION.failStreak, der erste
 * gelungene setzt den Zaehler zurueck (Befund „Bildmodell antwortet nicht“,
 * vision-rules.ts). Mit `json` gilt die Obergrenze VISION_NUM_PREDICT; eine
 * Antwort, die an ihr abbricht, scheitert mit VisionCutOffError.
 */
export async function askVision(jpeg: Buffer, prompt: string, json = false): Promise<string> {
  return (await askVisionTimed(jpeg, prompt, json)).text;
}

/** Wie askVision, dazu die Zeitangaben der Antwort: Der Waechter schreibt sie je Bewertung ins Log. */
export async function askVisionTimed(jpeg: Buffer, prompt: string, json = false): Promise<VisionAnswer> {
  if (!(await ensureVisionModel())) throw new Error(VISION.error ?? "Bildmodell wird noch eingerichtet");
  try {
    const answer = await callVision(jpeg, prompt, json);
    VISION.failStreak = 0;
    VISION.lastError = null;
    return answer;
  } catch (e) {
    VISION.failStreak++;
    VISION.lastError = visionErrorText(e);
    throw e;
  }
}

async function callVision(jpeg: Buffer, prompt: string, json: boolean): Promise<VisionAnswer> {
  const started = Date.now();
  // Obergrenze nur fuer die JSON-Antworten des Waechters; ohne Grenze bleibt die Anfrage wie sie ist.
  const limit = json ? VISION_NUM_PREDICT : null;
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    body: JSON.stringify({
      model: VISION.model,
      messages: [{ role: "user", content: prompt, images: [jpeg.toString("base64")] }],
      stream: false,
      think: false,
      format: json ? "json" : undefined,
      keep_alive: VISION_KEEP_ALIVE,
      options: { temperature: 0.1, num_ctx: VISION_NUM_CTX, ...(limit !== null ? { num_predict: limit } : {}) },
    }),
    signal: AbortSignal.timeout(120_000),
  });
  // Die ganze Antwort: message.content, message.thinking (falls vorhanden), Zeitfelder, done_reason.
  const body = (await res.json().catch(() => ({}))) as { message?: { content?: string; thinking?: string }; error?: string; done_reason?: string };
  if (!res.ok || !body.message) {
    // Modell weg (z. B. geloescht): Der Takt des Waechters stellt es neu bereit (sentinel.ts).
    if (res.status === 404) setVisionReady(false);
    throw new Error(body.error ?? `Ollama HTTP ${res.status}`);
  }
  VISION.lastMs = Date.now() - started;
  noteModelWork(started, Date.now());
  const answer: VisionAnswer = { text: (body.message.content ?? "").trim(), timing: readVisionTiming(body, VISION.lastMs), output: readVisionOutput(body) };
  // An der Obergrenze abgebrochen: unvollstaendig, zaehlt wie ein Fehler des Bildmodells.
  if (limit !== null && answerCutOff(answer.output, limit)) throw new VisionCutOffError(answer, limit);
  return answer;
}
