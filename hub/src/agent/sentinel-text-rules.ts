/**
 * Den Satz des Bildmodells zum Uebersichtsbild lesen: Nennt er eine Person,
 * die im Bild ist? Reine Logik, ohne Netz und ohne Uhr.
 *
 * Anlass: Das Bildmodell setzt gelegentlich „auffaellig“: false und beschreibt
 * im selben Satz jemanden auf dem Gelaende oder am Zaun („Eine Person ist an
 * einem Zaun zu sehen, die sich dort aufhält.“). Laut Auftrag an das Modell
 * ist genau das auffaellig. Dann gilt der Satz, nicht der Schalter (afterCalm
 * in sentinel-rules.ts).
 *
 * Ein Personen-Wort zaehlt nicht, wenn der Satz sagt, dass niemand da ist:
 *  - Davor steht im selben Satz eine Verneinung („keine Personen, Fahrzeuge
 *    oder Menschen im Wasser“, „ohne Personen“, „frei von Personen“, „nicht
 *    erkennbar, ob Personen …“, „0 Personen“). Sie gilt bis zum Satzende.
 *    Aufgehoben wird sie nur von einem Gegensatz („aber“, „nur“), von einem
 *    Zahlwort in der Mehrzahl („keine Fahrzeuge, zwei Personen“) und von
 *    einem neuen Teilsatz mit eigenem Verb („Keine Auffälligkeiten, eine
 *    Person steht am Zaun“).
 *  - Danach steht, dass sie fehlt („Eine Person oder ein Fahrzeug ist nicht
 *    auf dem Gelände zu sehen“, „Personen nicht erkennbar“, „Personen gibt es
 *    keine“, „Personen: keine“). Dazwischen duerfen nur weitere Dinge
 *    derselben Aufzaehlung und Ortsangaben stehen („im Wasser“).
 *
 * Im Zweifel fuer die Verneinung: Die Regel ist ein Netz unter dem Urteil des
 * Bildmodells und soll keinen Alarm aus einem Satz machen, der sagt, dass
 * niemand da ist. Was sie nicht erkennt, bleibt wie bisher „unauffaellig“ und
 * steht mit dem Satz im Log.
 *
 * Bewusst nicht in der Liste: Woerter des Strassenverkehrs (Fussgaenger,
 * Radfahrer, Passant, Fahrer). Die Einfahrt sieht die oeffentliche Strasse.
 */

/** Nomen, mit denen das Bildmodell einen Menschen nennt (klein notiert, im Satz grossgeschrieben). */
const PERSON = new Set([
  "person",
  "personen",
  "personengruppe",
  "personengruppen",
  "mensch",
  "menschen",
  "menschengruppe",
  "mann",
  "männer",
  "männern",
  "frau",
  "frauen",
  "kind",
  "kinder",
  "kindern",
  "mädchen",
  "jugendliche",
  "jugendlicher",
  "jugendlichen",
  "leute",
  "leuten",
  "gestalt",
  "gestalten",
  "einbrecher",
  "einbrechern",
  "einbrecherin",
  "eindringling",
  "eindringlinge",
  "eindringlingen",
  "unbefugte",
  "unbefugter",
  "unbefugten",
  "mitarbeiter",
  "mitarbeitern",
  "mitarbeiterin",
  "mitarbeiterinnen",
  "arbeiter",
  "arbeitern",
  "handwerker",
  "handwerkern",
  "kunde",
  "kunden",
  "kundin",
  "kundinnen",
  "besucher",
  "besuchern",
  "besucherin",
  "gast",
  "gäste",
  "gästen",
  "angler",
  "anglern",
]);
/** Zaehlt auch kleingeschrieben („Am Zaun steht jemand“). */
const SOMEONE = new Set(["jemand", "jemanden", "jemandem"]);

/**
 * Was davor steht, gilt fuer alles, was im selben Satz danach kommt: „keine“,
 * „ohne“, aber auch „ob“ (eine Frage behauptet nichts) und „0“.
 */
