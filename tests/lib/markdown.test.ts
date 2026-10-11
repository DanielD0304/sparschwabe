// Paket 08: Rechtstexte als Markdown – Renderer und die vier Dateien unter src/content/recht/.
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RechtstextInhalt, rechtstextLesen } from "@/lib/markdown";
import { RECHTSTEXTE } from "@/server/rechtstexte";

const html = (quelle: string, werte?: Record<string, string | number>) => renderToStaticMarkup(createElement(RechtstextInhalt, { bloecke: rechtstextLesen(quelle, werte).bloecke }));

describe("rechtstextLesen", () => {
  it("liest Titel und Stand aus der Kopfzeile", () => {
    const t = rechtstextLesen("---\ntitel: Impressum\nstand: 1. Januar 2027\n---\n\nText");
    expect(t).toMatchObject({ titel: "Impressum", stand: "1. Januar 2027", hatPlatzhalter: false });
  });

  it("erkennt Platzhalter und ersetzt Werte", () => {
    const t = rechtstextLesen("Frist {{LOESCHFRIST_TAGE}} Tage, [Platzhalter: Anschrift], {{UNBEKANNT}}", { LOESCHFRIST_TAGE: 90 });
    expect(t.hatPlatzhalter).toBe(true);
    expect(t.bloecke).toEqual([{ art: "absatz", zeilen: ["Frist 90 Tage, [Platzhalter: Anschrift], {{UNBEKANNT}}"] }]);
  });

  it("rendert Überschriften, Absätze, Umbrüche, Listen, Zitate und Hervorhebungen", () => {
    const h = html("## Kontakt\n\nZeile eins  \nZeile zwei\nweiter\n\n- **fett** und *kursiv*\n- [Datenschutz](/datenschutz)\n\n1. eins\n2. zwei\n\n> Hinweis\n\n---\n\n### Klein");
    expect(h).toBe(
      '<h2 class="mt-10 text-2xl font-bold first:mt-0">Kontakt</h2>' +
        '<p class="mt-3">Zeile eins<br/>Zeile zwei weiter</p>' +
        '<ul class="mt-3 space-y-1.5 pl-6 list-disc"><li><strong>fett</strong> und <em>kursiv</em></li><li><a href="/datenschutz" class="font-semibold text-primary hover:underline">Datenschutz</a></li></ul>' +
        '<ol class="mt-3 space-y-1.5 pl-6 list-decimal"><li>eins</li><li>zwei</li></ol>' +
        '<blockquote class="mt-4 rounded-feld border-l-4 border-primary/40 bg-sand/60 p-4">Hinweis</blockquote>' +
        '<hr class="my-8 border-line"/>' +
        '<h3 class="mt-6 text-lg font-bold">Klein</h3>',
    );
  });

  it("hebt Platzhalter hervor", () => {
    expect(html("Name: [Platzhalter: Firma]")).toContain('<mark class="rounded bg-warning-soft px-1 text-ink">[Platzhalter: Firma]</mark>');
  });

  it("gibt eingefügtes HTML und gefährliche Links nur als Text aus", () => {
    const h = html('<script>alert(1)</script> [klick](javascript:alert(1)) <img src=x onerror="x">');
    expect(h).not.toContain("<script");
    expect(h).not.toContain("<img");
    expect(h).not.toContain("javascript:");
    expect(h).toContain("&lt;script&gt;");
  });

  it("öffnet externe Links in neuem Tab", () => {
    expect(html("[Seite](https://example.org)")).toContain('target="_blank" rel="noopener noreferrer"');
  });
});

describe("Rechtstexte unter src/content/recht", () => {
  it.each(RECHTSTEXTE)("%s.md hat Titel und Gliederung", (name) => {
    const t = rechtstextLesen(readFileSync(path.join(process.cwd(), "src", "content", "recht", `${name}.md`), "utf8"));
    expect(t.titel).not.toBe("");
    expect(t.bloecke.filter((b) => b.art === "ueberschrift").length).toBeGreaterThanOrEqual(3);
  });
});
