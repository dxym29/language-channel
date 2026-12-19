import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const SCRIPT_DIR="output/scripts", AUDIO_ROOT="output/audio", VIDEO_DIR="output/videos";
const LANGS=["my","th","zh"], W=540, H=960;
function run(name,args,inherit=false){
 const r=spawnSync(name,args,{encoding:inherit?undefined:"utf8",stdio:inherit?"inherit":"pipe",windowsHide:true});
 if(r.error)throw new Error(name+" could not start: "+r.error.message);
 if(r.status!==0)throw new Error(name+" failed: "+String(r.stderr||"").slice(-1800));
 return String(r.stdout||"").trim();
}
function duration(file){return Number(run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",file]));}
function assTime(sec){const n=Math.max(0,Math.round(sec*100));return Math.floor(n/360000)+":"+String(Math.floor(n/6000)%60).padStart(2,"0")+":"+String(Math.floor(n/100)%60).padStart(2,"0")+"."+String(n%100).padStart(2,"0");}
function esc(s){return String(s||"").replace(/\\/g,"\\\\").replace(/{/g,"\\{").replace(/}/g,"\\}").replace(/\r?\n/g," ");}
function wrap(s,max){const a=Array.from(String(s||"").replace(/\s+/g," ").trim()),out=[];while(a.length)out.push(a.splice(0,max).join(""));return out.join("\\N");}
function concatList(file,items){fs.writeFileSync(file,items.map(p=>"file '"+path.resolve(p).replace(/\\/g,"/").replace(/'/g,"'\\''")+"'").join("\n")+"\n","utf8");}
function makeArt(file,scene,bg){
 const p=Buffer.alloc(W*H*3);
 function dot(x,y,c){if(x>=0&&x<W&&y>=0&&y<H){const i=(y*W+x)*3;p[i]=c[0];p[i+1]=c[1];p[i+2]=c[2];}}
 function rect(x1,y1,x2,y2,c){for(let y=Math.max(0,y1);y<Math.min(H,y2);y++)for(let x=Math.max(0,x1);x<Math.min(W,x2);x++)dot(x,y,c);}
 function circle(cx,cy,r,c){for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++)if((x-cx)**2+(y-cy)**2<=r*r)dot(x,y,c);}
 function line(x1,y1,x2,y2,c,t){const n=Math.max(Math.abs(x2-x1),Math.abs(y2-y1),1);for(let i=0;i<=n;i++)circle(Math.round(x1+(x2-x1)*i/n),Math.round(y1+(y2-y1)*i/n),t||2,c);}
 function poly(a,c){const ys=a.map(q=>q[1]),lo=Math.max(0,Math.min(...ys)),hi=Math.min(H-1,Math.max(...ys));for(let y=lo;y<=hi;y++){const xs=[];for(let i=0,j=a.length-1;i<a.length;j=i++){const x=a[i][0],yy=a[i][1],xx=a[j][0],yyy=a[j][1];if((yy<y&&yyy>=y)||(yyy<y&&yy>=y))xs.push(Math.round(x+(y-yy)*(xx-x)/(yyy-yy)));}xs.sort((x,z)=>x-z);for(let k=0;k<xs.length;k+=2)for(let x=xs[k];x<=xs[k+1];x++)dot(x,y,c);}}
 for(let y=0;y<H;y++){const t=y/H;rect(0,y,W,y+1,bg==="street_rain"?[40+Math.round(18*t),63+Math.round(24*t),91+Math.round(28*t)]:[39+Math.round(34*t),69+Math.round(23*t),100+Math.round(20*t)]);}
 const cafe=/cafe|coffee|restaurant|hotel/i.test(scene+" "+bg),market=/market|shop/i.test(scene+" "+bg),outside=/park|street|taxi|bus|direction|weather/i.test(scene+" "+bg);
 if(cafe){rect(0,90,W,590,[242,218,188]);rect(0,90,W,112,[95,62,48]);for(let x=25;x<520;x+=125){rect(x,165,x+94,345,[92,151,177]);rect(x+8,173,x+86,337,[184,220,222]);rect(x+44,173,x+49,337,[244,236,211]);}rect(0,520,W,585,[115,73,51]);rect(0,585,W,960,[65,46,40]);rect(38,430,502,460,[255,243,224]);rect(52,460,488,500,[178,116,73]);for(const x of [115,420]){line(x,0,x,100,[65,55,50],3);circle(x,116,26,[255,220,145]);}rect(240,465,300,510,[245,245,235]);rect(247,452,293,468,[255,255,255]);rect(252,477,288,504,[120,72,48]);}
 else if(market){rect(0,110,W,420,[225,190,139]);rect(0,420,W,960,[178,131,82]);for(let x=0;x<W;x+=180){poly([[x,180],[x+90,100],[x+180,180]],[174,73,56]);rect(x+12,180,x+168,410,[244,207,151]);rect(x+25,270,x+155,385,[117,157,102]);}for(let x=45;x<500;x+=95){circle(x,345,22,[232,177,73]);circle(x+35,355,19,[190,70,58]);}}
 else if(outside){rect(0,510,W,960,[74,109,87]);rect(0,640,W,960,[64,70,76]);for(let x=35;x<W;x+=150){rect(x,240,x+8,650,[95,68,48]);circle(x+4,220,75,[52,115,77]);circle(x-25,260,45,[63,132,82]);}rect(30,400,510,430,[225,224,207]);rect(45,430,495,560,[110,142,157]);if(bg==="street_rain")for(let x=20;x<W;x+=35)for(let y=470;y<H;y+=55)line(x,y,x-12,y+35,[155,196,220],1);}
 else{rect(0,130,W,610,[225,215,197]);rect(35,180,505,520,[179,205,211]);rect(0,610,W,960,[119,91,73]);rect(65,250,475,290,[135,94,61]);rect(85,290,455,570,[201,171,134]);}
 rect(0,690,W,960,[35,42,54]);
 function person(cx,shirt,hair,skin){circle(cx,820,94,[24,29,39]);rect(cx-67,690,cx+67,875,shirt);rect(cx-22,640,cx+22,710,skin);circle(cx,570,82,skin);circle(cx,510,84,hair);rect(cx-82,520,cx+82,560,hair);circle(cx-82,578,15,skin);circle(cx+82,578,15,skin);poly([[cx-78,530],[cx-54,474],[cx-12,500],[cx+14,468],[cx+52,500],[cx+80,535]],hair);circle(cx-29,575,7,[35,39,48]);circle(cx+29,575,7,[35,39,48]);line(cx-43,550,cx-17,546,[53,40,35],3);line(cx+17,546,cx+43,550,[53,40,35],3);line(cx-17,620,cx+17,620,[133,57,58],4);line(cx-58,715,cx-104,790,skin,13);line(cx+58,715,cx+104,790,skin,13);circle(cx-104,790,15,skin);circle(cx+104,790,15,skin);poly([[cx-22,690],[cx,735],[cx+22,690]],[245,235,220]);}
 person(165,[54,129,174],[43,34,42],[236,181,143]);person(380,[196,112,76],[57,42,35],[224,168,132]);
 if(cafe){rect(30,850,510,875,[130,85,55]);rect(45,875,495,900,[87,58,44]);}
 fs.writeFileSync(file,Buffer.concat([Buffer.from("P6\n"+W+" "+H+"\n255\n"),p]));
}
fs.mkdirSync(VIDEO_DIR,{recursive:true});
const files=fs.existsSync(SCRIPT_DIR)?fs.readdirSync(SCRIPT_DIR).filter(x=>x.endsWith(".json")).sort():[];
if(!files.length)throw new Error("No scripts found. Run npm run gen first.");
for(const file of files){
 const spec=JSON.parse(fs.readFileSync(path.join(SCRIPT_DIR,file),"utf8"));
 if(!Array.isArray(spec.lines)||spec.lines.length<2){console.warn("[SKIP] Invalid script: "+file);continue;}
 for(const lang of LANGS){
  const dir=path.join(AUDIO_ROOT,spec.id,lang);
  if(!fs.existsSync(dir)){console.warn("[SKIP] Missing audio: "+spec.id+" / "+lang);continue;}
  const rows=spec.lines.map((line,i)=>({line,audio:path.join(dir,String(i+1).padStart(3,"0")+"_"+(line.speaker==="B"?"B":"A")+".mp3")}));
  if(rows.some(x=>!fs.existsSync(x.audio)||fs.statSync(x.audio).size<1000)){console.warn("[SKIP] Audio incomplete: "+spec.id+" / "+lang+"; finish TTS first.");continue;}
  const work=path.join("output","work",spec.id,lang);fs.mkdirSync(work,{recursive:true});
  const list=path.join(work,"audio-list.txt"),audio=path.join(work,"combined.mp3"),ass=path.join(work,"subtitles.ass"),art=path.join(work,"scene.ppm"),video=path.join(VIDEO_DIR,spec.id+"_"+lang+".mp4");
  concatList(list,rows.map(x=>x.audio));
  let cursor=1.45;const events=[];
  events.push("Dialogue: 0,0:00:00.00,0:00:01.35,Title,,0,0,0,,"+esc(spec.title_my||"နေ့စဉ်သုံး ဘာသာစကား"));
  for(const row of rows){const d=duration(row.audio),raw=String(row.line[lang]||"").trim(),max=lang==="zh"?18:lang==="th"?27:25,who=row.line.speaker==="B"?"B":"A";events.push("Dialogue: 0,"+assTime(cursor+0.03)+","+assTime(cursor+Math.max(0.35,d-0.04))+",Dialogue,,0,0,0,,{\\c&H"+(who==="A"?"D9F5FF":"B8F0D0")+"&}"+who+"  {\\c&HFFFFFF&}"+esc(wrap(raw,max)));cursor+=d;}
  const total=cursor+2.1;
  events.push("Dialogue: 0,"+assTime(cursor+0.05)+","+assTime(total)+",Title,,0,0,0,,ပြောဆိုလေ့ကျင့်ပါ • Practice speaking");
  const assText="[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\nScaledBorderAndShadow: yes\n[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\nStyle: Dialogue,Arial,58,&H00FFFFFF,&H000000FF,&H00151B27,&HCC101827,1,0,0,0,100,100,0,0,3,3,1,2,90,90,280,1\nStyle: Title,Arial,52,&H00FFFFFF,&H000000FF,&H00151B27,&HCC101827,1,0,0,0,100,100,0,0,3,3,1,8,70,70,110,1\n[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n"+events.join("\n")+"\n";
  fs.writeFileSync(ass,assText,"utf8");
  run("ffmpeg",["-y","-f","concat","-safe","0","-i",list,"-c","copy",audio]);
  makeArt(art,spec.scene||"",spec.background||"");
  const ap=path.resolve(ass).replace(/\\/g,"/").replace(/:/g,"\\:").replace(/'/g,"\\'");
  console.log("[RENDER] "+spec.id+" / "+lang+" (custom scene, motion, readable subtitles)");
  run("ffmpeg",["-y","-loop","1","-framerate","30","-i",art,"-i",audio,"-filter_complex","[0:v]scale=1120:1991,crop=1080:1920:x='(in_w-out_w)/2+10*sin(t*0.35)':y='(in_h-out_h)/2+8*cos(t*0.28)',subtitles='"+ap+"'[v];[1:a]adelay=1450|1450,apad=pad_dur=2.1[a]","-map","[v]","-map","[a]","-t",String(total),"-r","30","-c:v","libx264","-preset","veryfast","-crf","20","-pix_fmt","yuv420p","-c:a","aac","-b:a","160k","-movflags","+faststart",video],true);
  console.log("[SAVED] "+video+" ("+total.toFixed(1)+"s)");
 }
}
