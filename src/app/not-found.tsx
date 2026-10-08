import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/misc";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="inhalt" className="flex-1">
        <Container className="py-20 text-center">
          <p className="font-display text-7xl font-extrabold text-primary">404</p>
          <h1 className="mt-3 text-3xl font-bold">Diese Seite gibt es nicht</h1>
          <p className="mt-2 text-ink-muted">Vielleicht ein Tippfehler im Link?</p>
          <Button asChild className="mt-6"><Link href="/">Zur Startseite</Link></Button>
        </Container>
      </main>
      <SiteFooter />
    </>
  );
}
