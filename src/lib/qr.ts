// QR-Code für Druckmaterial (Paket 14). Erzeugt im Browser bzw. auf dem Server, ohne externe Dienste.
import qrcode from "qrcode-generator";

// Matrix der Module (true = dunkel), ohne Ruhezone. Fehlerkorrektur M: hält auch etwas Knick oder Kaffeefleck aus.
export function qrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, "M");
  qr.addData(text, "Byte");
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

// SVG-Pfad aller dunklen Module (je Zeile zusammengefasste Strecken), verschoben um die Ruhezone „rand“.
export function qrPfad(matrix: boolean[][], rand = 4): string {
  const teile: string[] = [];
  matrix.forEach((zeile, r) => {
    let c = 0;
    while (c < zeile.length) {
      if (!zeile[c]) { c++; continue; }
      const start = c;
      while (c < zeile.length && zeile[c]) c++;
      teile.push(`M${start + rand} ${r + rand}h${c - start}v1h${start - c}z`);
    }
  });
  return teile.join("");
}
