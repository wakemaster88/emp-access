import { test } from "node:test";
import assert from "node:assert/strict";
import { describesPerson } from "./sentinel-text-rules.js";

/** Jeden Satz einzeln pruefen, damit ein Fehlschlag den Satz nennt. */
function check(expected: boolean, list: readonly string[]): void {
  for (const was of list) assert.equal(describesPerson(was), expected, `${expected ? "nennt eine Person" : "nennt keine Person"}: ${was}`);
}

/*
 * Echte Saetze des Bildmodells aus dem Hub-Log: alle 119 verschiedenen Saetze
 * mit einem Personen-Wort aus den Urteilen „unauffaellig“ vom 05. bis
 * 23.12.2026 (350 Urteile, zwei Ausgaben des Bildmodells), von Hand
 * zugeordnet. Ohne Kamera und Uhrzeit. Zwei Saetze sind wie im Betrieb nach
 * 400 Zeichen abgeschnitten (parseVerdict).
 */

/** 32 Saetze, in denen das Bildmodell eine Person beschreibt und trotzdem „auffaellig“: false meldete. */
const REAL_PERSON = [
  "Eine Person bewegt sich im Innenraum des geschlossenen Gebäudes.",
  "Eine Person im Inneren des Shops, die Anlage ist geschlossen",
  "Eine Person in blauer Jacke und Jeans geht auf dem Gelände entlang der Gebäudewand.",
  "Eine Person ist an einem Zaun im rechten Bildbereich zu sehen, die sich dort aufhält.",
  "Eine Person ist an einem Zaun im rechten Bildbereich zu sehen, die sich mit einem Gegenstand beschäftigt, der wie ein Kabel oder ein Werkzeug aussieht. Es handelt sich vermutlich um eine technische Wartung oder Reparatur.",
  "Eine Person ist an einem Zaun in der rechten oberen Ecke des Bildes zu sehen, die sich dort aufhält und möglicherweise etwas beobachtet oder untersucht.",
  "Eine Person ist auf dem Gelände zu sehen, die sich an einem Zaun entlang bewegt.",
  "Eine Person spaziert auf dem gepflasterten Weg neben dem Gebäude.",
  "Eine Person steht am Ufer, nahe einem Zaun, und scheint die Anlage zu inspizieren oder zu verlassen.",
  "Mehrere Personen laden Gegenstände in die Kofferraume von Fahrzeugen, während eine weitere Person einen Karton trägt. Die Szene wirkt wie eine normale Abfahrt nach einer Veranstaltung.",
  "Zwei Personen stehen am Ende des Bootsstegs und scheinen sich zu unterhalten.",
  "Ein Mann in einer schwarzen Jacke steht im Eingangsbereich des Geschäfts und betrachtet die angebotenen Produkte. Es sind keine Anzeichen für Unregelmäßigkeiten oder Gefahren sichtbar.",
  "Ein Mann sitzt im Shop und repariert oder justiert etwas an seiner Kleidung. Im Hintergrund ist ein weiterer Mann an einem Schreibtisch zu sehen. Es gibt keine Anzeichen von Unfall, Einbruch, Feuer oder Personen außerhalb des Gebäudes.",
  "Ein Mann steht im Geschäft und betrachtet die angebotenen Produkte. Es gibt keine Anzeichen von Unregelmäßigkeiten oder Gefahren.",
  "Ein Mann steht im Inneren des Geschäfts, das sich auf Wassersportartikel spezialisiert hat. Er betrachtet die Produkte, und es gibt keine Anzeichen von Unregelmäßigkeiten oder Gefahren.",
  "Eine Person bewegt sich auf dem gepflasterten Bereich neben dem Gebäude, keine auffälligen Vorfälle",
  "Eine Person ist im Inneren des Geschäfts zu sehen, die sich in einem Bereich mit Wassersportartikeln befindet. Es gibt keine Anzeichen von Unfall, Einbruch, Feuer oder anderen Auffälligkeiten.",
  "Eine Person ist im Spiegel des Shops zu sehen, keine auffälligen Aktivitäten",
  "Eine Person steht im Geschäft und betrachtet Kleidung. Es gibt keine Anzeichen von Unfall, Einbruch, Feuer oder Personen außerhalb des Gebäudes.",
  "Eine Person steht im Hintergrund des Geschäfts, aber sie scheint sich nur in der Anlage zu bewegen und keine ungewöhnlichen Aktivitäten zu zeigen.",
  "Im Bild sind Personen im Restaurantbereich zu sehen, keine auffälligen Vorfälle.",
  "Im Inneren des Geschäfts ist eine Person im Hintergrund zu sehen, die sich in einem Bereich mit Produkten bewegt. Es gibt keine Anzeichen von Unfall, Einbruch, Feuer oder anderen Auffälligkeiten.",
  "Im Inneren des Geschäfts ist eine Person zu sehen, die sich im Hintergrund bewegt. Es gibt keine Anzeichen von Unfall, Einbruch, Feuer oder Personen im Wasser.",
  "Keine auffälligen Vorfälle; Menschen in einem Innenraum (vermutlich Restaurant) mit Essen, keine Anzeichen für Einbruch, Feuer, Unfall oder Personen im Wasser",
  "Keine auffälligen Vorfälle; Personen sitzen in einem Innenraum (vermutlich Restaurant/Bar) ohne Anzeichen für Unfall, Einbruch oder andere Gefahren.",
  "Mehrere Personen laden Gegenstände in ihre Fahrzeuge, die auf einem Parkplatz am See geparkt sind. Ein Mann trägt zwei Koffer über den Parkplatz. Es gibt keine Anzeichen von Unfall, Einbruch, Feuer oder Personen im Wasser.",
  "Mehrere Personen sind im Parkplatzbereich aktiv und laden Gegenstände in ihre Fahrzeuge. Ein Mann in blauer Jacke geht über den Parkplatz. Es gibt keine Anzeichen von Unfall, Einbruch, Feuer oder Personen im Wasser.",
  "Mehrere Personen sind im Parkplatzbereich aktiv, einige packen ihre Fahrzeuge aus, andere sitzen oder stehen in der Nähe ihrer Fahrzeuge. Ein Mann trägt eine Box und geht über einen Gehweg. Es gibt keine Anzeichen von Unfällen, Einbrüchen, Feuer oder Personen im Wasser.",
  "Mehrere Personen sind im Parkplatzbereich aktiv, sie laden oder entladen ihre Fahrzeuge. Es sind keine Anzeichen für Unregelmäßigkeiten, Einbruch, Feuer oder Unfälle zu erkennen.",
  "Zwei Personen gehen auf dem Parkplatz und tragen Gegenstände. Die Anlage ist geschlossen, aber es gibt keine Anzeichen für Unregelmäßigkeiten.",
  "Zwei Personen gehen auf dem Steg entlang, keine weiteren Auffälligkeiten.",
  "Zwei Personen stehen am Ufer rechts im Bild, nahe einem kleinen Tisch und Fässern. Sie scheinen sich zu unterhalten oder zu entspannen, ohne auf die Anlage zu schauen.",
];

