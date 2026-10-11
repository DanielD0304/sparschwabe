import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/lib/brand";

const RECHTLICHES = [
  ["/impressum", "Impressum"],
  ["/datenschutz", "Datenschutz"],
  ["/hinweise-bestellende", "Hinweise für Bestellende"],
] as const;

// Schlanker Rahmen für Seiten, die fast nur am Handy geöffnet werden (Sammel-Link, Mitmachen).
// Links ohne Vorabladen: Wer hier bestellt, geht selten weiter – das spart Daten und Rechenzeit beim Laden.
export function SchlankerRahmen({ hinweis, children }: { hinweis: string; children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-line bg-background print:hidden">
        <div className="mx-auto flex h-12 max-w-2xl items-center justify-between px-4">
          <Link href="/" prefetch={false} className="flex items-center gap-2 font-display text-base font-extrabold">
            <Image src="/marke/sparschwabe-schwein.png" alt="" width={32} height={32} priority className="size-8" />
            {BRAND}
          </Link>
          <span className="text-xs text-ink-muted">{hinweis}</span>
        </div>
      </header>
      <main id="inhalt" className="flex-1">{children}</main>
      <footer className="border-t border-line print:hidden">
        <nav aria-label="Rechtliches" className="mx-auto flex max-w-2xl flex-wrap gap-x-4 gap-y-1 px-4 py-4 text-sm text-ink-muted">
          {RECHTLICHES.map(([href, label]) => (
            <Link key={href} href={href} prefetch={false} className="hover:text-primary hover:underline">{label}</Link>
          ))}
        </nav>
      </footer>
    </>
  );
}
