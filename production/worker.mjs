import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { randomUUID, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, stat, readdir, unlink } from 'node:fs/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { resolve, join, dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(process.env.OUTLAWZ_OUTPUT || join(HERE, '..', 'radio-output'));
const PORT = Number(process.env.OUTLAWZ_PORT || 8787);
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const FFPROBE = process.env.FFPROBE_PATH || 'ffprobe';
const DEFAULT_COVER = resolve(HERE, '../public/assets/outlawz/outlawz-cosmic-gold.jpg');
const jobs = new Map();
let active = null;
const token = randomBytes(24).toString('hex');
const safeId = id => /^[a-f0-9-]{36}$/.test(id);
const dir = id => { if (!safeId(id)) throw Error('Invalid job ID'); return join(ROOT, id); };
const manifest = id => join(dir(id), 'job.json');
const limitText = (v, max) => String(v ?? '').trim().slice(0,max);
const now = () => Date.now();
const states = new Set(['queued','recording','rendering','ready','failed','interrupted','uploading','uploaded','upload-review','cancelled']);
const publicJob = ({source, cover, ...j}) => ({...j, sourceLabel: j.sourceName || (/^https?:/.test(source || '') ? new URL(source).hostname : (source || '').split(/[\\/]/).pop()), hasCover: Boolean(cover)});

