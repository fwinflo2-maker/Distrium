// MySQL sous Windows ignore la casse des noms de tables, le serveur Linux non : on la vérifie ici.
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../../prisma");
const models = [...readFileSync(path.join(root, "schema.prisma"), "utf8").matchAll(/^model (\w+) \{/gm)].map((m) => m[1]);

describe("migrations", () => {
  it("écrivent les noms de tables avec la casse du schéma", () => {
    const wrong: string[] = [];
    for (const dir of readdirSync(path.join(root, "migrations"))) {
      const folder = path.join(root, "migrations", dir);
      if (!statSync(folder).isDirectory()) continue;
      const sql = readFileSync(path.join(folder, "migration.sql"), "utf8");
      for (const m of sql.matchAll(/(?:TABLE|REFERENCES|INTO|UPDATE|FROM|\bON) `(\w+)`/g))
        if (!models.includes(m[1]) && models.some((x) => x.toLowerCase() === m[1].toLowerCase())) wrong.push(`${dir} : ${m[1]}`);
    }
    expect(wrong).toEqual([]);
  });
});