/** 87 Saetze, die sagen, dass niemand da ist: 86 mit der Verneinung davor, einer mit der Verneinung danach. */
const REAL_NOBODY = [
  "Das Bild zeigt das Innere eines Geschäfts mit Sportausrüstung wie Snowboards und Skischuhen, keine Personen oder auffälligen Vorfälle.",
  "Das Bild zeigt den Innenraum eines Shops mit Wassersportartikeln. Es sind keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle zu sehen. Die Szene ist ruhig und entspricht dem Zustand einer geschlossenen Anlage.",
  "Das Bild zeigt den Innenraum eines Wasserski-Shops mit Kleidung und Ausrüstung. Es sind keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle zu sehen.",
  "Das Bild zeigt den Innenraum eines Wasserski-Shops. Es sind keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle zu sehen. Die Szene ist ruhig und entspricht dem Zustand einer geschlossenen Anlage.",
  "Das Bild zeigt den Innenraum eines Wasserski-Shops. Es sind keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle zu sehen. Die Szene ist ruhig und entspricht dem Zustand eines geschlossenen Geschäfts.",
  "Das Bild zeigt den Innenraum eines Wassersportgeschäfts mit Schuhen, Boards und Kleidung. Es sind keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle zu sehen.",
  "Das Bild zeigt den Innenraum eines Wassersportgeschäfts, vermutlich eine Auslage mit Skischuhen, Boards und Kleidung. Es sind keine Personen, Fahrzeuge, Unfälle, Feuer oder Rauch zu sehen. Die Szene ist ruhig und entspricht dem Zustand einer geschlossenen Anlage.",
  "Das Bild zeigt den Innenraum eines Wassersportgeschäfts, vermutlich eine Schuh- und Ausrüstungsboutique. Es sind keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle zu erkennen. Die Szene ist ruhig und scheint normal für einen geschlossenen Laden zu sein.",
  "Das Bild zeigt den Innenraum eines Wassersportgeschäfts, vermutlich eine Schuh- und Ausrüstungsboutique. Es sind keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle zu sehen. Die Szene ist ruhig und ordentlich, mit Produkten wie Boots, Boards und Wettkleidung aufgestellt. Die Treppe und die Gänge sind leer. Es handelt sich um eine normale, geschlossene Geschäftszeit ohne Anzeichen von V",
  "Das Bild zeigt den Innenraum eines Wassersportgeschäfts, vermutlich eine Schuh- und Ausrüstungsboutique. Es sind keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle zu sehen. Die Szene ist ruhig und ordentlich, mit Produkten wie Skischuhen, Boards und Wettkleidung aufgestellt. Die Treppe und die Gänge sind leer. Es handelt sich um eine normale, geschlossene Geschäftszeit ohne Anzeichen ",
  "Das Bild zeigt den Innenraum eines Wassersportgeschäfts. Es sind verschiedene Ausrüstungsgegenstände wie Skistiefel, Boards und Schwimmwesten aufgestellt. Im Hintergrund ist ein Spiegel zu sehen, der einen Blick in einen anderen Bereich des Geschäfts ermöglicht. Es gibt keine Anzeichen von Personen, Einbruch, Feuer, Unfällen oder anderen Auffälligkeiten.",
  "Das Bild zeigt den Innenraum eines Wassersportgeschäfts. Es sind verschiedene Ausrüstungsgegenstände wie Skistiefel, Boards und Schwimmwesten aufgestellt. Im Hintergrund ist ein Spiegel zu sehen, der einen Blick in einen anderen Bereich des Geschäfts ermöglicht. Es gibt keine Anzeichen von Personen, Unfällen, Feuer oder Einbruchsspuren.",
  "Das Überwachungsbild zeigt den Innenraum eines Wasserski-Shops. Es sind keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle zu sehen. Die Szene ist ruhig und entspricht dem Zustand eines geschlossenen Geschäfts.",
  "Der Shop ist leer, keine Personen oder Fahrzeuge, keine Einbruchsspuren, Feuer oder Unfälle zu erkennen.",
  "Die Anlage ist geschlossen und das Gelände ist leer, keine Personen oder Fahrzeuge sind sichtbar.",
  "Die Anlage ist geschlossen und das Gelände ist leer. Es sind keine Personen, Fahrzeuge oder Unregelmäßigkeiten zu erkennen.",
  "Die Anlage ist geschlossen und das Überwachungsbild zeigt den Innenraum des Shops mit Produkten, Stufen und Spiegeln. Es gibt keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle.",
  "Die Anlage ist geschlossen und das Überwachungsbild zeigt den Innenraum eines Shops mit Produkten, Stufen und einem Spiegel. Es gibt keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle.",
  "Die Anlage ist geschlossen und das Überwachungsbild zeigt eine leere, gut beleuchtete Ladenfläche mit Schuhen und Ausrüstung. Es gibt keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle.",
  "Die Anlage ist geschlossen und das Überwachungsbild zeigt eine leere, gut beleuchtete Ladenfläche mit Schuhen und Ausrüstung. Es gibt keine Personen, Fahrzeuge, Unfälle, Feuer oder Rauch.",
  "Die Anlage ist geschlossen und es gibt keine Auffälligkeiten. Die Szene ist ruhig und leer, ohne Personen oder Fahrzeuge.",
  "Die Anlage ist geschlossen und leer, keine Personen oder Fahrzeuge sind sichtbar, keine Unregelmäßigkeiten.",
  "Die Anlage ist geschlossen und leer, keine Personen oder Fahrzeuge sind sichtbar.",
  "Die Anlage ist geschlossen, das Wasser ist ruhig, und es gibt keine Personen oder Fahrzeuge auf dem Gelände. Einige Strukturen wie der Zaun und die Werbetafel sind sichtbar, aber es gibt keine Anzeichen für Unregelmäßigkeiten.",
  "Die Anlage ist geschlossen, das Überwachungsbild zeigt den Innenraum eines Shops mit Wassersportartikeln. Es sind keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle zu erkennen. Die Szene ist ruhig und unbedenklich.",
  "Die Anlage ist geschlossen, es gibt keine Personen oder Fahrzeuge auf dem Gelände, keine Einbruchsspuren, keine Feuer oder Rauch, keinen Unfall und keine Personen im Wasser.",
  "Die Anlage ist leer und ruhig. Es sind keine Personen, Fahrzeuge oder Anzeichen von Unfall, Einbruch oder Feuer zu sehen. Die Szene ist normal für eine geschlossene Wasserski- und Freizeitanlage in der Nacht.",
  "Die Anlage ist leer und ruhig. Es sind keine Personen, Fahrzeuge oder Anzeichen von Unfall, Einbruch oder Feuer zu sehen. Die Szene ist normal für eine geschlossene Wasserski- und Freizeitanlage nachts.",
  "Die Szene ist leer, keine Personen, Fahrzeuge oder Anzeichen für Vorfälle zu erkennen.",
  "Die Szene ist leer, keine Personen, Fahrzeuge oder auffälligen Vorfälle erkennbar.",
  "Die Szene zeigt eine leere, beleuchtete Straße und Umgebung der Wasserski- und Freizeitanlage bei Nacht. Es sind keine Personen, Fahrzeuge, Einbruchsspuren, Feuer, Rauch, Unfälle oder Personen im Wasser zu erkennen. Die Anlage scheint unberührt und sicher zu sein.",
  "Die Szene zeigt eine leere, gut beleuchtete Straße und einen Gehweg in der Nacht. Es sind keine Personen, Fahrzeuge oder Anzeichen von Unfall, Einbruch oder Feuer zu erkennen. Die Umgebung wirkt ruhig und unberührt.",
  "Die Szene zeigt eine ruhige Außenwand mit drei Klimaanlagen, einer Tür und einem Fenster. Es gibt keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle. Die Umgebung ist dunkel, aber die Klimaanlagen und die Tür sind gut beleuchtet.",
  "Drei Außenkühler sind auf dem gepflasterten Bereich neben dem Gebäude platziert, ein roter Eimer steht auf einem Kühler und es sind gestapelte Kisten im Grasbereich zu sehen. Keine Personen, Fahrzeuge oder Anzeichen für Unfälle, Einbrüche oder Feuer sind erkennbar.",
  "Drei weiße Außenblöcke von Klimaanlagen stehen auf dem gepflasterten Bereich neben dem Gebäude. Im Hintergrund sind Getränkekratzer gestapelt. Die Szene ist leer, ohne Personen oder Fahrzeuge, und es gibt keine Anzeichen von Unfall, Einbruch oder Gefahren.",
  "Drei weiße Außenblöcke von Klimaanlagen stehen auf dem gepflasterten Bereich neben dem Gebäude. Im Hintergrund sind Getränkekratzer und ein Zaun zu sehen. Die Szene ist leer, ohne Personen oder Fahrzeuge.",
  "Drei weiße Außenblöcke von Klimaanlagen stehen auf dem gepflasterten Bereich neben dem Gebäude. Im Hintergrund sind Kisten gestapelt und ein Zaun oder Torbereich ist teilweise sichtbar. Keine Personen, Fahrzeuge oder Anzeichen von Unfall, Einbruch oder Gefahren sind zu erkennen.",
  "Drei weiße Außenblöcke von Klimaanlagen stehen auf dem gepflasterten Bereich neben dem Gebäude. Im Hintergrund sind stapelbare Kisten und ein Zaun zu sehen. Die Szene ist leer, ohne Personen oder Fahrzeuge.",
  "Drei weiße Klimaanlagen sind an der Außenwand des Gebäudes angebracht. Im Hintergrund sind Getränkekartons auf dem Boden zu sehen. Die Szene ist leer, ohne Personen oder Fahrzeuge.",
  "Drei weiße Klimaanlagen sind an der Außenwand des Gebäudes angebracht. Im Hintergrund sind Getränkekratzer und ein Zaun zu sehen. Die Szene ist leer, ohne Personen oder Fahrzeuge.",
  "Drei weiße Klimaanlagen sind an der Außenwand des Gebäudes angebracht. Im Hintergrund sind Kisten und ein gepflasterter Bereich zu sehen. Die Szene ist leer, ohne Personen oder Fahrzeuge.",
  "Drei weiße Klimaanlagen sind an der Außenwand des Gebäudes angebracht. Im Hintergrund sind Stapel von Kisten zu sehen. Die Szene ist leer, ohne Personen oder Fahrzeuge.",
  "Drei weiße Klimaanlagen sind an der Außenwand des Gebäudes angebracht. Im Hintergrund sind mehrere Kisten gestapelt. Die Szene ist ruhig und zeigt keine Anzeichen von Vandalismus, Unfällen oder Personen.",
  "Drei weiße Klimaanlagen sind an der Außenwand eines Gebäudes angebracht. Im Hintergrund sind Getränkekratzer und ein Zaun zu sehen. Die Szene ist leer, ohne Personen oder Fahrzeuge.",
  "Drei weiße Klimaanlagen sind auf dem gepflasterten Bereich vor dem Gebäude platziert. Der Boden ist nass und mit Blättern bedeckt. Im Hintergrund stehen Kisten. Es gibt keine Personen, Fahrzeuge oder Anzeichen von Unfall, Einbruch oder Feuer.",
  "Drei weiße Klimaanlagen stehen auf dem gepflasterten Bereich neben dem Gebäude. Im Hintergrund sind Getränkekratzer gestapelt. Die Szene ist leer, ohne Personen oder Fahrzeuge.",
  "Drei weiße Klimaanlagen stehen auf dem gepflasterten Bereich neben dem Gebäude. Im Hintergrund sind Getränkekratzer und ein Zaun zu sehen. Die Szene ist leer, ohne Personen oder Fahrzeuge.",
  "Drei weiße Klimaanlagen stehen auf dem gepflasterten Bereich neben dem Gebäude. Im Hintergrund sind Kisten und ein Zaun zu sehen. Die Szene ist leer, ohne Personen oder Fahrzeuge.",
  "Ein Geschäft mit Wassersportausrüstung (z.B. Snowboards, Boots, Schwimmwesten), keine Personen oder Anzeichen für Unregelmäßigkeiten",
  "Eine Person oder ein Fahrzeug ist nicht auf dem Gelände zu sehen. Es gibt keine Anzeichen von Einbruch, Feuer, Unfällen oder Personen im Wasser. Die Szene ist ruhig und entspricht dem Zustand einer geschlossenen Anlage.",
  "Es regnet, und die Oberfläche des Geländes ist nass und spiegelt das Licht der Straßenlaternen wider. Es sind keine Personen, Fahrzeuge oder andere auffällige Ereignisse zu erkennen.",
  "Im Shopbereich der Wasserski-Anlage sind Sportausrüstungen wie Snowboards, Boots und Schwimmwesten ausgestellt, keine Personen oder Vorfälle sind erkennbar.",
  "Im Überwachungsbild ist das Innere eines Shops mit Sportausrüstung zu sehen, keine Personen oder Vorfälle erkennbar.",
  "Im Überwachungsbild ist ein Geschäft mit Wassersportausrüstung zu sehen, keine Personen, Fahrzeuge oder auffällige Vorfälle erkennbar.",
  "Keine Person oder Fahrzeug auf dem Gelände, keine Anzeichen für Einbruch, Feuer, Unfall oder Personen im Wasser.",
  "Keine Person, Fahrzeug oder auffällige Aktivität erkennbar. Die Szene ist leer und zeigt nur technische Geräte und Gebäudeelemente.",
  "Keine Personen, Fahrzeuge oder Anzeichen für Unfälle oder Einbrüche; das Gelände ist leer und ordnungsgemäß.",
  "Keine Personen, Fahrzeuge oder auffälligen Vorfälle erkennbar.",
  "Keine Personen, Fahrzeuge oder auffälligen Vorfälle; leerer Bereich mit Außenanlagen",
  "Keine Personen, Fahrzeuge, Einbruchsspuren, Feuer, Unfall oder Menschen im Wasser zu sehen.",
  "Keine Personen, Fahrzeuge, Einbruchsspuren, Feuer, Unfälle oder Menschen im Wasser erkennbar. Es sind lediglich technische Geräte (Klimaanlagen), ein roter Eimer und Lagermaterialien zu sehen.",
  "Keine Personen, Fahrzeuge, Einbruchsspuren, Feuer, Unfälle oder Menschen im Wasser zu sehen.",
  "Keine Personen, Fahrzeuge, Einbruchsspuren, Feuer, Unfälle oder Menschen im Wasser zu sehen. Lediglich die Außenanlagen wie Klimageräte, eine Tür, ein Fenster und ein roter Eimer sind erkennbar.",
  "Keine Personen, Fahrzeuge, Einbruchsspuren, Feuer, Unfälle oder Menschen im Wasser. Es handelt sich um eine leere Szene.",
  "Keine Personen, Fahrzeuge, Einbruchsspuren, Feuer, Unfälle oder Menschen im Wasser; lediglich technische Geräte (Klimaanlagen) und Gebäudeelemente in einer leeren Szene",
  "Keine Personen, Fahrzeuge, Einbruchsspuren, Feuer, Unfälle oder Personen im Wasser erkennbar.",
  "Keine auffälligen Elemente wie Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle erkennbar",
  "Keine auffälligen Elemente wie Personen, Fahrzeuge, Einbruchsspuren, Feuer, Unfall oder Personen im Wasser zu sehen",
  "Keine auffälligen Elemente: Das Bild zeigt den Innenraum eines Shops mit Wasserski-Ausrüstung (Lebenswesten, Schuhe, Handschuhe), keine Personen, Fahrzeuge, Einbruchsspuren, Feuer, Unfälle oder Menschen im Wasser.",
  "Keine auffälligen Vorfälle oder Personen erkennbar",
  "Keine auffälligen Vorfälle oder Personen erkennbar.",
  "Keine auffälligen Vorfälle oder Personen im Bild",
  "Keine auffälligen Vorfälle oder Personen im Bild.",
  "Keine auffälligen Vorfälle oder Personen im Bild. Der Raum ist leer und zeigt eine ordentliche, geschlossene Anlage ohne Anzeichen für Einbruch, Unfall oder andere Probleme.",
  "Keine auffälligen Vorfälle: Das Bild zeigt das Innere eines Shops mit Wassersportartikeln, keine Personen, Fahrzeuge, Einbruchsspuren, Feuer, Unfälle oder Menschen im Wasser.",
  "Keine auffälligen Vorfälle: keine Personen, Fahrzeuge, Einbruchsspuren, Feuer, Unfälle oder Menschen im Wasser zu erkennen.",
  "Keine auffälligen Vorfälle; das Bild zeigt das Innere eines Shops mit Sportausrüstung, keine Personen oder Anzeichen für Unregelmäßigkeiten.",
  "Keine auffälligen Vorfälle; das Bild zeigt das geschlossene Shop-Gebäude mit Sportausrüstung, keine Personen oder Gefahren erkennbar",
  "Keine auffälligen Vorfälle; keine Personen, Fahrzeuge, Einbruchsspuren, Feuer, Unfälle oder Personen im Wasser zu sehen.",
  "Keine auffälligen Vorkommnisse. Die Anlage ist geschlossen, das Wasser ist ruhig, und es gibt keine Personen oder Fahrzeuge auf dem Gelände.",
  "Keine auffälligen Vorkommnisse. Die Anlage ist geschlossen, das Wasser ist ruhig, und es sind keine Personen oder Fahrzeuge zu sehen.",
  "Keine auffälligen Vorkommnisse. Die Szene zeigt drei Außenkühler an der Wand eines Gebäudes, einen gepflasterten Bereich und einige Kisten im Hintergrund. Es sind keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle zu erkennen.",
  "Keine auffälligen Vorkommnisse. Die Szene zeigt drei Außenkühler an der Wand eines Gebäudes, einen gepflasterten Weg und einen Bereich mit Gras und Kisten. Es sind keine Personen, Fahrzeuge, Einbruchsspuren, Feuer oder Unfälle zu erkennen.",
  "Leere Szene ohne Personen, Fahrzeuge oder Anzeichen von Unfällen/Einbrüchen.",
  "Leere Szene ohne Personen, Fahrzeuge oder auffällige Vorfälle",
  "Regen auf dem Gelände, Spiegelungen von Lichtern auf nasser Oberfläche, keine Personen oder Fahrzeuge, keine Anzeichen von Unfall, Einbruch oder Gefahrensituation.",
  "keine Personen oder Fahrzeuge, alles ordnungsgemäß",
];