async function persist(j, patch={}) {
  Object.assign(j, patch, {updatedAt: now()});
  const temp=manifest(j.id)+'.tmp';
  await writeFile(temp, JSON.stringify(j,null,2)); await rename(temp,manifest(j.id));
}
function validateInput(body) {
  if (body.authorized !== true) throw Error('Confirm you own the source or have permission to record and publish it.');
  const source = limitText(body.source, 2048);
  if (!source) throw Error('Choose your authorized source file or feed.');
  const isUrl = /^https?:\/\//i.test(source);
  if (isUrl) { const u = new URL(source); if (u.username || u.password) throw Error('Do not put passwords in feed URLs.'); }
  else if (!isAbsolute(source)) throw Error('Use a full local file path or an authorized HTTP(S) feed.');
  const duration = Number(body.duration);
  if (!Number.isInteger(duration) || duration<1 || duration>14400) throw Error('Duration must be 1–14400 seconds.');
  const startAt = body.startAt ? Date.parse(body.startAt) : now();
  if (!Number.isFinite(startAt)) throw Error('Invalid schedule time.');
  const title = limitText(body.title,100); if(!title) throw Error('Title is required.');
  const cover = limitText(body.cover,2048);
  if(cover && !isAbsolute(cover)) throw Error('Cover must be a local image path.');
  return {source, sourceName:limitText(body.sourceName,255), cover, duration, startAt, title, artist:limitText(body.artist,120), station:limitText(body.station,120), description:limitText(body.description,5000), tags:limitText(body.tags,500).split(',').map(x=>x.trim().replace(/^#/, '')).filter(Boolean).slice(0,30), authorized:true, after:body.after==='youtube-private'&&body.confirmAutoUpload===true?'youtube-private':'hold', repeatDaily:body.repeatDaily===true && !!body.startAt};
}
function run(cmd,args,{capture=false,onProcess}={}) {
  return new Promise((ok,fail)=>{
    const p=spawn(cmd,args,{windowsHide:true,stdio:['pipe',capture?'pipe':'ignore','pipe']});
    let error='',out=''; p.stderr.on('data',d=>{error=(error+d).slice(-1800)});
    if(capture)p.stdout.on('data',d=>out=(out+d).slice(-100000));
    p.on('error',fail); p.on('close',(code,signal)=>code===0?ok(out):fail(Error(`${cmd} failed (${signal||code}): ${error.replace(/https?:\/\/\S+/g,'[feed]').trim()}`)));
    onProcess?.(p);
  });
}
async function probe(file) {
  const result=JSON.parse(await run(FFPROBE,['-v','error','-show_streams','-show_format','-of','json',file],{capture:true}));
  const duration=Number(result.format?.duration);
  if(!Number.isFinite(duration)||duration<0.1)throw Error('Recording has no playable duration.');
  return {duration, streams:result.streams||[]};
}
const ff=(args, opts)=>run(FFMPEG,['-hide_banner','-loglevel','error','-y',...args],opts);
async function record(j) {
  const d=dir(j.id), raw=join(d,'capture.mkv');
  await persist(j,{status:'recording',recordedAt:now(),error:null});
  const remote=/^https?:\/\//i.test(j.source);
  if(!remote && !(await stat(j.source)).isFile()) throw Error('Source file is missing.');
  const input=remote ? ['-rw_timeout','15000000','-protocol_whitelist','http,https,tcp,tls,crypto,httpproxy','-i',j.source] : ['-i',j.source];
  await ff([...input,'-t',String(j.duration),'-map','0:V:0?','-map','0:a:0?','-c:v','copy','-c:a','aac','-b:a','192k',raw], {onProcess:p=>{active.process=p;active.phase='recording'}});
  const info=await probe(raw);
  if(!info.streams.some(s=>s.codec_type==='audio'||s.codec_type==='video'))throw Error('No audio or video stream captured.');
  await persist(j,{capturedSeconds:info.duration,rawBytes:(await stat(raw)).size, captureNote:info.duration<j.duration-1.1?'Capture ended early or was stopped manually; review the actual duration.':null});
}
async function render(j) {
  const d=dir(j.id), raw=join(d,'capture.mkv'), draft=join(d,'render.tmp.mp4'), final=join(d,'video.mp4'), cover=join(d,'cover.jpg');
  const info=await probe(raw);
  const sourceCover=j.cover || DEFAULT_COVER;
  // Use an existing supplied emblem or an explicit local cover, never external artwork.
  await ff(['-i',sourceCover,'-vf','scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=0x111827','-frames:v','1','-q:v','3',cover]);
  await persist(j,{status:'rendering',error:null});
  const hasVideo=info.streams.some(s=>s.codec_type==='video'&&!s.disposition?.attached_pic);
  const hasAudio=info.streams.some(s=>s.codec_type==='audio');
  let args;
  if(hasVideo) {
    args=['-i',raw,'-map','0:v:0','-map','0:a:0?','-vf','scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x111827,fps=30'];
  } else if(hasAudio) {
    args=['-i',raw,'-loop','1','-i',cover,'-filter_complex','[1:v]scale=1920:1080[bg];[0:a]showwaves=s=1800x130:mode=line:rate=30:colors=0xffaa33,format=rgba[w];[bg][w]overlay=60:930:shortest=1[v]','-map','[v]','-map','0:a:0','-t',String(info.duration)];
  } else throw Error('No playable video/audio found.');
  await ff([...args,'-c:v','libx264','-preset','veryfast','-crf','22','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart','-metadata',`title=${j.title}`,'-metadata',`artist=${j.artist}`,'-metadata',`comment=${j.description}`,'-metadata',`genre=${j.tags.join(', ')}`,draft],{onProcess:p=>{active.process=p;active.phase='rendering'}});
  const check=await probe(draft);
  if(!check.streams.some(s=>s.codec_type==='video'&&s.codec_name==='h264'&&s.width===1920&&s.height===1080))throw Error('Rendered video did not pass 1080p H.264 verification.');
  if(hasAudio&&!check.streams.some(s=>s.codec_type==='audio'&&s.codec_name==='aac'))throw Error('Rendered audio is missing.');
  if(Math.abs(check.duration-info.duration)>1.1)throw Error('Output duration does not match capture.');
  await rename(draft,final);
  const meta={title:j.title,artist:j.artist,station:j.station,description:j.description,tags:j.tags,visibility:'private',durationSeconds:check.duration,format:'MP4 / H.264 1080p / AAC when present',rightsConfirmed:j.authorized,video:'video.mp4',cover:'cover.jpg',recordedAt:new Date(j.recordedAt||now()).toISOString()};
  await writeFile(join(d,'metadata.json'),JSON.stringify(meta,null,2));
  await writeFile(join(d,'caption.txt'),`${j.title}\n${j.description}\n${j.tags.map(t=>'#'+t.replace(/\s+/g,'')).join(' ')}\n`);
  await persist(j,{status:'ready',videoSeconds:check.duration,videoBytes:(await stat(final)).size,completedAt:now()});
}
async function execute(j, retry=false) {
  if(active)return; active={jobId:j.id,phase:'starting',process:null};
  try { if(!retry)await record(j); await render(j); }
  catch(e){await persist(j,{status:'failed',error:String(e.message||e).slice(0,2000)});}
  finally{active=null;}
  if(j.status==='ready' && j.after==='youtube-private') {
    if(process.env.YOUTUBE_ACCESS_TOKEN?.trim()) await uploadYoutube(j);
    else await persist(j,{captureNote:'YouTube is not connected; video is held in Ready.'});
  }
}
async function uploadYoutube(j) {
  if(active)throw Error('Worker is busy.'); if(j.status!=='ready')throw Error('Only a ready job can be uploaded.');
  const access=process.env.YOUTUBE_ACCESS_TOKEN?.trim(); if(!access)throw Error('YouTube not connected. Your video stays ready.');
  const d=dir(j.id), file=join(d,'video.mp4'), size=(await stat(file)).size;
  active={jobId:j.id,phase:'uploading',process:null};
  let uploadedId, mediaStarted=false;
  try {
    await persist(j,{status:'uploading',error:null});
    const auth={authorization:`Bearer ${access}`};
    const initial=await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',{method:'POST',redirect:'error',headers:{...auth,'content-type':'application/json','x-upload-content-type':'video/mp4','x-upload-content-length':String(size)},body:JSON.stringify({snippet:{title:j.title,description:j.description,tags:j.tags,categoryId:'22'},status:{privacyStatus:'private'}}),signal:AbortSignal.timeout(30000)});
    if(!initial.ok)throw Error(`YouTube upload session rejected: HTTP ${initial.status}`);
    const location=initial.headers.get('location'); const target=new URL(location||'invalid');
    if(target.protocol!=='https:'||!['www.googleapis.com','youtube.googleapis.com'].includes(target.hostname))throw Error('Unexpected upload session host.');
    mediaStarted=true;
    const result=await fetch(target,{method:'PUT',redirect:'error',headers:{...auth,'content-type':'video/mp4','content-length':String(size)},body:Readable.toWeb(createReadStream(file)),duplex:'half',signal:AbortSignal.timeout(3600000)});
    if(!result.ok)throw Error(`YouTube media upload did not confirm: HTTP ${result.status}. Check channel before retrying.`);
    const published=await result.json(); if(!published.id)throw Error('YouTube did not return a video ID. Check channel before retrying.');
    uploadedId=published.id;
    const privacy=published.status?.privacyStatus;
    if(privacy!=='private'){
      await persist(j,{status:'upload-review',youtubeId:uploadedId,youtubePrivacy:privacy||'unverified',error:'YouTube returned a video ID but private visibility was not confirmed. Review the channel before any further action.'});
      return;
    }
    await persist(j,{status:'uploaded',youtubeId:uploadedId,youtubePrivacy:privacy});
    let thumbnailWarning=null;
    try { const image=await readFile(join(d,'cover.jpg')); const thumb=await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(uploadedId)}`,{method:'POST',redirect:'error',headers:{...auth,'content-type':'image/jpeg'},body:image,signal:AbortSignal.timeout(30000)});if(!thumb.ok)thumbnailWarning=`Thumbnail not accepted: HTTP ${thumb.status}`; }
    catch{thumbnailWarning='Video uploaded; thumbnail still needs review.';}
    await persist(j,{thumbWarning:thumbnailWarning});
  }catch(e){await persist(j,{status:uploadedId?'uploaded':mediaStarted?'upload-review':'ready',error:String(e.message||e)});}
  finally{active=null;}
}
async function initialize() {
  await mkdir(ROOT,{recursive:true}); await mkdir(join(ROOT,'inbox'),{recursive:true});
  for(const name of await readdir(ROOT)){if(!safeId(name))continue;try{const j=JSON.parse(await readFile(manifest(name),'utf8'));if(j.id!==name||!states.has(j.status))continue;jobs.set(name,j);if(['recording','rendering','uploading'].includes(j.status))await persist(j,{status:j.status==='uploading'?'upload-review':'interrupted',error:'Worker restarted. Existing capture preserved; review before retrying.'});}catch(e){console.error('Cannot restore job',name,e.message);}}
}
let checking=false;
async function scheduleNext(j) {
  if(!j.repeatDaily)return;
  const next=new Date(j.startAt);
  do{next.setDate(next.getDate()+1);}while(next.getTime()<=now());
  const series=j.seriesId||j.id;
  if([...jobs.values()].some(x=>x.seriesId===series&&x.startAt===next.getTime()))return;
  const successor={id:randomUUID(),source:j.source,sourceName:j.sourceName,cover:j.cover,duration:j.duration,title:j.title,artist:j.artist,station:j.station,description:j.description,tags:j.tags,authorized:j.authorized,after:j.after,repeatDaily:true,seriesId:series,startAt:next.getTime(),status:'queued',createdAt:now(),updatedAt:now()};
  await mkdir(dir(successor.id));await persist(successor);jobs.set(successor.id,successor);
}
async function tick(){
  if(active||checking)return;checking=true;
  try{
    const due=[...jobs.values()].filter(j=>j.status==='queued'&&j.startAt<=now()).sort((a,b)=>a.startAt-b.startAt)[0];
    if(due){
      await scheduleNext(due);
      if(now()-due.startAt>120000)await persist(due,{status:'interrupted',error:'Missed scheduled start; review and create a new run.'});
      else void execute(due);
    }
  }finally{checking=false;}
}
const json=(res,status,data)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(data));};
async function readBody(req){let data='';for await(const c of req){data+=c;if(data.length>32000)throw Error('Request too large');}return JSON.parse(data||'{}');}
await initialize();
const server=createServer(async(req,res)=>{
  try {
    if(!['127.0.0.1','localhost','[::1]'].includes((req.headers.host||'').split(':')[0]))return json(res,403,{error:'Local access only'});
    const path=new URL(req.url,'http://127.0.0.1').pathname;
    if(req.method==='GET'&&path==='/'){res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','content-security-policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; frame-ancestors 'none'"});return res.end((await readFile(join(HERE,'index.html'),'utf8')).replace('__TOKEN__',token));}
    if(req.method==='GET'&&path==='/api/jobs')return json(res,200,{jobs:[...jobs.values()].sort((a,b)=>b.createdAt-a.createdAt).map(publicJob),youtubeConnected:!!process.env.YOUTUBE_ACCESS_TOKEN,active:active?.jobId||null});
    if(req.method==='POST'&&req.headers['x-outlawz-token']!==token)return json(res,403,{error:'Refresh the local worker page.'});
    if(req.method==='POST'&&path==='/api/import'){
      const max=2*1024*1024*1024, size=Number(req.headers['content-length']);
      if(!Number.isFinite(size)||size<1||size>max)throw Error('Choose a nonempty media file under 2 GB.');
      const target=join(ROOT,'inbox',randomUUID());
      let received=0;
      try{await pipeline(req,new Transform({transform(chunk,enc,cb){received+=chunk.length;if(received>max)return cb(Error('File too large'));cb(null,chunk);}}),createWriteStream(target,{flags:'wx'}));
        if(received!==size)throw Error('Incomplete file transfer.');
      }catch(e){await unlink(target).catch(()=>{});throw e;}
      return json(res,201,{path:target});
    }
    if(req.method==='POST'&&path==='/api/jobs'){
      const body=validateInput(await readBody(req)); const j={...body,id:randomUUID(),status:'queued',createdAt:now(),updatedAt:now()}; if(j.repeatDaily)j.seriesId=j.id;
      await mkdir(dir(j.id)); await persist(j); jobs.set(j.id,j); void tick();return json(res,201,publicJob(j));
    }
    const match=path.match(/^\/api\/jobs\/([a-f0-9-]{36})\/(stop|cancel|retry-render|youtube|video\.mp4|cover\.jpg|caption\.txt|metadata\.json)$/);
    if(match){const [,id,action]=match,j=jobs.get(id);if(!j)return json(res,404,{error:'Job not found'});
      if(req.method==='POST'){
        if(action==='stop'&&active?.jobId===id&&active.phase==='recording'&&active.process){active.process.stdin.write('q\n');return json(res,200,{ok:true});}
        if(action==='cancel'&&j.status==='queued'){await persist(j,{status:'cancelled'});return json(res,200,{ok:true});}
        if(action==='retry-render'&&['failed','interrupted'].includes(j.status)&&!active){await stat(join(dir(id),'capture.mkv'));void execute(j,true);return json(res,202,{ok:true});}
        if(action==='youtube'){if((await readBody(req)).confirmPrivate!==true)throw Error('Confirm private upload.');if(active)throw Error('Worker is busy.');if(j.status!=='ready'||!process.env.YOUTUBE_ACCESS_TOKEN)throw Error('Job is not ready or YouTube is not connected.');void uploadYoutube(j);return json(res,202,{ok:true});}
        return json(res,409,{error:'Action not available in current status'});
      }
      if(req.method==='GET'&&['video.mp4','cover.jpg','caption.txt','metadata.json'].includes(action)&&['ready','uploaded','upload-review','uploading'].includes(j.status)){
        const f=join(dir(id),action), size=(await stat(f)).size;const type={'video.mp4':'video/mp4','cover.jpg':'image/jpeg','caption.txt':'text/plain','metadata.json':'application/json'}[action];
        const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);if(range){const start=Number(range[1]),end=range[2]?Math.min(size-1,Number(range[2])):size-1;if(start>end||start>=size){res.writeHead(416,{'content-range':`bytes */${size}`});return res.end();}res.writeHead(206,{'content-type':type,'content-range':`bytes ${start}-${end}/${size}`,'content-length':end-start+1,'accept-ranges':'bytes'});return createReadStream(f,{start,end}).pipe(res);}
        res.writeHead(200,{'content-type':type,'content-length':size,'accept-ranges':'bytes','content-disposition':`inline; filename="${action}"`});return createReadStream(f).pipe(res);
      }
    }
    json(res,404,{error:'Not found'});
  }catch(e){json(res,400,{error:String(e.message||e)});}
});
server.listen(PORT,'127.0.0.1',()=>{
  const url=`http://127.0.0.1:${PORT}/`;
  console.log(`OutLawZ Production Worker: ${url} | Output ${ROOT}`);
  if(process.platform==='win32' && process.env.OUTLAWZ_OPEN==='1')spawn('cmd.exe',['/d','/c','start','',url],{windowsHide:true,stdio:'ignore'}).unref();
});
setInterval(()=>void tick().catch(console.error),1000);void tick();
