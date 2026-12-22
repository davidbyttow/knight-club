// Resume the private development cluster on this Mac after a reboot.
// Skip this step on a checkout using a remote database.
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { execFileSync, spawnSync } from "node:child_process";
import { resolve } from "node:path";
const dir = resolve(".private");
if (existsSync(".env.local") && existsSync(dir + "/pg/PG_VERSION")) {
  const { DATABASE_URL } = parseEnv(readFileSync(".env.local", "utf8"));
  if (DATABASE_URL && new URL(DATABASE_URL).searchParams.get("host") === dir) {
    const options = ["-D", dir + "/pg"];
    if (spawnSync("pg_ctl", [...options, "status"]).status === 3) {
      execFileSync(
        "pg_ctl",
        [...options, "-l", dir + "/log", "-o", "-k '" + dir + "' -h '' -p 55473", "start"],
        { stdio: "inherit" },
      );
    }
  }
}
