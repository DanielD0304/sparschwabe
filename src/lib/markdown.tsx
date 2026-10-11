// Kleiner Markdown-Renderer für die Rechtstexte (src/content/recht/). Bewusst ohne Abhängigkeit und ohne HTML-Durchreichung:
// Es entstehen nur React-Elemente, eingefügter HTML-Code erscheint als Text.
// Unterstützt: Kopfzeile (--- titel/stand ---), Überschriften (#, ##, ###), Absätze, Zeilenumbruch (zwei Leerzeichen oder \ am
// Zeilenende), Listen (-, *, 1.), Zitate (>), Trennlinie (---), **fett**, *kursiv*, [Link](url), [Platzhalter: …] (hervorgehoben).
import { Fragment, type ReactNode } from "react";

export type Rechtstext = { titel: string; stand: string | null; bloecke: Block[]; hatPlatzhalter: boolean };

type Block =
  | { art: "ueberschrift"; ebene: 2 | 3; text: string }
  | { art: "absatz"; zeilen: string[] }
  | { art: "liste"; geordnet: boolean; punkte: string[] }
  | { art: "zitat"; zeilen: string[] }
  | { art: "linie" };

export const PLATZHALTER_MUSTER = /\[Platzhalter[^\]]*\]/;

export function rechtstextLesen(quelle: string, werte: Record<string, string | number> = {}): Rechtstext {
  let text = quelle.replace(/\r\n?/g, "\n").replace(/\{\{(\w+)\}\}/g, (ganz, name: string) => (name in werte ? String(werte[name]) : ganz));
  const kopf: Record<string, string> = {};
  const kopfTreffer = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (kopfTreffer) {
    for (const zeile of kopfTreffer[1].split("\n")) {
      const m = /^(\w+):\s*(.*)$/.exec(zeile.trim());
      if (m) kopf[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
    text = text.slice(kopfTreffer[0].length);
  }

  const bloecke: Block[] = [];
  let absatz: string[] = [];
  const absatzAbschliessen = () => {
    if (absatz.length) bloecke.push({ art: "absatz", zeilen: absatz });
    absatz = [];
  };
  for (const roh of text.split("\n")) {
    const zeile = roh.trimEnd();
    const umbruch = / {2,}$/.test(roh) || zeile.endsWith("\\");
    const inhalt = zeile.replace(/\\$/, "").trim();
    const letzter = bloecke[bloecke.length - 1];
    let m: RegExpExecArray | null;
    if (inhalt === "") {
      absatzAbschliessen();
    } else if (/^(-{3,}|\*{3,})$/.test(inhalt)) {
      absatzAbschliessen();
      bloecke.push({ art: "linie" });
    } else if ((m = /^(#{1,3})\s+(.*)$/.exec(inhalt))) {
      absatzAbschliessen();
      bloecke.push({ art: "ueberschrift", ebene: m[1].length === 3 ? 3 : 2, text: m[2] });
    } else if ((m = /^([-*]|\d+\.)\s+(.*)$/.exec(inhalt))) {
      absatzAbschliessen();
      const geordnet = /\d/.test(m[1]);
      if (letzter?.art === "liste" && letzter.geordnet === geordnet && absatz.length === 0) letzter.punkte.push(m[2]);
      else bloecke.push({ art: "liste", geordnet, punkte: [m[2]] });
    } else if ((m = /^>\s?(.*)$/.exec(inhalt))) {
      absatzAbschliessen();
      if (letzter?.art === "zitat") letzter.zeilen.push(m[1]);
      else bloecke.push({ art: "zitat", zeilen: [m[1]] });
    } else if (letzter?.art === "liste" && absatz.length === 0 && /^\s/.test(roh)) {
      // eingerückte Folgezeile eines Listenpunkts
      letzter.punkte[letzter.punkte.length - 1] += ` ${inhalt}`;
    } else {
      absatz.push(umbruch ? `${inhalt}\n` : inhalt);
    }
  }
  absatzAbschliessen();

  return {
    titel: kopf.titel ?? "",
    stand: kopf.stand || null,
    bloecke,
    hatPlatzhalter: PLATZHALTER_MUSTER.test(text),
  };
}

// Inline: **fett**, *kursiv*, [Text](url), [Platzhalter: …]. Nur http(s), mailto, tel und interne Pfade werden zu Links.
const INLINE = /(\*\*([^*]+)\*\*|\*([^*]+)\*|\[(Platzhalter[^\]]*)\]|\[([^\]]+)\]\(([^)\s]+)\))/g;

function inline(text: string, schluessel: string): ReactNode[] {
  const teile: ReactNode[] = [];
  let pos = 0;
  let nr = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > pos) teile.push(text.slice(pos, m.index));
    const k = `${schluessel}-${nr++}`;
    if (m[2] !== undefined) teile.push(<strong key={k}>{inline(m[2], k)}</strong>);
    else if (m[3] !== undefined) teile.push(<em key={k}>{inline(m[3], k)}</em>);
    else if (m[4] !== undefined) teile.push(<mark key={k} className="rounded bg-warning-soft px-1 text-ink">[{m[4]}]</mark>);
    else {
      const ziel = m[6];
      const erlaubt = /^(https?:|mailto:|tel:|\/)/.test(ziel);
      const extern = /^https?:/.test(ziel);
      teile.push(erlaubt ? (
        <a key={k} href={ziel} className="font-semibold text-primary hover:underline" {...(extern ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
          {inline(m[5], k)}
        </a>
      ) : (
        <Fragment key={k}>{m[5]}</Fragment>
      ));
    }
    pos = m.index + m[0].length;
  }
  if (pos < text.length) teile.push(text.slice(pos));
  return teile;
}

function zeilenMitUmbruch(zeilen: string[], schluessel: string): ReactNode[] {
  return zeilen.flatMap((z, i) => {
    const umbruch = z.endsWith("\n");
    const teil = inline(z.replace(/\n$/, ""), `${schluessel}-${i}`);
    const trenner = i === zeilen.length - 1 ? [] : umbruch ? [<br key={`${schluessel}-br-${i}`} />] : [" "];
    return [...teil, ...trenner];
  });
}

export function RechtstextInhalt({ bloecke }: { bloecke: Block[] }) {
  return (
    <>
      {bloecke.map((b, i) => {
        const k = `b${i}`;
        switch (b.art) {
          case "ueberschrift":
            return b.ebene === 2 ? (
              <h2 key={k} className="mt-10 text-2xl font-bold first:mt-0">{inline(b.text, k)}</h2>
            ) : (
              <h3 key={k} className="mt-6 text-lg font-bold">{inline(b.text, k)}</h3>
            );
          case "absatz":
            return <p key={k} className="mt-3">{zeilenMitUmbruch(b.zeilen, k)}</p>;
          case "liste": {
            const Tag = b.geordnet ? "ol" : "ul";
            return (
              <Tag key={k} className={`mt-3 space-y-1.5 pl-6 ${b.geordnet ? "list-decimal" : "list-disc"}`}>
                {b.punkte.map((p, j) => <li key={j}>{inline(p, `${k}-${j}`)}</li>)}
              </Tag>
            );
          }
          case "zitat":
            return <blockquote key={k} className="mt-4 rounded-feld border-l-4 border-primary/40 bg-sand/60 p-4">{zeilenMitUmbruch(b.zeilen, k)}</blockquote>;
          case "linie":
            return <hr key={k} className="my-8 border-line" />;
        }
      })}
    </>
  );
}
