import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config();

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts";
const VOICE_A = process.env.TTS_VOICE_A || "Puck";
const VOICE_B = process.env.TTS_VOICE_B || "Kore";
const SCRIPT_DIR = "output/scripts";
const AUDIO_DIR = "output/audio";

if (!API_KEY || API_KEY.includes("put_your_")) {
  console.error("GEMINI_API_KEY is missing. Add it to .env.");
  process.exit(1);
}
fs.mkdirSync(AUDIO_DIR, { recursive: true });

const LANGUAGES = [
  { key: "my", label: "Burmese" },
  { key: "th", label: "Thai" },
  { key: "zh", label: "Mandarin Chinese" }
];

function pcmToWav(pcm, sampleRate = 24000) {
  const header = Buffer.alloc(44);
  const channels = 1;
  const bits = 16;
  const align = channels * bits / 8;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * align, 28);
  header.writeUInt16LE(align, 32);
  header.writeUInt16LE(bits, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function toWav(bytes) {
  // Gemini TTS versions may return a WAV container or raw PCM.
  return bytes.subarray(0, 4).toString("ascii") === "RIFF"
    ? bytes
    : pcmToWav(bytes);
}

async function synthesize(spec, line, lineIndex, lang) {
  const speaker = line.speaker === "B" ? "B" : "A";
  const voiceName = speaker === "A" ? VOICE_A : VOICE_B;
  const outputName = `${spec.id}_l${String(lineIndex + 1).padStart(2, "0")}_${lang.key}.wav`;
  const outputPath = path.join(AUDIO_DIR, outputName);
  if (fs.existsSync(outputPath)) {
    console.log(`[SKIP] ${outputName} already exists`);
    return;
  }

  const text = String(line[lang.key] || "").trim();
  if (!text) throw new Error(`Missing ${lang.key} text on line ${lineIndex + 1}`);

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": API_KEY
      },
      body: JSON.stringify({
        contents: [{
          role: "user",
          parts: [{ text: text }]
        }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName }
            }
          }
        }
      })
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini API ${response.status}: ${await response.text()}`);
  }

  const payload = await response.json();
  const candidate = payload?.candidates?.[0];
  const audioPart = candidate?.content?.parts?.find(part => part.inlineData?.data);
  if (!audioPart) {
    throw new Error(`No audio returned (finishReason=${candidate?.finishReason || "unknown"}).`);
  }

  const bytes = Buffer.from(audioPart.inlineData.data, "base64");
  if (bytes.length < 1000) throw new Error("Audio output is unexpectedly short.");
  const wav = toWav(bytes);
  fs.writeFileSync(outputPath, wav);
  console.log(`[SAVED] ${outputPath} — ${lang.label}, speaker ${speaker}, voice ${voiceName}`);
}

const scriptFiles = fs.existsSync(SCRIPT_DIR)
  ? fs.readdirSync(SCRIPT_DIR).filter(name => name.endsWith(".json")).sort()
  : [];
if (!scriptFiles.length) {
  console.error("No generated scripts found. Run npm run gen first.");
  process.exit(1);
}

let failures = 0;
for (const file of scriptFiles) {
  const spec = JSON.parse(fs.readFileSync(path.join(SCRIPT_DIR, file), "utf8"));
  for (let index = 0; index < spec.lines.length; index++) {
    for (const lang of LANGUAGES) {
      try {
        await synthesize(spec, spec.lines[index], index, lang);
      } catch (error) {
        failures++;
        console.error(`[ERROR] ${spec.id} line ${index + 1} ${lang.key}: ${error.message}`);
      }
    }
  }
}

if (failures) {
  console.error(`TTS finished with ${failures} failed track(s). Successful audio files were retained.`);
  process.exitCode = 1;
} else {
  console.log("All generated dialogue lines have Burmese, Thai and Chinese WAV files.");
}
