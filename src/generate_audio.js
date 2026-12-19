import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { EdgeTTS } from "node-edge-tts";

dotenv.config();

const PROVIDER = (process.env.TTS_PROVIDER || "edge").toLowerCase();
const SCRIPT_DIR = "output/scripts";
const AUDIO_DIR = "output/audio";
const ELEVEN_MODEL = process.env.ELEVENLABS_MODEL || "eleven_turbo_v2_5";

const LANGUAGES = [
  { key: "my", label: "Burmese" },
  { key: "th", label: "Thai" },
  { key: "zh", label: "Mandarin Chinese" }
];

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

fs.mkdirSync(AUDIO_DIR, { recursive: true });

function getVoice(langKey, speaker) {
  return PROVIDER === "elevenlabs"
    ? ELEVEN_VOICES[langKey]?.[speaker]
    : EDGE_VOICES[langKey]?.[speaker];
}

function langKeyToLocale(outputPath) {\n  const key = outputPath.split(path.sep).at(-2);\n  return ({ my: "my-MM", th: "th-TH", zh: "zh-CN" })[key] || "en-US";\n}\n\nasync function synthesizeLine(text, voice, outputPath) {
  if (PROVIDER === "edge") {
    const edgeLang = langKeyToLocale(outputPath);\n    const tts = new EdgeTTS({ voice, lang: edgeLang, outputFormat: "audio-24khz-48kbitrate-mono-mp3" });
    await tts.ttsPromise(text, outputPath);
    return;
  }

  if (PROVIDER === "elevenlabs") {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) throw new Error("ELEVENLABS_API_KEY is missing from .env.");
    const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text,
        model_id: ELEVEN_MODEL,
        voice_settings: { stability: 0.5, similarity_boost: 0.75 }
      })
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`ElevenLabs HTTP ${response.status}: ${detail}`);
    }
    fs.writeFileSync(outputPath, Buffer.from(await response.arrayBuffer()));
    return;
  }

  throw new Error(`Unknown TTS_PROVIDER "${PROVIDER}". Use "edge" or "elevenlabs".`);
}

async function main() {
  if (!["edge", "elevenlabs"].includes(PROVIDER)) {
    throw new Error(`Unknown TTS_PROVIDER "${PROVIDER}". Use "edge" or "elevenlabs".`);
  }

  const files = fs.existsSync(SCRIPT_DIR)
    ? fs.readdirSync(SCRIPT_DIR).filter(file => file.endsWith(".json")).sort()
    : [];

  if (!files.length) throw new Error("No generated scripts found. Run npm run gen first.");

  let failures = 0;
  for (const file of files) {
    const spec = JSON.parse(fs.readFileSync(path.join(SCRIPT_DIR, file), "utf8"));
    for (const lang of LANGUAGES) {
      for (let index = 0; index < spec.lines.length; index++) {
        const line = spec.lines[index];
        const text = String(line[lang.key] || "").trim();
        if (!text) {
          console.error(`[SKIP] Missing ${lang.key} text: ${spec.id}, line ${index + 1}`);
          failures++;
          continue;
        }
        const speaker = line.speaker === "B" ? "B" : "A";
        const voice = getVoice(lang.key, speaker);
        if (!voice) {
          console.error(`[ERROR] Set a voice ID for ${lang.key.toUpperCase()} speaker ${speaker} in .env`);
          failures++;
          continue;
        }
        const lineDir = path.join(AUDIO_DIR, spec.id, lang.key);
        fs.mkdirSync(lineDir, { recursive: true });
        const outputPath = path.join(lineDir, `${String(index + 1).padStart(3, "0")}_${speaker}.mp3`);
        if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 1000) {
          console.log(`[SKIP] ${outputPath} already exists`);
          continue;
        }
        try {
          console.log(`[TTS:${PROVIDER}] ${spec.id} / ${lang.key} / line ${index + 1} / speaker ${speaker}`);
          await synthesizeLine(text, voice, outputPath);
          console.log(`[SAVED] ${outputPath}`);
        } catch (error) {
          failures++;
          console.error(`[ERROR] ${spec.id} / ${lang.key} / line ${index + 1}: ${error.message}`);
        }
      }
    }
  }

  if (failures) {
    console.error(`TTS finished with ${failures} issue(s). Completed MP3 files were kept so you can resume later.`);
    process.exitCode = 1;
  } else {
    console.log(`TTS complete using ${PROVIDER}. Audio is saved as individual MP3 dialogue lines.`);
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
