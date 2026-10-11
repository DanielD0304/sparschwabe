// Paket 17: cn() kennt die eigenen Tokens – sonst würden Schriftgrößen wie „text-fliess“ als Farbe gelten und
// beim Zusammenführen mit einer Textfarbe verschwinden.
import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("cn mit Design-Tokens", () => {
  it("behält eigene Schriftgrößen neben Textfarben", () => {
    expect(cn("text-fliess", "text-ink-muted")).toBe("text-fliess text-ink-muted");
    expect(cn("text-lesen text-primary-auf-dunkel")).toBe("text-lesen text-primary-auf-dunkel");
  });
  it("ersetzt Schriftgrößen und Radien untereinander", () => {
    expect(cn("text-fliess", "text-sm")).toBe("text-sm");
    expect(cn("text-sm", "text-mini")).toBe("text-mini");
    expect(cn("rounded-feld", "rounded-none")).toBe("rounded-none");
    expect(cn("rounded-card", "rounded-feld")).toBe("rounded-feld");
  });
});
