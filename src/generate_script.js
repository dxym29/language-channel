import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;
const primaryModel = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const fallbackModels = (process.env.GEMINI_FALLBACK_MODELS || "gemini-3.8-flash,gemini-4-hydrogen").split(",").map(x => x.trim()).filter(Boolean);
const models = [...new Set([primaryModel, ...fallbackModels])];
if (!apiKey || apiKey.includes("put_your_")) {
  console.error("GEMINI_API_KEY is missing. Copy .env.example to .env and add your key.");
  process.exit(1);
}

const topics = JSON.parse(fs.readFileSync("data/topics.json", "utf8"));
const outDir = path.join("output", "scripts");
fs.mkdirSync(outDir, { recursive: true });

function extractJson(text) {
  const cleaned = text.trim().replace(/^\`\`\`(?:json)?\s*/i, "").replace(/\s*\`\`\`$/, "");
  return JSON.parse(cleaned);
}

const topic = topics.find(item => !fs.existsSync(path.join("output", "videos", item.id + "_TH-ZH-MY.mp4")));
if (!topic) { console.log("[DONE] All episodes already have videos. Nothing to generate."); process.exit(0); }
console.log("[QUEUE] This run will process ONE episode only: " + topic.id);
if (topic) {
  const outFile = path.join(outDir, `${topic.id}.json`);
  if (fs.existsSync(outFile)) {
    try {
      const existing = JSON.parse(fs.readFileSync(outFile, "utf8"));
      if (Array.isArray(existing.lines) && existing.lines.length >= 9) {
        console.log(`[SKIP] Already generated: ${outFile}`);
        console.log("[SKIP] Script already exists; reuse it for this episode.");
        process.exit(0);
      }
      // Replace the old short starter dialogue and its matching audio together.
      fs.rmSync(path.join("output", "audio", topic.id), { recursive: true, force: true });
      console.log(`[REBUILD] Replacing short starter script: ${outFile}`);
    } catch {
      fs.rmSync(outFile, { force: true });
    }
  }

  const prompt = `
Create a natural, practical TH–ZH–MY language-learning cartoon dialogue for Burmese-speaking learners.
Situation: ${topic.topic}
Myanmar context prompt: ${topic.prompt_my}

Return STRICT JSON only in this schema:
{
  "id": "${topic.id}",
  "scene": "${topic.scene}",
  "background": "${topic.background}",
  "title_my": "short Burmese title",
  "lines": [
    {
      "speaker": "A",
      "mood": "smile",
      "my": "Natural Burmese sentence",
      "th": "Natural Thai sentence",
      "th_pronunciation_my": "Burmese-readable Thai pronunciation hint",
      "zh": "Simplified Chinese sentence",
      "pinyin": "Pinyin with tone marks",
      "context_note_my": "Short Burmese usage note"
    }
  ]
}

Rules:
- Create 10 to 12 alternating dialogue lines, speakers A and B, enough for a complete 25 to 45 second learning Short.
- Keep each line concise and useful in real life. Build a natural mini-scene with a greeting, situation, follow-up questions, useful response, and polite closing. Avoid filler and repetition.
- All three languages must convey the same meaning naturally, not word-for-word awkwardly.
- Thai must use suitable polite particles and natural spoken phrasing.
- Chinese must be Simplified Chinese; pinyin must match the Chinese exactly.
- Burmese must be natural and easy to understand.
- Do not invent facts or add English translations. Include varied moods naturally. Keep each line short enough to speak clearly.
- Use only these mood values: neutral, smile, surprised, thinking, happy.
- Return valid JSON without markdown fences.
`.trim();

  try {
    const requestBody = JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.55 }
    });
    let script = null;
    let lastModelError = null;
    for (const model of models) {
      console.log("[GEN] " + topic.id + " using " + model);
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(apiKey);
          const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: requestBody, signal: AbortSignal.timeout(90000) });
          if (!response.ok) { const body = await response.text(); const e = new Error("Gemini " + model + " HTTP " + response.status + ": " + body.slice(0, 900)); e.status = response.status; throw e; }
          const payload = await response.json();
          const raw = payload?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
          if (!raw) throw new Error("Gemini " + model + " returned no text (empty or blocked candidate).");
          script = extractJson(raw);
          console.log("[MODEL OK] " + model);
          break;
        } catch (error) {
          lastModelError = error;
          const status = error.status;
          const retryable = !status || [408, 429, 500, 502, 503, 504].includes(status);
          if (retryable && attempt === 1) { console.warn("[RETRY] " + model + ": " + error.message.slice(0, 220)); await new Promise(resolve => setTimeout(resolve, 1800)); continue; }
          console.warn("[FALLBACK] " + model + " failed: " + error.message.slice(0, 260));
          break;
        }
      }
      if (script) break;
    }
    if (!script) throw new Error("All Gemini models failed. Last error: " + (lastModelError?.message || "unknown error"));

    if (!Array.isArray(script.lines) || script.lines.length < 2) {
      throw new Error("Generated JSON does not contain at least two dialogue lines.");
    }
    for (const [index, line] of script.lines.entries()) {
      if (!["A", "B"].includes(line.speaker)) throw new Error(`Line ${index + 1}: speaker must be A or B.`);
      for (const field of ["my", "th", "th_pronunciation_my", "zh", "pinyin"]) {
        if (typeof line[field] !== "string" || !line[field].trim()) {
          throw new Error(`Line ${index + 1}: missing ${field}.`);
        }
      }
    }

    fs.writeFileSync(outFile, JSON.stringify(script, null, 2) + "\n", "utf8");
    console.log(`[SAVED] ${outFile}`);
  } catch (error) {
    console.error(`[ERROR] ${topic.id}: ${error.message}`);
    process.exitCode = 1;
  }
}