test("describesPerson: echte Sätze, in denen das Bildmodell eine Person beschreibt", () => {
  assert.equal(REAL_PERSON.length, 32);
  check(true, REAL_PERSON);
});

test("describesPerson: echte Sätze, die sagen, dass niemand da ist", () => {
  assert.equal(REAL_NOBODY.length, 87);
  check(false, REAL_NOBODY);
});

test("describesPerson: leerer Text und Text ohne Wörter", () => {
  check(false, ["", "   ", "…", "{}", "12:30"]);
});

/* Ab hier ausgedachte Saetze: Formen, die im Log noch nicht vorkamen. */

test("describesPerson: Verneinung vor dem Personen-Wort gilt bis zum Satzende", () => {
  // „keine“, „ohne“, „weder“, „frei von“, „0“: Was danach im selben Satz steht, ist verneint.
  check(false, [
    "Niemand ist zu sehen.",
    "Es ist niemand auf dem Gelände.",
    "Weder Personen noch Fahrzeuge sind zu sehen.",
    "Kein Mensch weit und breit.",
    "Die Szene ist frei von Personen und Fahrzeugen.",
    "Es deutet nichts auf Personen hin.",
    "Von Personen keine Spur.",
    "Es fehlt jede Spur von Personen.",
    "0 Personen, 0 Fahrzeuge.",
    "Null Personen im Bild.",
    "Keine Fahrzeuge bzw. Personen zu sehen.",
    "Keine Fahrzeuge, keine Personen sichtbar.",
    "Keine Fahrzeuge, Personen ebenfalls nicht.",
    "Keine Fahrzeuge, Personen auch nicht.",
    "Keine Fahrzeuge, Personen sind nicht sichtbar.",
    "Keine Fahrzeuge, Personen befinden sich nicht auf dem Gelände.",
    "Keine Fahrzeuge, Personen wurden nicht gesehen.",
    "Es gibt keine Anzeichen dafür, dass Personen anwesend sind.",
    "Es gibt keine Anzeichen dafür, dass Personen eingedrungen sind.",
    "Es gibt keine Hinweise, dass sich eine Person auf dem Gelände befindet.",
    "Es gibt keine Anzeichen für einen Einbruch, eine Person im Wasser oder ein Feuer.",
    "Es ist kein Fahrzeug oder eine Person zu sehen.",
    "Weder ein Fahrzeug noch eine Person bewegt sich im Bild.",
    "Es gibt keine Anzeichen, die Personen betreffen.",
    "Keine auffälligen Elemente (Personen, Fahrzeuge, Feuer).",
    "Leere Szene (keine Personen).",
    "Keine Personen, sondern nur Tiere.",
    "Es sind nur Fahrzeuge und keine Personen zu sehen.",
    "Keine Fahrzeuge, aber auch keine Personen.",
    "Es sind keine Fahrzeuge oder auch nur Personen zu sehen.",
  ]);
});

