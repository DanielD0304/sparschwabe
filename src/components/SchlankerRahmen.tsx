import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/lib/brand";

// Schlanker Rahmen für Seiten, die fast nur am Handy geöffnet werden (Sammel-Link, Mitmachen).
export function SchlankerRahmen({ hinweis, children }: { hinweis: string; children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-line bg-background">
        <div className="mx-auto flex h-12 max-w-2xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-display text-base font-extrabold">
            <Image src="/marke/sparschwabe-schwein.png" alt="" width={32} height={32} priority className="size-8" />
            {BRAND}
          </Link>
          <span className="text-xs text-ink-muted">{hinweis}</span>
        </div>
      </header>
      <main id="inhalt" className="flex-1">{children}</main>
    </>
  );
}
