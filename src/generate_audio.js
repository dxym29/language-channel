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
fs.mkdirSync(audioDir, { recursive: true });

if (!apiKey || apiKey.includes("put_your_")) {
  console.error("GEMINI_API_KEY is missing. Add it to .env.");
  process.exit(1);
}

const languages = [
  { key: "my", code: "my-MM", label: "Burmese" },
  { key: "th", code: "th-TH", label: "Thai" },
  { key: "zh", code: "zh-CN", label: "Simplified Chinese" }
];

function pcmToWav(pcm, sampleRate = 24000, channels = 1, bitDepth = 16) {
  const bytesPerSample = bitDepth / 8;
  const blockAlign = channels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitDepth, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function styleForMood(mood) {
  const styles = {
    neutral: "Speak naturally and clearly at a moderate conversational pace.",
    smile: "Speak warmly with a friendly smile in the voice.",
    surprised: "Use a gently surprised but natural conversational tone.",
    thinking: "Speak thoughtfully, slightly slower, with a natural pause.",
    happy: "Use a cheerful, upbeat, friendly conversational tone."
  };
  return styles[mood] || styles.neutral;
}

async function makeAudio(spec, line, lineIndex, lang) {
  const speaker = line.speaker === "B" ? "B" : "A";
  const voice = speaker === "A" ? voiceA : voiceB;
  const fileName = `${spec.id}_l${String(lineIndex + 1).padStart(2, "0")}_${lang.key}.wav`;
  const outputPath = path.join(audioDir, fileName);
  if (fs.existsSync(outputPath)) {
    console.log(`[SKIP] ${fileName}`);
    return;
  }

  const spokenText = line[lang.key];
  if (!spokenText || !String(spokenText).trim()) {
    throw new Error(`Missing ${lang.key} text on line ${lineIndex + 1}`);
  }

  const prompt = [
    `Read the following ${lang.label} text aloud. Speak only the supplied text; do not translate, paraphrase, add an introduction, or add extra words.`,
    styleForMood(line.mood),
    `Pronounce the text naturally in ${lang.label}.`,
    String(spokenText).trim()
  ].join("\n\n");

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voice }
            }
          }
        }
      })
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini TTS HTTP ${response.status}: ${await response.text()}`);
  }

  const result = await response.json();
  const candidate = result?.candidates?.[0];
  const audioPart = candidate?.content?.parts?.find(p => p.inlineData?.data);
  if (!audioPart) {
    throw new Error(`No audio returned; finishReason=${candidate?.finishReason || "unknown"}`);
  }

  const pcm = Buffer.from(audioPart.inlineData.data, "base64");
  const wav = pcmToWav(pcm);
  fs.writeFileSync(outputPath, wav);
  console.log(`[SAVED] ${outputPath} — speaker ${speaker}, voice ${voice}`);
}

const files = fs.existsSync(scriptDir)
  ? fs.readdirSync(scriptDir).filter(f => f.endsWith(".json")).sort()
  : [];
if (!files.length) {
  console.error("No generated scripts. Run npm run gen first.");
  process.exit(1);
}

let failures = 0;
for (const file of files) {
  const spec = JSON.parse(fs.readFileSync(path.join(scriptDir, file), "utf8"));
  for (let i = 0; i < spec.lines.length; i++) {
    for (const lang of languages) {
      try {
        await makeAudio(spec, spec.lines[i], i, lang);
      } catch (error) {
        failures++;
        console.error(`[ERROR] ${spec.id} line ${i + 1} ${lang.key}: ${error.message}`);
      }
    }
  }
}

if (failures) {
  console.error(`Audio generation completed with ${failures} failed item(s). Existing successful WAV files were preserved.`);
  process.exitCode = 1;
} else {
  console.log("All per-line audio files generated.");
}