test("describesPerson: Frage, Zweck und Nebensatz behaupten keine Person", () => {
  // „ob Personen …“, „um Personen zu erkennen“, „nicht zu erkennen, dass …“.
  check(false, [
    "Es ist nicht erkennbar, ob Personen anwesend sind.",
    "Unklar, ob sich Personen auf dem Gelände befinden.",
    "Es ist nicht zu erkennen, dass sich Personen im Bild befinden.",
    "Das Bild ist zu dunkel, um Personen zu erkennen.",
    "Das Bild ist zu dunkel, um Details oder Personen zu erkennen.",
    "Das Bild ist zu dunkel, als dass Personen erkennbar wären.",
    "Nicht zu sehen sind Personen oder Fahrzeuge.",
    "Zu sehen sind nicht Personen, sondern Tiere.",
    "Nicht eine einzige Person ist im Bild.",
  ]);
});

test("describesPerson: Verneinung hinter dem Personen-Wort: Die Person fehlt", () => {
  // „… sind nicht zu sehen“, „… gibt es keine“, „… fehlen“, auch hinter einer Aufzählung oder Ortsangabe.
  check(false, [
    "Personen sind aber nicht zu sehen.",
    "Personen, Fahrzeuge oder Tiere sind nicht zu sehen.",
    "Personen oder andere Auffälligkeiten sind nicht zu erkennen.",
    "Personen oder Lebewesen sind nicht zu sehen.",
    "Personen im Wasser nicht erkennbar.",
    "Personen gibt es keine.",
    "Personen sind keine zu sehen.",
    "Personen sind auf dem Bild nicht zu sehen.",
    "Personen befinden sich nicht im Bild.",
    "Personen wurden nicht erkannt.",
    "Personen fehlen.",
    "Fahrzeuge ja, Personen nein.",
    "Nur Fahrzeuge, Personen sind keine zu sehen.",
    "Eine Person ist nicht mehr zu sehen.",
    "Die Person ist nicht auf dem Gelände, sondern auf der Straße.",
  ]);
});

