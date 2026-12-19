import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { EdgeTTS } from "node-edge-tts";

dotenv.config();

const PROVIDER = (process.env.TTS_PROVIDER || "edge").toLowerCase();
const SCRIPT_DIR = "output/scripts";
const AUDIO_DIR = "output/audio";
const ELEVEN_MODEL = process.env.ELEVENLABS_MODEL || "eleven_turbo_v2_5";
const LANGUAGES = ["th", "zh"];

const EDGE_VOICES = {
  my: { A: process.env.EDGE_MY_A || "my-MM-ThihaNeural", B: process.env.EDGE_MY_B || "my-MM-NilarNeural" },
  th: { A: process.env.EDGE_TH_A || "th-TH-NiwatNeural", B: process.env.EDGE_TH_B || "th-TH-PremwadeeNeural" },
  zh: { A: process.env.EDGE_ZH_A || "zh-CN-YunxiNeural", B: process.env.EDGE_ZH_B || "zh-CN-XiaoxiaoNeural" }
};
const ELEVEN_VOICES = {
  my: { A: process.env.ELEVEN_MY_A || "", B: process.env.ELEVEN_MY_B || "" },
  th: { A: process.env.ELEVEN_TH_A || "", B: process.env.ELEVEN_TH_B || "" },
  zh: { A: process.env.ELEVEN_ZH_A || "", B: process.env.ELEVEN_ZH_B || "" }
};
const LOCALES = { my: "my-MM", th: "th-TH", zh: "zh-CN" };

async function synthesizeLine(text, lang, speaker, outputPath) {
  if (PROVIDER === "edge") {
    const tts = new EdgeTTS({
      voice: EDGE_VOICES[lang][speaker],
      lang: LOCALES[lang],
      outputFormat: "audio-24khz-48kbitrate-mono-mp3",
      timeout: 30000
    });
    await tts.ttsPromise(text, outputPath);
    return;
  }

  if (PROVIDER === "elevenlabs") {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    const voice = ELEVEN_VOICES[lang][speaker];
    if (!apiKey) throw new Error("ELEVENLABS_API_KEY is missing from .env.");
    if (!voice) throw new Error("Missing ElevenLabs voice ID for " + lang + " speaker " + speaker + ".");
    const response = await fetch(
      "https://api.elevenlabs.io/v1/text-to-speech/" + encodeURIComponent(voice) + "?output_format=mp3_44100_128",
      {
        method: "POST",
        headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify({
          text,
          model_id: ELEVEN_MODEL,
          voice_settings: { stability: 0.5, similarity_boost: 0.75 }
        })
      }
    );
    if (!response.ok) throw new Error("ElevenLabs HTTP " + response.status + ": " + (await response.text()));
    fs.writeFileSync(outputPath, Buffer.from(await response.arrayBuffer()));
    return;
  }
  throw new Error('Unknown TTS_PROVIDER "' + PROVIDER + '". Use "edge" or "elevenlabs".');
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function isRateLimit(error) {
  const message = String(error?.message || error || "");
  return /429|too many requests|rate.?limit|throttl/i.test(message);
}

async function synthesizeWithRetry(text, lang, speaker, outputPath) {
  const waits = [10000, 30000, 60000, 90000];
  let lastError;
  for (let attempt = 0; attempt <= waits.length; attempt++) {
    try {
      await synthesizeLine(text, lang, speaker, outputPath);
      return;
    } catch (error) {
      lastError = error;
      if (!isRateLimit(error) || attempt === waits.length) throw error;
      const waitMs = waits[attempt];
      console.warn("[RATE LIMIT] TTS 429. Waiting " + Math.round(waitMs / 1000) + " seconds before retry " + (attempt + 1) + "/" + waits.length + ".");
      await sleep(waitMs);
    }
  }
  throw lastError;
}

async function main() {
  if (!["edge", "elevenlabs"].includes(PROVIDER)) {
    throw new Error('Unknown TTS_PROVIDER "' + PROVIDER + '". Use "edge" or "elevenlabs".');
  }
  const allFiles = fs.existsSync(SCRIPT_DIR) ? fs.readdirSync(SCRIPT_DIR).filter(f => f.endsWith(".json")).sort() : [];
  const files = allFiles.filter(file => { const id = path.basename(file, ".json"); return !fs.existsSync(path.join("output", "videos", id + "_TH-ZH-MY.mp4")); }).slice(0, 1);
  if (!files.length) throw new Error("No pending episode script found. Run npm run start to select the next episode.");
  console.log("[QUEUE] TTS will process ONE episode: " + files[0]);

  let failures = 0;
  for (const file of files) {
    const spec = JSON.parse(fs.readFileSync(path.join(SCRIPT_DIR, file), "utf8"));
    for (const lang of LANGUAGES) {
      for (let i = 0; i < spec.lines.length; i++) {
        const line = spec.lines[i];
        const text = String(line[lang] || "").trim();
        const speaker = line.speaker === "B" ? "B" : "A";
        if (!text) {
          console.error("[SKIP] Missing " + lang + " text, line " + (i + 1));
          failures++;
          continue;
        }
        const lineDir = path.join(AUDIO_DIR, spec.id, lang);
        fs.mkdirSync(lineDir, { recursive: true });
        const outputPath = path.join(lineDir, String(i + 1).padStart(3, "0") + "_" + speaker + ".mp3");
        if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 1000) {
          console.log("[SKIP] " + outputPath + " already exists");
          continue;
        }
        try {
          console.log("[TTS:" + PROVIDER + "] " + spec.id + " / " + lang + " / line " + (i + 1));
          await synthesizeWithRetry(text, lang, speaker, outputPath);
          // Keep requests spaced out to reduce Edge TTS throttling.
          await sleep(1500);
          if (!fs.existsSync(outputPath) || fs.statSync(outputPath).size < 1000) {
            throw new Error("TTS returned an empty or incomplete audio file.");
          }
          console.log("[SAVED] " + outputPath);
        } catch (error) {
          failures++;
          console.error("[ERROR] " + spec.id + " / " + lang + " / line " + (i + 1) + ": " + error.message);
        }
      }
    }
  }
  if (failures) {
    console.error("TTS finished with " + failures + " issue(s). Successful audio files were retained for resume.");
    process.exitCode = 1;
  } else {
    console.log("TTS complete using " + PROVIDER + ".");
  }
}
main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
