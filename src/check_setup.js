import fs from "node:fs";
import { execFileSync } from "node:child_process";

const checks = [
  ["Node.js", () => process.versions.node],
  ["FFmpeg", () => execFileSync("ffmpeg", ["-version"], { encoding: "utf8" }).split("\n")[0]],
  ["FFprobe", () => execFileSync("ffprobe", ["-version"], { encoding: "utf8" }).split("\n")[0]],
  [".env", () => fs.existsSync(".env") ? "found" : "missing (copy .env.example to .env)"],
  ["topics.json", () => fs.existsSync("data/topics.json") ? "found" : "missing"]
];

let failed = false;
for (const [name, run] of checks) {
  try {
    console.log(`[OK] ${name}: ${run()}`);
  } catch (error) {
    failed = true;
    console.log(`[MISSING] ${name}: ${error.message.split("\n")[0]}`);
  }
}
if (failed) process.exitCode = 1;
