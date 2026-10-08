// Strukturierte Daten (schema.org) für Google-Rich-Results.
export function JsonLd({ daten }: { daten: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      // JSON.stringify + "<" escapen verhindert, dass Inhalte das Script-Tag schließen.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(daten).replace(/</g, "\\u003c") }}
    />
  );
}