test("describesPerson: Beschriftung und Liste statt Satz", () => {
  // „Personen: keine“, „Nicht zu sehen: Personen, Fahrzeuge“.
  check(false, [
    "Personen: keine",
    "Personen: 0",
    "Personen: nein, Fahrzeuge: nein",
    "Personen – keine",
    "Nicht zu sehen: Personen, Fahrzeuge, Einbruchsspuren.",
    "Keine auffälligen Elemente wie: Personen, Fahrzeuge, Feuer.",
    "Es fehlen: Personen, Fahrzeuge.",
  ]);
  check(true, [
    "Personen: 2",
    "Zu sehen sind zwei Personen: ein Mann und eine Frau.",
  ]);
});

test("describesPerson: Nur ganze Personen-Wörter zählen, Wörter des Straßenverkehrs nicht", () => {
  // „Weihnachtsmann“ ist kein „Mann“, „gestalten“ kein Mensch; Fußgänger und Fahrer stehen bewusst nicht in der Liste.
  check(false, [
    "Ein Weihnachtsmann aus Plastik steht im Schaufenster.",
    "Eine Personenwaage steht im Regal.",
    "Regale und Auslagen gestalten den Raum.",
    "Der Bereich ist menschenleer.",
    "Ein Fußgänger geht auf dem Gehweg an der Straße vorbei.",
    "Ein Auto fährt vorbei, der Fahrer ist nicht zu erkennen.",
    "Man sieht nur den leeren Parkplatz.",
  ]);
});

