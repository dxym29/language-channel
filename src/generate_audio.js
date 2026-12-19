import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts";
const voiceA = process.env.TTS_VOICE_A || "Puck";
const voiceB = process.env.TTS_VOICE_B || "Kore";
const scriptDir = path.join("output", "scripts");
const audioDir = path.join("output", "audio");

if (!apiKey || apiKey.includes("put_your_")) {
  console.error("GEMINI_API_KEY is missing. Add it to .env.");
  process.exit(1);
}

fs.mkdirSync(audioDir, { recursive: true });

const languages = [
  { key: "my", label: "Burmese" },
  { key: "th", label: "Thai" },
  { key: "zh", label: "Mandarin Chinese" }
];

function pcmToWav(pcm, sampleRate = 24000, channels = 1, bitDepth = 16) {
  const bytesPerSample = bitDepth / 8;
  const blockAlign = channels * bytesPerSample;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * blockAlign, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitDepth, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

const moodStyles = {
  neutral: "natural, clear, friendly conversational tone",
  smile: "warm, lightly smiling, friendly tone",
  surprised: "gently surprised, expressive but not exaggerated",
  thinking: "thoughtful, slightly slower conversational delivery",
  happy: "cheerful, upbeat and friendly tone"
};

async function synthesizeLine(spec, line, index, lang) {
  const speaker = line.speaker === "B" ? "B" : "A";
  const voice = speaker === "A" ? voiceA : voiceB;
  const fileName = `${spec.id}_l${String(index + 1).padStart(2, "0")}_${lang.key}.wav`;
  const outputPath = path.join(audioDir, fileName);

  if (fs.existsSync(outputPath)) {
    console.log(`[SKIP] ${fileName}`);
    return;
  }

  const spokenText = String(line[lang.key] || "").trim();
  if (!spokenText) throw new Error(`Missing ${lang.key} text on line ${index + 1}`);

  const style = moodStyles[line.mood] || moodStyles.neutral;
  const input = [
    `Read the following text in ${lang.label}.`,
    `Delivery: ${style}.`,
    "Speak only the exact text between the delimiters. Do not translate it, explain it, or add any words.",
    "TEXT START",
    spokenText,
    "TEXT END"
  ].join("\n");

  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify({
      model,
      input,
      response_format: {
        type: "audio",
        mime_type: "audio/l16",
        sample_rate: 24000
      },
      generation_config: {
        speech_config: [{ voice }]
      }
    })
  });

  if (!response.ok) {
    throw new Error(`Gemini TTS HTTP ${response.status}: ${await response.text()}`);
  }

  const result = await response.json();
  const encoded = result?.output_audio?.data;
  if (!encoded) {
    throw new Error(`Gemini returned no output_audio data: ${JSON.stringify(result).slice(0, 700)}`);
  }

  const pcm = Buffer.from(encoded, "base64");
  if (pcm.length < 1000) throw new Error("Returned audio is unexpectedly short.");
  fs.writeFileSync(outputPath, pcmToWav(pcm));
  console.log(`[SAVED] ${outputPath} (Speaker ${speaker}, voice ${voice})`);
}

const files = fs.existsSync(scriptDir)
  ? fs.readdirSync(scriptDir).filter(file => file.endsWith(".json")).sort()
  : [];

if (!files.length) {
  console.error("No dialogue JSON found. Run npm run gen first.");
  process.exit(1);
}

let failures = 0;
for (const file of files) {
  const spec = JSON.parse(fs.readFileSync(path.join(scriptDir, file), "utf8"));
  for (let i = 0; i < spec.lines.length; i++) {
    for (const lang of languages) {
      try {
        await synthesizeLine(spec, spec.lines[i], i, lang);
      } catch (error) {
        failures++;
        console.error(`[ERROR] ${spec.id}, line ${i + 1}, ${lang.key}: ${error.message}`);
      }
    }
  }
}

if (failures) {
  console.error(`TTS completed with ${failures} failed item(s). Successful WAV files were kept.`);
  process.exitCode = 1;
} else {
  console.log("All per-line Burmese, Thai and Chinese audio files are ready.");
}
