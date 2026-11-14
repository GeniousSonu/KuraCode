import { spawnSync } from "node:child_process";
import process from "node:process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isWin = process.platform === "win32";
const args = process.argv.slice(2);
const commitMsg = args[0] || "chore: automated pipeline verification and state sync";

let cmd, cmdArgs;
if (isWin) {
  cmd = "powershell.exe";
  cmdArgs = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, "ship.ps1"), commitMsg];
} else {
  cmd = "bash";
  cmdArgs = [path.join(__dirname, "ship.sh"), commitMsg];
}

const result = spawnSync(cmd, cmdArgs, { stdio: "inherit", shell: isWin });
process.exit(result.status ?? 0);
