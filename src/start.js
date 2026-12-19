import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config();

function run(label, command, args) {
  console.log("\n" + "=".repeat(64));
  console.log(" " + label);
  console.log("=".repeat(64));
  const result = spawnSync(command, args, { stdio: "inherit", shell: process.platform === "win32" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${label} failed (exit code ${result.status}).`);
}

console.log("\nTH–ZH–MY Cartoon Language Video Maker");
console.log("One command runs script generation, voice generation and video rendering.");
console.log("First run only: add GEMINI_API_KEY to .env. Default voice provider is free Edge TTS.");

if (!fs.existsSync(".env")) {
  if (fs.existsSync(".env.example")) fs.copyFileSync(".env.example", ".env");
  console.error("\nCreated .env from .env.example. Open .env, add your Gemini API key, then run npm run start again.");
  process.exit(1);
}

if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.includes("put_your_")) {
  console.error("\nGEMINI_API_KEY is not configured. Open .env and paste your Google AI Studio API key.");
  process.exit(1);
}

fs.mkdirSync("output", { recursive: true });
run("STEP 1/3 — Generate dialogue scripts", process.execPath, ["src/generate_script.js"]);
run("STEP 2/3 — Generate voice audio", process.execPath, ["src/generate_audio.js"]);
run("STEP 3/3 — Render vertical videos", process.execPath, ["src/render_video.js"]);

console.log("\nALL DONE. Check output/videos for finished 1080x1920 MP4 files.");