test("describesPerson: Person ist da, auch mit „nicht“ im Satz", () => {
  // „nicht eindeutig zu erkennen“ und „Gesicht nicht erkennbar“ heißen nicht, dass niemand da ist.
  check(true, [
    "Am Zaun steht jemand.",
    "Jemand klettert über den Zaun.",
    "Eine dunkle Gestalt bewegt sich am Tor.",
    "Zwei Kinder spielen am Ufer.",
    "Ein Kunde betrachtet die Produkte im Shop.",
    "Gäste sitzen an den Tischen im Restaurant.",
    "Ein Angler sitzt am Ufer.",
    "2 Personen am Steg.",
    "Zwei Personen am Steg zu sehen.",
    "Rund um das Gebäude sind Personen zu sehen.",
    "Um das Feuer stehen mehrere Personen.",
    "Eine Person ist nicht eindeutig zu erkennen.",
    "Eine Person ist nicht klar erkennbar.",
    "Eine Person ist nicht zu identifizieren.",
    "Eine nicht erkennbare Person steht am Tor.",
    "Eine nicht näher erkennbare Person steht am Tor.",
    "Ein nicht identifizierter Mann steht am Tor.",
    "Eine Person am Zaun, Gesicht nicht erkennbar.",
    "Zwei Personen gehen am Zaun entlang, ihre Gesichter sind nicht zu erkennen.",
    "Eine Person ist am Zaun zu sehen und betritt das Gelände nicht.",
    "Eine Person ist am Zaun zu sehen, betritt aber nicht das Gelände.",
    "Eine Person steht am Zaun und betritt das Gelände nicht.",
    "Eine Person ist nicht im Wasser.",
    "Personen sind kaum zu erkennen.",
    "Möglicherweise eine Person am Zaun, aber nicht eindeutig.",
    "Außer einem Mitarbeiter ist niemand zu sehen.",
    "Keine Personen außer zwei Mitarbeitern im Shop.",
  ]);
});

test("describesPerson: Gegensatz, Zahlwort und neuer Teilsatz heben eine Verneinung auf", () => {
  // „Kein Fahrzeug, aber eine Person“, „keine Fahrzeuge, zwei Personen“, „Keine Auffälligkeiten, eine Person steht am Zaun“.
  check(true, [
    "Kein Fahrzeug, aber eine Person am Tor.",
    "Keine Personen oder Fahrzeuge, nur ein Mann am Tor.",
    "Es ist nichts zu sehen außer einer Person am Tor.",
    "Keine Auffälligkeiten, zwei Personen gehen am Steg entlang.",
    "Keine auffälligen Vorfälle, eine Person steht am Zaun.",
    "Keine auffälligen Vorfälle, eine weitere Person steht am Zaun.",
    "Keine auffälligen Vorfälle, Personen sitzen in einem Innenraum.",
    "Keine Fahrzeuge, zwei Personen am Steg.",
    "Keine Fahrzeuge und mehrere Personen am Ufer.",
    "0 Fahrzeuge, 2 Personen.",
    "Keine auffälligen Vorfälle: Zwei Personen gehen auf dem Steg entlang.",
    "Keine auffälligen Vorfälle: Eine Person steht am Tor.",
    "Keine auffälligen Vorfälle im Bild: Eine Person steht am Tor.",
    "Keine auffälligen Vorfälle: Menschen in einem Innenraum mit Essen.",
    "Keine auffälligen Vorfälle: Im Inneren des Geschäfts ist eine Person zu sehen.",
    "Das Tor ist nicht im Bild, eine Person geht am Zaun entlang.",
    "Die Anlage ist nicht in Betrieb und es ist eine Person zu sehen.",
    "Das Tor ist nicht geschlossen und eine Person steht davor.",
    "Keine Fahrzeuge auf dem Parkplatz, und eine Person steht am Tor.",
  ]);
});

