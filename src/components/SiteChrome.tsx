"use client";

import { LogIn, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BRAND, EMPFEHLUNG_PRAEMIE, PROTOTYP_HINWEIS } from "@/lib/brand";
import { cn, euroGanz } from "@/lib/utils";
import { Button } from "./ui/button";
import { Container } from "./ui/misc";

const NAV = [
  { href: "/so-funktioniert-es", label: "So funktioniert’s" },
  { href: "/produkte", label: "Produkte" },
  { href: "/rechner", label: "Rechner" },
  { href: "/fuer-vereine", label: "Für Vereine" },
  { href: "/fuer-schulklassen", label: "Für Schulklassen" },
  { href: "/empfehlen", label: `Empfehlen: ${euroGanz(EMPFEHLUNG_PRAEMIE)}`, hervor: true },
];

export const LOGO_SCHWEIN = "/marke/sparschwabe-schwein.png";
export const LOGO_VOLL = "/marke/sparschwabe-logo.png";

// Sparschwein-Icon + Schriftzug. "hell" für dunkle Hintergründe (Linien werden weiß).
export function Logo({ className, hell = false }: { className?: string; hell?: boolean }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2 font-display text-xl font-extrabold tracking-tight", className)}>
      <Image src={LOGO_SCHWEIN} alt="" width={40} height={40} priority className={cn("size-10 shrink-0", hell && "invert")} />
      {BRAND}
    </Link>
  );
}

export function SiteHeader() {
  const [offen, setOffen] = useState(false);
  const pfad = usePathname();
  useEffect(() => setOffen(false), [pfad]);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-background/90 backdrop-blur">
      <Container className="flex h-16 items-center justify-between gap-4">
        <Logo />
        <nav aria-label="Hauptnavigation" className="hidden xl:block">
          <ul className="flex items-center gap-1">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={pfad === n.href ? "page" : undefined}
                  className={cn(
                    "whitespace-nowrap rounded-full px-3 py-2 text-fliess font-medium text-ink-muted hover:bg-sand hover:text-ink aria-[current=page]:text-ink aria-[current=page]:bg-sand",
                    n.hervor && "bg-money-soft font-semibold text-money hover:bg-money-soft hover:text-money-hover",
                  )}
                >
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          {/* Neben der vollen Navigation (xl) nur das Symbol, sonst wird die Kopfzeile zu eng */}
          <Button asChild size="sm" variant="ghost" className="hidden whitespace-nowrap sm:inline-flex">
            <Link href="/aktion/anmelden" aria-label="Mein Dashboard" title="Mein Dashboard"><LogIn /><span className="xl:hidden 2xl:inline">Mein Dashboard</span></Link>
          </Button>
          <Button asChild size="sm" className="hidden whitespace-nowrap sm:inline-flex">
            <Link href="/aktion-starten">Aktion starten</Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="xl:hidden"
            aria-expanded={offen}
            aria-controls="mobil-nav"
            aria-label={offen ? "Menü schließen" : "Menü öffnen"}
            onClick={() => setOffen((o) => !o)}
          >
            {offen ? <X /> : <Menu />}
          </Button>
        </div>
      </Container>
      {offen && (
        <nav id="mobil-nav" aria-label="Mobile Navigation" className="border-t border-line bg-background xl:hidden">
          <Container className="py-3">
            <ul className="flex flex-col">
              {NAV.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} className={cn("block rounded-lg px-2 py-3 text-lg font-medium hover:bg-sand", n.hervor && "font-semibold text-money")}>
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
            <Button asChild className="mt-3 w-full">
              <Link href="/aktion-starten">Aktion starten</Link>
            </Button>
            <Button asChild variant="secondary" className="mt-2 w-full">
              <Link href="/aktion/anmelden"><LogIn /> Mein Dashboard</Link>
            </Button>
          </Container>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-sand/60">
      <Container className="grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Link href="/" className="inline-block">
            <Image src={LOGO_VOLL} alt={`${BRAND} – Gemeinsam mehr erreichen`} width={1200} height={697} className="h-auto w-44" />
          </Link>
          <p className="mt-3 text-sm text-ink-muted">
            Produkte verkaufen statt Kuchen backen. Für Vereine, Schulklassen und Abschlussjahrgänge.
          </p>
        </div>
        <FooterSpalte titel="Mitmachen" links={[
          ["/aktion-starten", "Aktion starten"],
          ["/rechner", "Gewinnrechner"],
          ["/so-funktioniert-es", "So funktioniert’s"],
          ["/produkte", "Produkte"],
          ["/empfehlen", "Empfehlen & Prämie bekommen"],
          ["/aktion/anmelden", "Mein Dashboard"],
          ["/aktion/link-anfordern", "Dashboard-Link verloren?"],
        ]} />
        <FooterSpalte titel="Für wen" links={[
          ["/fuer-vereine", "Für Vereine"],
          ["/fuer-schulklassen", "Für Schulklassen & Abi"],
          ["/faq", "Häufige Fragen"],
          ["/ueber-uns", "Über uns"],
          ["/partner", "Für Hersteller & Partner"],
        ]} />
        <FooterSpalte titel="Rechtliches" links={[
          ["/kontakt", "Kontakt"],
          ["/impressum", "Impressum"],
          ["/datenschutz", "Datenschutz"],
          ["/nutzungsbedingungen", "Nutzungsbedingungen für Gruppen"],
          ["/hinweise-bestellende", "Hinweise für Bestellende"],
        ]} />
      </Container>
    </footer>
  );
}

function FooterSpalte({ titel, links }: { titel: string; links: [string, string][] }) {
  return (
    <div>
      <h2 className="font-sans text-sm font-bold uppercase tracking-wider text-ink-muted">{titel}</h2>
      <ul className="mt-3 space-y-2">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="text-fliess hover:text-primary hover:underline">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Testumgebung (UMGEBUNG=staging, Paket 16): steht auf jeder Seite ganz oben, auch im Druck.
export function StagingBand() {
  return (
    <div role="status" className="border-b-4 border-ink bg-staging px-4 py-2 text-center text-sm font-bold text-ink">
      TESTUMGEBUNG (Staging) – keine echten Aktionen. Mails gehen nur an die Testadresse.
    </div>
  );
}

// Steht auf jeder Seite ganz unten (Root-Layout).
export function PrototypHinweis() {
  return (
    <div role="note" className="bg-ink px-4 py-3 text-center text-sm font-semibold text-white print:hidden">
      ⚠ {PROTOTYP_HINWEIS}
    </div>
  );
}