const NEGATION = new Set([
  "kein",
  "keine",
  "keinen",
  "keinem",
  "keiner",
  "keines",
  "keinerlei",
  "ohne",
  "weder",
  "niemand",
  "niemanden",
  "niemandem",
  "nirgends",
  "nirgendwo",
  "nie",
  "niemals",
  "nichts",
  "null",
  "0",
  "ob",
  "falls",
  "sofern",
  "abwesenheit",
  "fehlen",
  "fehlt",
]);
/** Gegensatz: Eine Verneinung davor gilt danach nicht mehr („kein Fahrzeug, aber eine Person“). */
const CONTRAST = new Set(["aber", "jedoch", "sondern", "allerdings", "lediglich", "nur", "stattdessen", "doch", "außer", "abgesehen", "ausnahme"]);
/** „statt Personen“, „anstelle einer Person“: Gemeint ist, dass sie fehlt. */
const INSTEAD = new Set(["statt", "anstatt", "anstelle"]);
const CONJUNCTION = new Set(["oder", "und", "noch", "sowie", "bzw", "beziehungsweise", "wie"]);
const PREPOSITION = new Set([
  "in",
  "im",
  "an",
  "am",
  "auf",
  "bei",
  "beim",
  "vor",
  "hinter",
  "neben",
  "unter",
  "über",
  "außerhalb",
  "innerhalb",
  "nahe",
  "mit",
  "von",
  "vom",
  "für",
  "zum",
  "zur",
  "aus",
  "um",
  "seit",
  "entlang",
  "zwischen",
  "durch",
  "gegenüber",
]);
const GENITIVE = new Set(["des", "der", "eines", "einer"]);
/** Unbestimmter Artikel: Er steht auch in einer verneinten Aufzaehlung („kein Fahrzeug oder eine Person“). */
const ONE = new Set(["ein", "eine", "einen", "einem", "einer"]);
/** Zahlwort in der Mehrzahl: Es behauptet, dass jemand da ist, auch hinter einer Verneinung. */
const SEVERAL = new Set(["zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "mehrere", "einige", "viele"]);
const ARTICLE = new Set(["der", "die", "das", "den", "dem", "des"]);
/** Sehen wie ein Adjektiv aus (Endung), leiten aber einen Nebensatz ein oder zeigen auf etwas. */
const NO_ADJECTIVE = new Set(["welche", "welcher", "welches", "welchen", "diese", "dieser", "diesen", "dieses", "jene", "deren", "dessen", "denen", "indem", "nachdem", "seitdem"]);
/** Enden wie ein Verb („steht“, „gehen“), sind aber keins. */
const NO_VERB = new Set([
  "jetzt",
  "dort",
  "erst",
  "fast",
  "meist",
  "selbst",
  "sonst",
  "gut",
  "leicht",
  "direkt",
  "bekannt",
  "unbekannt",
  "weit",
  "recht",
  "gesamt",
  "außen",
  "innen",
  "draußen",
  "drinnen",
  "hinten",
  "oben",
  "unten",
  "eben",
  "zusammen",
  "daneben",
  "inzwischen",
  "mitten",
  "wegen",
  "gegen",
  "ausgeschlossen",
]);
/** Was das Bildmodell neben Personen aufzaehlt, wenn es sagt, was fehlt (Woerter aus dem Auftrag). */
const WATCHED = new Set([
  "fahrzeug",
  "fahrzeuge",
  "fahrzeugen",
  "auto",
  "autos",
  "boote",
  "tier",
  "tiere",
  "tieren",
  "lebewesen",
  "einbruchsspuren",
  "einbruch",
  "feuer",
  "rauch",
  "unfall",
  "unfälle",
  "unfällen",
  "auffälligkeiten",
  "unregelmäßigkeiten",
  "vorfälle",
  "vorfällen",
  "vorkommnisse",
  "ereignisse",
  "aktivität",
  "aktivitäten",
  "bewegung",
  "bewegungen",
  "gegenstände",
  "objekte",
  "gefahren",
  "schäden",
  "spuren",
  "veränderungen",
]);
/**
 * Verben, die nur sagen, ob etwas da ist („ist zu sehen“, „befindet sich“,
 * „konnte festgestellt werden“, „lässt sich erkennen“): Hinter ihnen darf die
 * Verneinung spaeter im Teilsatz stehen.
 */
const PRESENCE = new Set(["ist", "sind", "war", "waren", "wurde", "wurden", "befindet", "befinden", "kann", "können", "konnte", "konnten", "lässt", "lassen"]);
const NOT = new Set(["nicht", "nichts", "kein", "keine", "keinerlei", "weder", "nie", "niemals", "nirgends", "nirgendwo"]);
/** „(nicht) zu sehen“, „(nicht) erkennbar“: mit „nicht“ fehlt die Person, ohne „nicht“ ist sie da. */
const SEEN = new Set([
  "sehen",
  "erkennen",
  "erkennbar",
  "sichtbar",
  "vorhanden",
  "anwesend",
  "auszumachen",
  "festzustellen",
  "entdecken",
  "erkannt",
  "gesehen",
  "gesichtet",
  "entdeckt",
  "festgestellt",
  "beobachtet",
  "erfasst",
]);
/** „nicht im Bild“, „nicht auf dem Gelände“, „nicht da“, „keine Spur“. */
const HERE = new Set(["da", "bild", "bildbereich", "bildausschnitt", "gelände", "szene", "aufnahme", "sichtfeld", "spur"]);
/** „nicht eindeutig zu erkennen“ heisst nicht, dass niemand da ist. */
const DEGREE = new Set(["eindeutig", "klar", "deutlich", "genau", "gut", "sicher", "richtig", "vollständig", "ganz", "scharf", "zweifelsfrei", "näher"]);
/** Hinter diesen Woertern beendet ein Punkt keinen Satz (einzelne Buchstaben wie in „z.B.“ ebenfalls nicht). */
const ABBREVIATION = new Set(["bzw", "ca", "evtl", "ggf", "inkl", "usw", "etc", "vgl", "sog", "bspw", "nr"]);
/** Satzzeichen hinter einer Beschriftung: „Personen: keine“, „Personen – keine“. */
const LABEL_END = new Set([":", "-", "–", "—"]);

interface Word {
  /** Kleingeschrieben; "," fuer ein Komma, Ziffern fuer eine Zahl. */
  lower: string;
  /** Beginnt mit einem Grossbuchstaben (im Deutschen: ein Nomen, wenn es nicht am Satzanfang steht). */
  cap: boolean;
}

interface Sentence {
  words: Word[];
  /** Das Satzzeichen, mit dem der Satz endet ("" am Ende des Textes). */
  end: string;
}

const TOKEN = /\p{L}+(?:-\p{L}+)*|\d+|,|[.!?;:]+|\s[–—-]\s/gu;

/**
 * Text in Saetze zerlegen (Punkt, Ausrufe- und Fragezeichen, Semikolon,
 * Doppelpunkt, Gedankenstrich), jeden Satz in Woerter, Zahlen und Kommas.
 * Klammern und Schraegstriche trennen nur Woerter.
 */
function sentences(text: string): Sentence[] {
  const out: Sentence[] = [{ words: [], end: "" }];
  let last: { lower: string; end: number } | null = null;
  for (const m of text.matchAll(TOKEN)) {
    const raw = m[0];
    const pos = m.index ?? 0;
    const current = out[out.length - 1];
    if (raw === "," || /^\d/.test(raw)) {
      current.words.push({ lower: raw, cap: false });
    } else if (/^\p{L}/u.test(raw)) {
      const lower = raw.toLowerCase();
      current.words.push({ lower, cap: raw[0] !== lower[0] });
      last = { lower, end: pos + raw.length };
    } else {
      // Punkt einer Abkuerzung („z.B.“, „bzw.“) oder zwischen Ziffern („22:15“): kein Satzende.
      const abbreviation = raw === "." && last !== null && last.end === pos && (last.lower.length === 1 || ABBREVIATION.has(last.lower));
      const inNumber = raw.length === 1 && /\d/.test(text[pos - 1] ?? "") && /\d/.test(text[pos + 1] ?? "");
      if (abbreviation || inNumber) continue;
      current.end = raw.trim();
      out.push({ words: [], end: "" });
    }
  }
  return out;
}

const at = (words: readonly Word[], i: number): string => words[i]?.lower ?? "";
/** Eine Zahl ab 1 („2 Personen“). */
const isNumber = (w: string): boolean => /^[1-9]\d*$/.test(w);

function isPerson(w: Word): boolean {
  return SOMEONE.has(w.lower) || (w.cap && PERSON.has(w.lower));
}

/** Woerter mit fester Aufgabe im Satz: Sie sind weder Adjektiv noch Verb. */
function functional(w: string): boolean {
  return (
    w === "," ||
    w === "zu" ||
    w === "sich" ||
    /^\d/.test(w) ||
    CONJUNCTION.has(w) ||
    PREPOSITION.has(w) ||
    PRESENCE.has(w) ||
    NOT.has(w) ||
    NEGATION.has(w) ||
    SEEN.has(w) ||
    HERE.has(w) ||
    CONTRAST.has(w) ||
    ONE.has(w) ||
    SEVERAL.has(w) ||
    ARTICLE.has(w)
  );
}

/** Ein Adjektiv vor dem Nomen: kleingeschrieben (ausser am Satzanfang) und gebeugt („weitere“, „dunkler“). */
function adjective(words: readonly Word[], d: number): boolean {
  const w = words[d];
  return (d === 0 || !w.cap) && !functional(w.lower) && !NO_ADJECTIVE.has(w.lower) && /(?:e|er|en|em|es)$/.test(w.lower);
}

/** Ein gebeugtes Verb in der dritten Person („steht“, „gehen“, „klettern“). */
function finiteVerb(w: Word | undefined): boolean {
  return !!w && !w.cap && !functional(w.lower) && !NO_VERB.has(w.lower) && /(?:t|en|ern|eln)$/.test(w.lower);
}

interface Phrase {
  /** Stelle des ersten Wortes der Nominalgruppe (Artikel, Zahlwort, Adjektiv oder das Personen-Wort selbst). */
  start: number;
  /** Unbestimmter Artikel oder Zahlwort davor ("" = keins). */
  count: string;
}

/** Die Nominalgruppe um das Personen-Wort an Stelle `i`: hoechstens zwei Adjektive, davor Artikel oder Zahlwort. */
function phraseOf(words: readonly Word[], i: number): Phrase {
  let d = i - 1;
  for (let n = 0; n < 2 && d >= 0 && adjective(words, d); n++) d--;
  const w = at(words, d);
  const count = ONE.has(w) || SEVERAL.has(w) || isNumber(w) ? w : "";
  return { start: count ? d : d + 1, count };
}

/**
 * Ende einer Nominalgruppe ab `j`: hoechstens drei kleingeschriebene Woerter
 * (Artikel, Adjektive), dann ein Nomen. Mit `allowed` zaehlen nur Nomen aus
 * dieser Liste und Personen-Woerter. null = dort steht keine.
 */
function nounEnd(words: readonly Word[], j: number, allowed?: ReadonlySet<string>): number | null {
  for (let n = 0; n <= 3; n++) {
    const w = words[j + n];
    if (!w || w.lower === ",") return null;
    if (w.cap) return !allowed || allowed.has(w.lower) || PERSON.has(w.lower) ? j + n + 1 : null;
    if (PRESENCE.has(w.lower) || NOT.has(w.lower) || CONJUNCTION.has(w.lower) || CONTRAST.has(w.lower)) return null;
  }
  return null;
}

/**
 * Index hinter dem Rest des Subjekts ab `j`: weitere Dinge derselben
 * Aufzaehlung („oder ein Fahrzeug“, „, Fahrzeuge oder Tiere“) und Ortsangaben
 * („im Wasser“, „am Zaun des Geländes“). Hinter einem Komma zaehlen nur
 * Woerter aus WATCHED und Personen-Woerter: „Eine Person am Zaun, Gesicht
 * nicht erkennbar“ bleibt eine Person.
 */
function subjectEnd(words: readonly Word[], j: number): number {
  for (;;) {
    while (CONTRAST.has(at(words, j))) j++;
    const w = at(words, j);
    let k: number | null = null;
    if (w === ",") k = nounEnd(words, CONJUNCTION.has(at(words, j + 1)) ? j + 2 : j + 1, WATCHED);
    else if (CONJUNCTION.has(w) || PREPOSITION.has(w)) k = nounEnd(words, j + 1);
    if (k === null) return j;
    // Genitiv hinter dem Nomen: „am Zaun des Geländes“.
    while (GENITIVE.has(at(words, k))) {
      const g = nounEnd(words, k + 1);
      if (g === null) break;
      k = g;
    }
    j = k;
  }
}

/**
 * Sagt der Satz hinter dem Personen-Wort an Stelle `i`, dass die Person
 * fehlt? „… ist/sind (…) nicht (…) zu sehen“, „… befinden sich nicht im
 * Bild“, „… konnte nicht festgestellt werden“, „… gibt es keine“, „…
 * fehlen“. Gesucht wird nur bis zum naechsten Komma. Steht „zu sehen“ vor
 * dem „nicht“, ist die Person da („ist am Zaun zu sehen und betritt das
 * Gelände nicht“).
 *
 * `bare` = das Personen-Wort steht ohne Artikel und Zahlwort („Personen
 * tauchen nicht auf“, „Personen nicht erkennbar“): Gemeint ist niemand
 * Bestimmtes, dann reicht jede Verneinung im Teilsatz.
 *
 * Eine zweite Aussage gehoert nicht mehr dazu: Hinter „und“ mit eigenem
 * Verb endet die Suche („Personen sind im Restaurant und zeigen keine
 * Auffälligkeiten“, „Eine Person ist am Zaun und betritt das Gelände
 * nicht“), hinter einem Vollverb schon am „und“.
 */
function absentAfter(words: readonly Word[], i: number, bare: boolean): boolean {
  let j = subjectEnd(words, i + 1);
  const first = at(words, j);
  if (first === "fehlen" || first === "fehlt" || first === "nein") return true;
  const thereIs = first === "gibt" && at(words, j + 1) === "es";
  const presence = thereIs || PRESENCE.has(first) || ((first === "hält" || first === "halten") && at(words, j + 1) === "sich");
  if (thereIs) j += 2;
  else if (presence) j++;
  if (presence && at(words, j) === "sich") j++;
  let not = false;
  for (let k = j; k < words.length && at(words, k) !== ","; k++) {
    const w = at(words, k);
    if (!not) {
      const and = w === "und" || w === "oder";
      if (NOT.has(w)) {
        if (thereIs || bare) return !DEGREE.has(at(words, k + 1));
        not = true;
      } else if (SEEN.has(w) || (and && finiteVerb(words[k + 1]))) {
        return false;
      } else if (!presence && !CONTRAST.has(w)) {
        // Vollverb: Bei einer bestimmten Person muss die Verneinung direkt folgen.
        if (!bare || and) return false;
      }
    } else if (DEGREE.has(w)) {
      return false;
    } else if (SEEN.has(w) || HERE.has(w)) {
      return true;
    }
  }
  return false;
}

/**
 * Hebt die Nominalgruppe eine Verneinung auf, die weiter vorn im Satz steht?
 *  - Zahlwort in der Mehrzahl: „keine Fahrzeuge, zwei Personen am Steg“.
 *  - Neuer Teilsatz: Die Gruppe beginnt am Satzanfang, hinter einem Komma
 *    oder hinter „, und“, direkt hinter dem Personen-Wort steht ein Verb, und
 *    bis zum naechsten Komma, „und“ oder „oder“ folgt keine Verneinung
 *    („Keine Auffälligkeiten, eine Person steht am Zaun“, „…, Personen
 *    sitzen im Restaurant“).
 * Die verneinte Aufzaehlung geht anders weiter: „keine Fahrzeuge, Personen
 * oder Tiere“, „kein Einbruch, eine Person im Wasser oder ein Feuer“. Der
 * bestimmte Artikel zaehlt nicht („keine Anzeichen, die Personen betreffen“).
 */
function ownClause(words: readonly Word[], i: number, phrase: Phrase): boolean {
  if (SEVERAL.has(phrase.count) || isNumber(phrase.count)) return true;
  const b = phrase.start - 1;
  const opens = phrase.start === 0 || at(words, b) === "," || (at(words, b) === "und" && at(words, b - 1) === ",");
  if (!opens || !finiteVerb(words[i + 1])) return false;
  for (let k = i + 1; k < words.length; k++) {
    const w = at(words, k);
    if (w === "," || w === "und" || w === "oder") break;
    if (NOT.has(w) || NEGATION.has(w)) return false;
  }
  return true;
}

/**
 * Steht direkt vor der Nominalgruppe, dass sie fehlt? „zu sehen ist nicht
 * eine Person“, „statt Personen nur Schatten“, „anstelle von Personen“.
 * Nicht gemeint ist das „nicht“ in der Gruppe: „eine nicht erkennbare Person“.
 */
function deniedPhrase(words: readonly Word[], phrase: Phrase): boolean {
  const b = phrase.start - 1;
  const before = at(words, b);
  if (INSTEAD.has(before) || (before === "von" && at(words, b - 1) === "anstelle")) return true;
  if (before !== "nicht") return false;
  const determiner = at(words, b - 1);
  return !(ONE.has(determiner) || SEVERAL.has(determiner) || ARTICLE.has(determiner) || isNumber(determiner));
}

/**
 * Nennt der Satz des Bildmodells („was“ der Antwort zum Uebersichtsbild) eine
 * Person, die im Bild ist? Regeln im Kopf der Datei.
 */
export function describesPerson(was: string): boolean {
  const all = sentences(was);
  /** Der vorige Satz endet mit einem Doppelpunkt und kuendigt an, was fehlt („Nicht zu sehen:“). */
  let listOfMissing = false;
  for (let s = 0; s < all.length; s++) {
    const { words, end } = all[s];
    /** Gilt gerade eine Verneinung, die weiter vorn steht? */
    let negated = listOfMissing;
    /** Enthaelt der Satz eine Verneinung? */
    let denies = false;
    /** „nicht“ irgendwo vorher im Satz bzw. seit dem letzten Komma. */
    let sawNot = false;
    let notOpen = false;
    /** „um“ seit dem letzten Komma, ohne „ist/sind“ dahinter: „um Personen zu erkennen“. */
    let purpose = false;
    for (let i = 0; i < words.length; i++) {
      const w = words[i].lower;
      if (w === ",") {
        notOpen = false;
        purpose = false;
      } else if (CONTRAST.has(w) || (w === "bis" && at(words, i + 1) === "auf")) {
        // „auch nur eine Person“ ist kein Gegensatz.
        if (!(w === "nur" && at(words, i - 1) === "auch")) negated = false;
      } else if (NEGATION.has(w) || (w === "frei" && at(words, i + 1) === "von")) {
        negated = true;
        denies = true;
      } else if (w === "nicht") {
        sawNot = true;
        notOpen = true;
        denies = true;
      } else if (notOpen && (SEEN.has(w) || HERE.has(w))) {
        // „Nicht zu sehen sind Personen oder Fahrzeuge“, „nicht erkennbar, dass …“.
        negated = true;
      } else if (w === "dass" && (sawNot || at(words, i - 1) === "als")) {
        negated = true;
      } else if (w === "um") {
        purpose = true;
      } else if (PRESENCE.has(w)) {
        purpose = false;
      } else if (isPerson(words[i])) {
        const phrase = phraseOf(words, i);
        if (negated && !ownClause(words, i, phrase)) continue;
        if (deniedPhrase(words, phrase)) continue;
        const tail = subjectEnd(words, i + 1);
        if (purpose && at(words, tail) === "zu") continue;
        const bare = !phrase.count && !ARTICLE.has(at(words, phrase.start - 1));
        if (absentAfter(words, i, bare)) continue;
        // Beschriftung statt Satz: „Personen: keine“, „Personen im Bild: 0“.
        if (LABEL_END.has(end) && tail === words.length) {
          const next = at(all[s + 1]?.words ?? [], 0);
          if (next === "" || next === "nein" || NOT.has(next) || NEGATION.has(next)) continue;
        }
        return true;
      }
    }
    // „Keine Auffälligkeiten wie:“, „Es fehlen:“, „Nicht zu sehen:“. Nicht: „Keine Vorfälle im Bild:“.
    const last = at(words, words.length - 1);
    listOfMissing = end === ":" && ((denies && last === "wie") || NEGATION.has(last) || (sawNot && (SEEN.has(last) || HERE.has(last))));
  }
  return false;
}
