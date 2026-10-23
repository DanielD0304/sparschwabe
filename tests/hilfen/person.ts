// Jede Bestellung gehört zu einer Person: legt eine Person der Aktion an (gleicher Name → derselbe Eintrag).
import { teilnehmerEintragen } from "@/server/repo";

export const person = (code: string, name = "Tim T.") => teilnehmerEintragen(code, name);
