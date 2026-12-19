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

const MOOD_STYLES = {
  neutral: "Natural, clear, friendly conversational delivery at a moderate pace.",
  smile: "Warm, lightly smiling and friendly delivery.",
  surprised: "Gently surprised, expressive but not exaggerated.",
  thinking: "Thoughtful, slightly slower conversational delivery.",
  happy: "Cheerful, upbeat and friendly delivery."
};

async function synthesize(spec, lang) {
  const outputPath = path.join(AUDIO_DIR, `${spec.id}_${lang.key}.wav`);
  if (fs.existsSync(outputPath)) {
    console.log(`[SKIP] ${outputPath} already exists`);
    return;
  }

  const parts = spec.lines.map((line, index) => {
    const text = String(line[lang.key] || "").trim();
    if (!text) throw new Error(`Missing ${lang.key} text on line ${index + 1}`);
    const speaker = line.speaker === "B" ? "B" : "A";
    return {
      text,
      speechMetadata: {
        speaker,
        style: MOOD_STYLES[line.mood] || MOOD_STYLES.neutral
      }
    };
  });

  const request = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: [
            { speaker: "A", voiceConfig: { voice: VOICE_A } },
            { speaker: "B", voiceConfig: { voice: VOICE_B } }
          ]
        }
      }
    }
  };

  console.log(`[TTS] ${spec.id} — ${lang.label} using ${MODEL}`);
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent?key=${encodeURIComponent(API_KEY)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request)
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini TTS HTTP ${response.status}: ${await response.text()}`);
  }

  const payload = await response.json();
  const candidate = payload?.candidates?.[0];
  const audioPart = candidate?.content?.parts?.find(part => part.inlineData?.data);
  if (!audioPart) {
    throw new Error(`No audio returned (finishReason=${candidate?.finishReason || "unknown"}).`);
  }

  const audio = Buffer.from(audioPart.inlineData.data, "base64");
  if (audio.length < 1000 || audio.subarray(0, 4).toString("ascii") !== "RIFF") {
    throw new Error("Gemini did not return a complete WAV file.");
  }

  fs.writeFileSync(outputPath, audio);
  console.log(`[SAVED] ${outputPath} (${audio.length.toLocaleString()} bytes)`);
}

const files = fs.existsSync(SCRIPT_DIR)
  ? fs.readdirSync(SCRIPT_DIR).filter(file => file.endsWith(".json")).sort()
  : [];

if (!files.length) {
  console.error("No generated scripts found. Run npm run gen first.");
  process.exit(1);
}

let failures = 0;
for (const file of files) {
  const spec = JSON.parse(fs.readFileSync(path.join(SCRIPT_DIR, file), "utf8"));
  for (const lang of LANGUAGES) {
    try {
      await synthesize(spec, lang);
    } catch (error) {
      failures++;
      console.error(`[ERROR] ${spec.id} / ${lang.key}: ${error.message}`);
    }
  }
}

if (failures) {
  console.error(`TTS finished with ${failures} failed language track(s). Successful WAV files were retained.`);
  process.exitCode = 1;
} else {
  console.log("All three language dialogue WAV files are ready.");
}
