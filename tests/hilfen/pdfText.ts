// Text aus einem mit pdf-lib erzeugten PDF lesen (für Tests): Inhaltsströme entpacken, Textoperatoren <hex> Tj dekodieren.
// Standardschriften schreiben im Zeichensatz WinAnsi – bis auf wenige Sonderzeichen wie Latin-1.
import { inflateSync } from "node:zlib";

const WIN_ANSI: Record<number, string> = { 0x80: "€", 0x84: "„", 0x93: "“", 0x94: "”", 0x96: "–", 0x97: "—" };

export function pdfText(pdf: Uint8Array): string {
  const roh = Buffer.from(pdf);
  const zeilen: string[] = [];
  let pos = 0;
  for (;;) {
    const start = roh.indexOf("stream\n", pos);
    if (start < 0) break;
    const ende = roh.indexOf("\nendstream", start);
    let inhalt = roh.subarray(start + 7, ende);
    try {
      inhalt = inflateSync(inhalt);
    } catch {
      // nicht komprimiert
    }
    for (const m of inhalt.toString("latin1").matchAll(/<([0-9A-Fa-f]*)> Tj/g)) {
      zeilen.push([...Buffer.from(m[1], "hex")].map((b) => WIN_ANSI[b] ?? String.fromCharCode(b)).join(""));
    }
    pos = ende + 10;
  }
  return zeilen.join("\n");
}
