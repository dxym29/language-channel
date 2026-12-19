import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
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

for (const topic of topics) {
  const outFile = path.join(outDir, `${topic.id}.json`);
  if (fs.existsSync(outFile)) {
    try {
      const existing = JSON.parse(fs.readFileSync(outFile, "utf8"));
      if (Array.isArray(existing.lines) && existing.lines.length >= 9) {
        console.log(`[SKIP] Already generated: ${outFile}`);
        continue;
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
    console.log(`[GEN] ${topic.id} using ${model}`);
    const requestBody = JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.55 }
    });
    let response;
    for (let attempt = 1; attempt <= 4; attempt++) {
      const url = "https://generativelanguage.googleapis.com/v1beta/models/" +
        encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(apiKey);
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: requestBody
      });
      if (response.ok || ![429, 500, 502, 503, 504].includes(response.status) || attempt === 4) break;
      const waitMs = 1000 * (2 ** (attempt - 1));
      console.warn("[RETRY] Gemini HTTP " + response.status + "; waiting " + waitMs + "ms (attempt " + attempt + "/4)");
      await new Promise(resolve => setTimeout(resolve, waitMs));
    }
    if (!response.ok) {
      const body = await response.text();
      throw new Error("Gemini API " + response.status + ": " + body);
    }
    const payload = await response.json();
    const raw = payload?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
    if (!raw) throw new Error("Gemini returned no text. Check candidate finishReason and safety feedback.");
    const script = extractJson(raw);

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
