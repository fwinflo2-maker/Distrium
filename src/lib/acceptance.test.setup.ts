// Prépare la base de test : applique les migrations (et vérifie ainsi qu'elles passent sur une base vide).
import { execSync } from "node:child_process";

export default function setup() {
  const url = process.env.ACCEPTANCE_DB ?? "mysql://root@localhost:3306/distrium_test";
  if (!/_test(\?|$)/.test(url)) throw new Error("ACCEPTANCE_DB doit désigner une base dont le nom finit par « _test ».");
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}
