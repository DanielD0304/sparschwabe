// next/font wird nur vom Next-Compiler umgesetzt. In Tests, die das Root-Layout rendern, reicht ein Ersatz mit Klassennamen.
export default function localFont(optionen: { variable?: string }) {
  return { className: "schrift-test", variable: `schrift-test${optionen.variable ?? ""}`, style: { fontFamily: "sans-serif" } };
}
