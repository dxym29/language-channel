import fs from "node:fs";
import { spawnSync } from "node:child_process";

if (!fs.existsSync("node_modules/dotenv") || !fs.existsSync("node_modules/node-edge-tts")) {
  console.log("[SETUP] Installing project dependencies automatically...");

  // Windows npm is a .cmd shim and must be launched through cmd.exe.
  const isWindows = process.platform === "win32";
  const command = isWindows ? (process.env.ComSpec || "cmd.exe") : "npm";
  const args = isWindows ? ["/d", "/s", "/c", "npm install"] : ["install"];

  const r = spawnSync(command, args, { stdio: "inherit", windowsHide: true });
  if (r.error) throw r.error;
  if (r.status !== 0) process.exit(r.status ?? 1);
}
