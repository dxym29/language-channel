import fs from "node:fs";
import { spawnSync } from "node:child_process";

if (!fs.existsSync("node_modules/dotenv") || !fs.existsSync("node_modules/node-edge-tts")) {
  console.log("[SETUP] Installing project dependencies automatically...");
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const r = spawnSync(npm, ["install"], { stdio: "inherit", windowsHide: true });
  if (r.error) throw r.error;
  if (r.status !== 0) process.exit(r.status || 1);
}
