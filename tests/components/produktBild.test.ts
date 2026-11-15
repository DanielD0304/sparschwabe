// Paket 17: Produktfotos mit Galerie, Fallback auf das Symbolbild.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProduktBild } from "@/components/ProduktBild";
import { ProduktGalerie } from "@/components/ProduktGalerie";
import { produktFehler } from "@/data/produktPruefung";
import { getProdukt } from "@/data/produkte";
import type { Produkt } from "@/data/types";

const ohneFotos = (): Produkt => ({ ...structuredClone(getProdukt("honig-200-wildbluete")!), bilder: undefined });
const mitFotos = (n: number): Produkt => ({ ...ohneFotos(), bilder: Array.from({ length: n }, (_, i) => `/produkte/honig-${i + 1}.jpg`) });

describe("ProduktBild", () => {
  it("zeigt ohne Fotos das Symbolbild mit Textalternative", () => {
    const html = renderToStaticMarkup(createElement(ProduktBild, { produkt: ohneFotos() }));
    expect(html).toContain("<svg");
    expect(html).toContain('role="img"');
    expect(html).toContain(`aria-label="Symbolbild: ${ohneFotos().name}"`);
    expect(html).not.toContain("<img");
  });

  it("zeigt das gewählte Foto über next/image mit srcset und Alternativtext", () => {
    const html = renderToStaticMarkup(createElement(ProduktBild, { produkt: mitFotos(3), nr: 1, sizes: "200px" }));
    expect(html).toContain("<img");
    expect(html).toContain("honig-2.jpg");
    expect(html).toContain("srcSet=");
    expect(html).toContain('sizes="200px"');
    expect(html).toMatch(/alt="[^"]*Foto 2 von 3"/);
  });

  it("ein einzelnes Foto heißt einfach wie das Produkt", () => {
    const html = renderToStaticMarkup(createElement(ProduktBild, { produkt: mitFotos(1) }));
    expect(html).toContain(`alt="${ohneFotos().name}"`);
  });
});

describe("ProduktGalerie", () => {
  it("ohne Fotos: nur das Symbolbild, keine Vorschau-Knöpfe", () => {
    const html = renderToStaticMarkup(createElement(ProduktGalerie, { produkt: ohneFotos() }));
    expect(html).toContain("Symbolbild");
    expect(html).not.toContain("<button");
  });

  it("mit einem Foto: keine Vorschau-Knöpfe", () => {
    const html = renderToStaticMarkup(createElement(ProduktGalerie, { produkt: mitFotos(1) }));
    expect(html).not.toContain("<button");
  });

  it("mit mehreren Fotos: je Foto ein beschrifteter Knopf, das erste ist gewählt", () => {
    const html = renderToStaticMarkup(createElement(ProduktGalerie, { produkt: mitFotos(3) }));
    expect(html.match(/<button/g)).toHaveLength(3);
    expect(html).toContain('aria-label="Foto 1 von 3 zeigen" aria-pressed="true"');
    expect(html).toContain('aria-label="Foto 3 von 3 zeigen" aria-pressed="false"');
  });
});

describe("Bildformate in der Sortimentsprüfung", () => {
  it("lehnt andere Formate als JPG, WebP, AVIF und PNG ab", () => {
    expect(produktFehler({ ...ohneFotos(), bilder: ["/produkte/honig.jpg", "/produkte/honig-2.webp"] })).toEqual([]);
    expect(produktFehler({ ...ohneFotos(), bilder: ["/produkte/honig.gif"] })).toEqual([expect.stringContaining("JPG, WebP")]);
  });
});
