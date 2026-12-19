import { spawnSync } from "node:child_process";
import fs from "node:fs";
import dotenv from "dotenv";

dotenv.config();

function requireCommand(name) {
  const r = spawnSync(name, ["-version"], { encoding: "utf8", windowsHide: true });
  if (r.error || r.status !== 0) {
    throw new Error(name + " is not installed or not on PATH. Install FFmpeg and reopen the terminal.");
  }
}
function run(label, args) {
  console.log("\n" + "=".repeat(64));
  console.log(" " + label);
  console.log("=".repeat(64));
  const r = spawnSync(process.execPath, args, { stdio: "inherit", windowsHide: true });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(label + " failed (exit code " + r.status + ").");
}

console.log("\nTH–ZH–MY Cartoon Language Video Maker");
console.log("One run creates ONE episode video only; run again for the next episode.");
console.log("Default TTS is Edge TTS (no TTS API key).");

if (!fs.existsSync(".env")) {
  fs.copyFileSync(".env.example", ".env");
  console.error("\nCreated .env. Add your Gemini API key to GEMINI_API_KEY, save, then run npm run start again.");
  process.exit(1);
}
if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.includes("put_your_")) {
  console.error("\nGEMINI_API_KEY is missing. Open .env and add your Google AI Studio API key.");
  process.exit(1);
}
requireCommand("ffmpeg");
requireCommand("ffprobe");

fs.mkdirSync("output", { recursive: true });
run("STEP 1/3 — Select or generate ONE episode dialogue", ["src/generate_script.js"]);
run("STEP 2/3 — Generate Thai and Chinese voices for ONE episode", ["src/generate_audio.js"]);
run("STEP 3/3 — Render ONE 1080×1920 bilingual video", ["src/render_video.js"]);
console.log("\nONE EPISODE DONE. Check output/videos, then run START.bat again for the next episode.");