test("describesPerson: Weitere Formen für „niemand da“", () => {
  // Formen, die im Log noch nicht vorkamen, die ein Bildmodell aber schreiben kann.
  check(false, [
    "Es sind keine Menschen oder Fahrzeuge zu sehen.",
    "Auf dem Bild ist kein Mensch zu sehen.",
    "Ohne erkennbare Personen.",
    "Keine erkennbaren Personen oder Fahrzeuge.",
    "Es halten sich keine Personen auf dem Gelände auf.",
    "Personen halten sich nicht auf dem Gelände auf.",
    "Personen sind nicht im Bild.",
    "Personen nicht im Bild.",
    "Personen: nicht vorhanden.",
    "Personen oder Fahrzeuge: keine.",
    "Anzahl Personen: 0",
    "Personen im Bild: keine",
    "Sichtbare Personen: keine.",
    "Anzeichen von Personen: keine.",
    "Es ist keine einzige Person zu sehen.",
    "Nicht eine Person.",
    "Personen sind weder zu sehen noch zu hören.",
    "Personen sind nirgends zu sehen.",
    "Personen tauchen nicht auf.",
    "Personen erscheinen nicht im Bild.",
    "Personen lassen sich nicht erkennen.",
    "Personen kann man nicht erkennen.",
    "Personen sehe ich nicht.",
    "Personen oder Fahrzeuge konnten nicht festgestellt werden.",
    "Eine Person konnte nicht festgestellt werden.",
    "Eine Person wurde nicht gesichtet.",
    "Eine Person lässt sich nicht erkennen.",
    "Ein Mensch ist nirgends zu sehen.",
    "Von einer Person fehlt jede Spur.",
    "Von Personen ist nichts zu sehen.",
    "Personen sind im Bild keine.",
    "Mensch und Tier sind nicht zu sehen.",
    "Hinweise auf Personen gibt es nicht.",
    "Hinweise auf Personen fehlen.",
    "Anzeichen für Personen sind nicht vorhanden.",
    "Spuren von Personen sind nicht zu erkennen.",
    "Eine Person ist auf dem Bild nicht zu erkennen.",
    "Es ist unklar, ob eine Person im Bild ist.",
    "Ob Personen anwesend sind, ist nicht erkennbar.",
    "Falls Personen anwesend sind, sind sie nicht sichtbar.",
    "Statt Personen sind nur Schatten zu sehen.",
    "Anstelle von Personen sind nur Schatten zu sehen.",
    "Schatten, keine Personen.",
    "Eine Schaufensterpuppe, keine Person.",
    "Die Anlage wirkt verlassen, Personen sind nicht anwesend.",
    "Es befindet sich keine Person im Bild.",
    "Es wurden keine Personen erkannt.",
    "Weder Mensch noch Tier.",
    "Keine Menschen, keine Autos.",
    "Personen: keine sichtbar.",
    "Möglicherweise keine Personen.",
    "Personen sind möglicherweise nicht im Bild.",
    "Kein Hinweis auf Personen.",
    "Unbefugte Personen sind nicht zu sehen.",
    "Leerer Parkplatz ohne Menschen.",
    "Das Bild zeigt keinen Menschen.",
    "Nie sind Personen zu sehen.",
    "Personen waren nie zu sehen.",
    "Personen sind im Bild oder auf dem Gelände nicht zu sehen.",
  ]);
});

