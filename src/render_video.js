import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const SCRIPT_DIR = "output/scripts";
const AUDIO_ROOT = "output/audio";
const VIDEO_DIR = "output/videos";
const LANGS = ["my", "th", "zh"];

function run(name, args, inherit) {
  const r = spawnSync(name, args, { encoding: inherit ? undefined : "utf8", stdio: inherit ? "inherit" : "pipe", windowsHide: true });
  if (r.error) throw new Error(name + " could not start: " + r.error.message);
  if (r.status !== 0) throw new Error(name + " failed: " + String(r.stderr || "").slice(-1600));
  return String(r.stdout || "").trim();
}
function getDuration(file) {
  return Number(run("ffprobe", ["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",file]));
}
function srtTime(value) {
  const ms = Math.max(0, Math.round(value * 1000));
  return String(Math.floor(ms/3600000)).padStart(2,"0") + ":" +
    String(Math.floor((ms%3600000)/60000)).padStart(2,"0") + ":" +
    String(Math.floor((ms%60000)/1000)).padStart(2,"0") + "," +
    String(ms%1000).padStart(3,"0");
}
function escapeFilterPath(file) {
  return path.resolve(file).replace(/\\/g,"/").replace(/:/g,"\\:").replace(/'/g,"\\'");
}
function makeBackground(file) {
  const w=540, h=960, pixels=Buffer.alloc(w*h*3);
  function rect(x1,y1,x2,y2,c) {
    for(let y=Math.max(0,y1);y<Math.min(h,y2);y++)
      for(let x=Math.max(0,x1);x<Math.min(w,x2);x++) {
        const p=(y*w+x)*3; pixels[p]=c[0]; pixels[p+1]=c[1]; pixels[p+2]=c[2];
      }
  }
  function circle(cx,cy,r,c) {
    for(let y=cy-r;y<=cy+r;y++) for(let x=cx-r;x<=cx+r;x++)
      if((x-cx)*(x-cx)+(y-cy)*(y-cy)<=r*r) rect(x,y,x+1,y+1,c);
  }
  for(let y=0;y<h;y++) rect(0,y,w,y+1,[17+Math.round(15*y/h),27+Math.round(20*y/h),48+Math.round(30*y/h)]);
  rect(22,90,518,710,[31,47,70]); rect(34,102,506,698,[39,59,85]);
  rect(70,150,470,154,[79,150,190]);
  // Two simple cartoon characters.
  circle(165,390,82,[244,190,145]); circle(165,365,86,[42,35,49]);
  rect(98,450,232,620,[67,139,184]); circle(140,390,7,[25,30,40]); circle(190,390,7,[25,30,40]); rect(145,426,185,431,[160,75,75]);
  circle(375,390,82,[226,175,139]); circle(375,365,86,[65,48,40]);
  rect(308,450,442,620,[202,126,91]); circle(350,390,7,[25,30,40]); circle(400,390,7,[25,30,40]); rect(355,426,395,431,[160,75,75]);
  rect(34,735,506,910,[10,18,32]); rect(54,755,486,758,[79,150,190]);
  fs.writeFileSync(file,Buffer.concat([Buffer.from("P6\n"+w+" "+h+"\n255\n"),pixels]));
}
function writeConcatList(file, paths) {
  const entries=paths.map(p=>"file '"+path.resolve(p).replace(/\\/g,"/").replace(/'/g,"'\\''")+"'").join("\n");
  fs.writeFileSync(file,entries+"\n","utf8");
}

fs.mkdirSync(VIDEO_DIR,{recursive:true});
const scripts=fs.existsSync(SCRIPT_DIR)?fs.readdirSync(SCRIPT_DIR).filter(f=>f.endsWith(".json")).sort():[];
if(!scripts.length) throw new Error("No scripts found. Run npm run gen first.");

for(const file of scripts) {
  const spec=JSON.parse(fs.readFileSync(path.join(SCRIPT_DIR,file),"utf8"));
  for(const lang of LANGS) {
    const dir=path.join(AUDIO_ROOT,spec.id,lang);
    if(!fs.existsSync(dir)) { console.warn("[SKIP] Missing audio: "+spec.id+" / "+lang); continue; }
    const entries=spec.lines.map((line,i)=>({
      line,
      audio:path.join(dir,String(i+1).padStart(3,"0")+"_"+(line.speaker==="B"?"B":"A")+".mp3")
    }));
    if(entries.some(x=>!fs.existsSync(x.audio)||fs.statSync(x.audio).size<1000)) {
      console.warn("[SKIP] Audio incomplete: "+spec.id+" / "+lang+"; finish TTS first.");
      continue;
    }

    const work=path.join("output","work",spec.id,lang);
    fs.mkdirSync(work,{recursive:true});
    const concat=path.join(work,"audio-list.txt");
    const combined=path.join(work,"combined.mp3");
    const srt=path.join(work,"subtitles.srt");
    const bg=path.join(work,"cartoon-background.ppm");
    const video=path.join(VIDEO_DIR,spec.id+"_"+lang+".mp4");
    writeConcatList(concat,entries.map(x=>x.audio));
    let cursor=0;
    const captions=[];
    for(let i=0;i<entries.length;i++) {
      const d=getDuration(entries[i].audio);
      const text=String(entries[i].line[lang]||"").replace(/[\r\n]+/g," ").trim();
      captions.push((i+1)+"\n"+srtTime(cursor+0.08)+" --> "+srtTime(cursor+Math.max(0.3,d-0.05))+"\n"+text+"\n");
      cursor+=d;
    }
    fs.writeFileSync(srt,captions.join("\n"),"utf8");
    run("ffmpeg",["-y","-f","concat","-safe","0","-i",concat,"-c","copy",combined],false);
    makeBackground(bg);
    const subtitle="subtitles=filename='"+escapeFilterPath(srt)+"':force_style='FontSize=25,Outline=2,Shadow=1,Alignment=2,MarginV=230,WrapStyle=2'";
    console.log("[RENDER] "+spec.id+" / "+lang);
    run("ffmpeg",[
      "-y","-loop","1","-framerate","30","-i",bg,"-i",combined,
      "-vf","scale=1080:1920:flags=neighbor,"+subtitle,
      "-map","0:v:0","-map","1:a:0","-c:v","libx264","-preset","veryfast","-crf","23",
      "-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-shortest","-movflags","+faststart",video
    ],true);
    console.log("[SAVED] "+video);
  }
}
