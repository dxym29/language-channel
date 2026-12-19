import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const SCRIPT_DIR = "output/scripts";
const AUDIO_ROOT = "output/audio";
const VIDEO_DIR = "output/videos";
const LANGS = [
  { key: "my", label: "Myanmar", titleField: "title_my" },
  { key: "th", label: "Thai", titleField: "title_my" },
  { key: "zh", label: "Chinese", titleField: "title_my" }
];

function command(name, args) {
  const r = spawnSync(name, args, { encoding: "utf8", windowsHide: true });
  if (r.error) throw new Error(`${name} could not start: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${name} failed: ${(r.stderr || r.stdout || "").slice(-1800)}`);
  return r.stdout.trim();
}

function duration(file) {
  return Number(command("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", file]));
}

function srtTime(seconds) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const milli = ms % 1000;
  return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")},${String(milli).padStart(3,"0")}`;
}

function filterPath(file) {
  return path.resolve(file).replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
}

function makeBackground(file) {
  const width = 540, height = 960;
  const pixels = Buffer.alloc(width * height * 3);
  const set = (x, y, color) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 3;
    pixels[i] = color[0]; pixels[i + 1] = color[1]; pixels[i + 2] = color[2];
  };
  const rect = (x1, y1, x2, y2, color) => {
    for (let y = Math.max(0,y1); y < Math.min(height,y2); y++)
      for (let x = Math.max(0,x1); x < Math.min(width,x2); x++) set(x,y,color);
  };
  const circle = (cx, cy, radius, color) => {
    for (let y = cy-radius; y <= cy+radius; y++)
      for (let x = cx-radius; x <= cx+radius; x++)
        if ((x-cx)*(x-cx)+(y-cy)*(y-cy) <= radius*radius) set(x,y,color);
  };
  for (let y=0; y<height; y++) {
    const t=y/height;
    const c=[Math.round(17+15*t),Math.round(27+20*t),Math.round(48+30*t)];
    rect(0,y,width,y+1,c);
  }
  rect(22,90,518,710,[31,47,70]);
  rect(34,102,506,698,[39,59,85]);
  // Speech-card accents
  rect(70,150,470,154,[79,150,190]);
  // Character A
  circle(165,390,82,[244,190,145]);
  circle(165,365,86,[42,35,49]);
  rect(98,450,232,620,[67,139,184]);
  circle(140,390,7,[25,30,40]); circle(190,390,7,[25,30,40]);
  rect(145,426,185,431,[160,75,75]);
  // Character B
  circle(375,390,82,[226,175,139]);
  circle(375,365,86,[65,48,40]);
  rect(308,450,442,620,[202,126,91]);
  circle(350,390,7,[25,30,40]); circle(400,390,7,[25,30,40]);
  rect(355,426,395,431,[160,75,75]);
  // Lower subtitle panel
  rect(34,735,506,910,[10,18,32]);
  rect(54,755,486,758,[79,150,190]);
  fs.writeFileSync(file, Buffer.concat([Buffer.from(`P6\\n${width} ${height}\\n255\\n`),pixels]));
}

function runFfmpeg(args) {
  const r = spawnSync("ffmpeg", args, { stdio: "inherit", windowsHide: true });
  if (r.error) throw new Error(`FFmpeg could not start: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`FFmpeg exited with code ${r.status}`);
}

fs.mkdirSync(VIDEO_DIR, { recursive: true });
const scripts = fs.existsSync(SCRIPT_DIR)
  ? fs.readdirSync(SCRIPT_DIR).filter(f => f.endsWith(".json")).sort()
  : [];
if (!scripts.length) throw new Error("No scripts found in output/scripts. Run npm run gen first.");

for (const file of scripts) {
  const spec = JSON.parse(fs.readFileSync(path.join(SCRIPT_DIR, file), "utf8"));
  for (const lang of LANGS) {
    const lineDir = path.join(AUDIO_ROOT, spec.id, lang.key);
    if (!fs.existsSync(lineDir)) {
      console.warn(`[SKIP] No audio folder for ${spec.id} / ${lang.key}`);
      continue;
    }
    const lines = spec.lines.map((line, i) => {
      const speaker = line.speaker === "B" ? "B" : "A";
      return { line, speaker, audio: path.join(lineDir, `${String(i + 1).padStart(3, "0")}_${speaker}.mp3`) };
    }).filter(x => fs.existsSync(x.audio) && fs.statSync(x.audio).size > 1000);

    if (!lines.length) {
      console.warn(`[SKIP] No complete audio lines for ${spec.id} / ${lang.key}`);
      continue;
    }
    if (lines.length !== spec.lines.length) {
      console.warn(`[SKIP] ${spec.id} / ${lang.key}: only ${lines.length}/${spec.lines.length} audio lines exist. Re-run TTS to complete the track.`);
      continue;
    }

    const workDir = path.join("output", "work", spec.id, lang.key);
    fs.mkdirSync(workDir, { recursive: true });
    const concatFile = path.join(workDir, "audio-list.txt");
    const srtFile = path.join(workDir, "subtitles.srt");
    const audioFile = path.join(workDir, "combined.mp3");
    const videoFile = path.join(VIDEO_DIR, `${spec.id}_${lang.key}.mp4`);\n    const backgroundFile = path.join(workDir, "cartoon-background.ppm");\n    makeBackground(backgroundFile);

    const concatEntries = lines.map(x => `file '${path.resolve(x.audio).replace(/\\/g, "/").replace(/'/g, "'\\''")}'`);
    fs.writeFileSync(concatFile, concatEntries.join("\n") + "\n", "utf8");

    let cursor = 0;
    const subtitles = [];
    for (let i = 0; i < lines.length; i++) {
      const seconds = duration(lines[i].audio);
      const start = cursor + 0.12;
      const end = cursor + Math.max(0.6, seconds - 0.08);
      const text = String(lines[i].line[lang.key] || "").replace(/[\r\n]+/g, " ").trim();
      subtitles.push(`${i + 1}\n${srtTime(start)} --> ${srtTime(end)}\n${text}\n`);
      cursor += seconds;
    }
    fs.writeFileSync(srtFile, subtitles.join("\n"), "utf8");
    command("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", concatFile, "-c", "copy", audioFile]);

    const title = String(spec.title_my || spec.id).replace(/\s+/g, " ").slice(0, 80);
    const subtitleFilter = `subtitles=filename='${filterPath(srtFile)}':force_style='FontSize=25,Outline=2,Shadow=1,Alignment=2,MarginV=230,WrapStyle=2'`;
    const filters = [
      "drawbox=x=0:y=0:w=iw:h=ih:color=0x111827:t=fill",
      "drawbox=x=70:y=180:w=940:h=1180:color=0x1f2937@1:t=fill",
      "drawbox=x=100:y=210:w=880:h=1080:color=0x263449@1:t=fill",
      "drawbox=x=0:y=0:w=iw:h=130:color=0x0b1220@1:t=fill",
      subtitleFilter
    ].join(",");
    console.log(`[RENDER] ${spec.id} / ${lang.label}`);
    runFfmpeg([
      "-y", "-f", "lavfi", "-i", `color=c=0x111827:s=1080x1920:r=30:d=${(cursor + 1.2).toFixed(3)}`,
      "-i", audioFile,
      "-vf", filters,
      "-map", "0:v:0", "-map", "1:a:0",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
      "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k",
      "-shortest", "-movflags", "+faststart", videoFile
    ]);
    console.log(`[SAVED] ${videoFile} — ${title}`);
  }
}