test("describesPerson: Weitere Formen mit einer Person im Bild", () => {
  // Auch hier darf ein „nicht“ oder „keine“ an anderer Stelle die Person nicht verdecken.
  check(true, [
    "Im Hintergrund ist ein Mann zu sehen.",
    "Am Tor steht eine Person.",
    "Hinter dem Zaun bewegt sich jemand.",
    "Auf dem Parkplatz sind mehrere Menschen zu sehen.",
    "Es ist eine Person zu sehen.",
    "Es sind zwei Personen im Bild.",
    "Zu sehen ist eine Person mit Kapuze.",
    "Eine Person mit Taschenlampe geht um das Gebäude.",
    "Eine vermummte Person hantiert an der Tür.",
    "Eine Person, die nicht zum Personal gehört, steht am Tresen.",
    "Eine Person steht am Tor, kein Fahrzeug.",
    "Kein Fahrzeug. Eine Person steht am Tor.",
    "Wenn auch undeutlich, ist eine Person am Zaun zu sehen.",
    "Auch wenn das Bild dunkel ist, ist eine Person am Zaun zu erkennen.",
    "Trotz Dunkelheit ist eine Person erkennbar.",
    "Eine Person ist schwach zu erkennen.",
    "Eine Person ist nur schemenhaft zu erkennen.",
    "Nur eine Person ist zu sehen.",
    "Lediglich eine Person am Steg.",
    "Nichts Auffälliges, nur ein Mann beim Angeln.",
    "Nichts Auffälliges: Zwei Personen gehen spazieren.",
    "Nichts Auffälliges, eine Person geht spazieren.",
    "Nichts Auffälliges, lediglich Personen im Restaurant.",
    "Unauffällig, Personen im Restaurant.",
    "Normale Szene mit Personen im Restaurant, keine Auffälligkeiten.",
    "Kein Alarm nötig, eine Person räumt Regale ein.",
    "Keine Gefahr, zwei Mitarbeiter arbeiten im Shop.",
    "Keine Gefahr, ein Mitarbeiter arbeitet im Shop.",
    "Kein Einbruch, sondern ein Mitarbeiter.",
    "Keine Auffälligkeiten, Mitarbeiter räumen auf.",
    "Keine Auffälligkeiten außer einer Person am Zaun.",
    "Keine Auffälligkeiten bis auf eine Person am Zaun.",
    "Keine Auffälligkeiten, abgesehen von einer Person am Zaun.",
    "Statt eines Fahrzeugs ist eine Person zu sehen.",
    "Personen sitzen im Restaurant und zeigen keine Auffälligkeiten.",
    "Personen sind zu sehen und nicht vermummt.",
    "Personen sind nicht eindeutig zu erkennen.",
    "Eine Person kann nicht identifiziert werden.",
    "Eine Person ist nicht vermummt.",
    "Die Personen stehen am Tor und bemerken die Kamera nicht.",
    "Eine Person geht am Zaun entlang und scheint das Gelände nicht zu betreten.",
    "Ein Mann steht am Zaun und blickt nicht in die Kamera.",
    "Drei Jugendliche sitzen am Steg.",
    "Ein Einbrecher hebelt die Tür auf.",
    "Eine Frau und ein Kind gehen über den Parkplatz.",
    "Mehrere Leute stehen vor dem Eingang.",
    "Eine Personengruppe steht am Ufer.",
    "Ein Handwerker arbeitet an der Tür.",
    "Ein Besucher steht vor der geschlossenen Tür.",
    "Personen sind im Restaurant und zeigen keine Auffälligkeiten.",
    "Eine Person ist am Zaun und betritt nicht das Gelände.",
    "Mehrere Personen sind im Parkplatzbereich aktiv und zeigen kein auffälliges Verhalten.",
    "Personen stehen am Zaun und betreten das Gelände nicht.",
    "Eine Person steht am Tor und ist nicht zu erkennen.",
  ]);
});

test("describesPerson: Bekannte Grenzen: Diese Sätze bleiben wie bisher unauffällig", () => {
  // Im Zweifel für die Verneinung: lieber eine Form nicht erkennen als aus „niemand da“ einen Alarm machen.
  check(false, [
    "Keine auffälligen Vorfälle, im Hintergrund ist eine Person zu sehen.",
    "Keine Fahrzeuge auf dem Parkplatz, am Steg steht eine Person.",
    "Das Gesicht ist nicht zu erkennen, die Person trägt eine Kapuze.",
    "Keine Auffälligkeiten an dem Tor, vor dem eine Person steht.",
    "eine person steht am zaun",
  ]);
});

test("describesPerson: Bekannte Grenzen: Abbildung, Vergleich und Person außerhalb zählen als Person", () => {
  // Dazu gibt es noch keine echten Sätze; sie stehen als Beobachtungspunkt in hub/IMPROVE.md.
  check(true, [
    "Ein Plakat zeigt eine Person auf Wasserski.",
    "Ein Schatten, der wie eine Person aussieht.",
    "Eine Person geht außerhalb des Geländes am Zaun vorbei.",
  ]);
});

test("describesPerson: Abwandlungen der echten Sätze ändern das Ergebnis nicht", () => {
  // Andere Wörter, andere Reihenfolge der Aufzählung: Es bleibt dabei, dass niemand da ist.
  const swaps: ReadonlyArray<readonly [RegExp, string]> = [
    [/\bPersonen\b/g, "Menschen"],
    [/\bPersonen\b/g, "Besucher"],
    [/\bMenschen\b/g, "Personen"],
    [/\b([Kk])eine Personen\b/g, "$1einerlei Personen"],
    [/\bkeine Personen\b/g, "keine erkennbaren Personen"],
    [/\bkeine Personen\b/g, "weder Personen"],
    [/\bPersonen, Fahrzeuge\b/g, "Fahrzeuge, Personen"],
    [/\bPersonen oder Fahrzeuge\b/g, "Fahrzeuge oder Personen"],
    [/\bPersonen, Fahrzeuge, Einbruchsspuren\b/g, "Fahrzeuge, Einbruchsspuren, Personen"],
    [/\bPersonen\b/g, "Personen oder Tiere"],
    [/\bzu sehen\b/g, "zu erkennen"],
    [/\bzu erkennen\b/g, "erkennbar"],
  ];
  let variants = 0;
  for (const was of REAL_NOBODY) {
    for (const [from, to] of swaps) {
      const variant = was.replace(from, to);
      if (variant === was) continue;
      variants++;
      check(false, [variant]);
    }
    check(false, [`Die Anlage ist geschlossen. ${was}`, `${was} Alles ruhig.`, `${was} ${REAL_NOBODY[0]}`]);
  }
  assert.ok(variants > 300, `nur ${variants} Abwandlungen`);
  // Ein verneinter Satz davor oder danach verdeckt die Person nicht.
  const starts: ReadonlyArray<readonly [RegExp, string]> = [
    [/^Eine Person\b/, "Ein Mann"],
    [/^Eine Person\b/, "Jemand"],
    [/^Eine Person\b/, "Eine unbekannte Person"],
    [/^Zwei Personen\b/, "Drei Jugendliche"],
    [/^Mehrere Personen\b/, "Einige Leute"],
  ];
  for (const was of REAL_PERSON) {
    for (const [from, to] of starts) check(true, [was.replace(from, to)]);
    check(true, [`${was} Es sind keine Fahrzeuge zu sehen.`, `Keine Fahrzeuge. ${was}`, `Keine auffälligen Vorfälle; ${was}`, `Keine auffälligen Vorfälle: ${was}`]);
    for (const nobody of REAL_NOBODY.slice(0, 8)) check(true, [`${nobody} ${was}`, `${was} ${nobody}`]);
  }
});
