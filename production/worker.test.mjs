import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
const here=dirname(fileURLToPath(import.meta.url));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
test('authorized capture, timed queue, manual stop, render, metadata, hold and restart', {timeout:120000}, async()=>{
  const root=await mkdtemp(join(tmpdir(),'outlawz-production-test-'));
  const source=join(root,'owned-silent.wav');
  const video=join(root,'owned-test-pattern.mp4');
  // Deliberately no music or third-party feed: generated silence and test pattern.
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-t','2','-c:a','pcm_s16le',source]);
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=320x180:rate=15','-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-t','1','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',video]);
  const portServer=createServer();portServer.listen(0,'127.0.0.1');await once(portServer,'listening');const port=portServer.address().port;await new Promise(r=>portServer.close(r));
  const base='http://127.0.0.1:'+port;let proc,csrf;
  async function start(){
    proc=spawn(process.execPath,[join(here,'worker.mjs')],{env:{...process.env,OUTLAWZ_PORT:String(port),OUTLAWZ_OUTPUT:join(root,'output'),YOUTUBE_ACCESS_TOKEN:'',OUTLAWZ_OPEN:'0'},stdio:['ignore','pipe','pipe']});
    let text='';proc.stdout.on('data',d=>text+=d);proc.stderr.on('data',d=>text+=d);
    for(let k=0;k<100;k++){try{const r=await fetch(base);const html=await r.text();csrf=html.match(/const csrf='([a-f0-9]+)'/)[1];return}catch{await wait(100)}}
    throw Error(text||'Worker did not start');
  }
  async function stop(){if(proc&&proc.exitCode===null&&proc.signalCode===null){const exited=once(proc,'exit');proc.kill();await exited}}
  const fetchJob=async id=>(await (await fetch(base+'/api/jobs')).json()).jobs.find(x=>x.id===id);
  async function post(path,body,token=csrf){const r=await fetch(base+path,{method:'POST',headers:{'content-type':'application/json','x-outlawz-token':token},body:JSON.stringify(body)});return {status:r.status,body:await r.json()}}
  const input={source,duration:2,title:'Authorized test',artist:'Test author',station:'Local owned source',description:'No music',tags:'QA, Local',authorized:true};
  async function awaitStatus(id,statuses){for(let k=0;k<180;k++){const j=await fetchJob(id);if(statuses.includes(j.status))return j;await wait(200)}throw Error('Timed out: '+JSON.stringify(await fetchJob(id)))}
  try {
    await start();
    assert.equal((await post('/api/jobs',input,'bad')).status,403);
    assert.equal((await post('/api/jobs',{...input,authorized:false})).status,400);
    // Browser file import path is supported and no source fetch is required.
    const importRes=await fetch(base+'/api/import',{method:'POST',headers:{'x-outlawz-token':csrf,'content-type':'application/octet-stream'},body:await readFile(source)});
    assert.equal(importRes.status,201);
    const imported=(await importRes.json()).path;
    const manual=(await post('/api/jobs',{...input,source:imported})).body;
    const first=await awaitStatus(manual.id,['ready','failed']);assert.equal(first.status,'ready',first.error);
    assert.ok(first.videoSeconds>=1.9&&first.videoSeconds<=2.2);
    const final=join(root,'output',manual.id,'video.mp4');
    const ff=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',final]));
    assert.ok(ff.streams.some(x=>x.codec_name==='h264'&&x.width===1920&&x.height===1080));
    assert.ok(ff.streams.some(x=>x.codec_name==='aac'));
    const files=['video.mp4','cover.jpg','metadata.json','caption.txt'];
    for(const f of files){const r=await fetch(base+'/api/jobs/'+manual.id+'/'+f);assert.equal(r.status,200);assert.ok((await r.arrayBuffer()).byteLength>0)}
    const meta=JSON.parse(await readFile(join(root,'output',manual.id,'metadata.json'),'utf8'));assert.equal(meta.title,input.title);assert.equal(meta.visibility,'private');assert.deepEqual(meta.tags,['QA','Local']);
    const sample=await fetch(base+'/api/jobs/'+manual.id+'/video.mp4',{headers:{range:'bytes=0-99'}});assert.equal(sample.status,206);assert.equal((await sample.arrayBuffer()).byteLength,100);
    assert.equal((await post('/api/jobs/'+manual.id+'/youtube',{confirmPrivate:true})).status,400);
    assert.equal((await fetchJob(manual.id)).status,'ready','Missing token must not claim uploaded');
    // Schedule future input and render a supplied video (not just an audio visualizer).
    const when = Date.now()+1800;
    const timed=(await post('/api/jobs',{...input,source:video,title:'Timed supplied video',duration:1,startAt:new Date(when).toISOString(),repeatDaily:true})).body;
    assert.equal((await fetchJob(timed.id)).status,'queued');
    const second=await awaitStatus(timed.id,['ready','failed']);assert.equal(second.status,'ready',second.error);
    assert.ok(second.recordedAt>=when-50);
    const all=(await(await fetch(base+'/api/jobs')).json()).jobs;
    const next=all.find(x=>x.seriesId===timed.id&&x.id!==timed.id);
    assert.ok(next&&next.status==='queued'&&next.startAt>when+80000000);
    await post('/api/jobs/'+next.id+'/cancel',{});
    assert.equal((await fetchJob(next.id)).status,'cancelled');
    // A locally hosted, paced silent WAV simulates an authorized live feed.
    const bytes=await readFile(source);
    const header=Buffer.from(bytes); // extend actual length via repeated streamed raw data
    const feed=createServer((req,res)=>{res.writeHead(200,{'content-type':'audio/wav','content-length':bytes.length});let pos=0;const timer=setInterval(()=>{if(pos>=header.length){clearInterval(timer);res.end();return}const end=Math.min(header.length,pos+8192);res.write(header.subarray(pos,end));pos=end;},120);res.on('close',()=>clearInterval(timer));});
    feed.listen(0,'127.0.0.1');await once(feed,'listening');
    try{
      const live=(await post('/api/jobs',{...input,source:'http://127.0.0.1:'+feed.address().port+'/owned-silence',title:'Local owned feed',duration:10})).body;
      await awaitStatus(live.id,['recording']);await wait(1300);
      const stopped=await post('/api/jobs/'+live.id+'/stop',{});assert.equal(stopped.status,200);
      const result=await awaitStatus(live.id,['ready','failed']);assert.equal(result.status,'ready',result.error);assert.ok(result.captureNote);
    }finally{await new Promise(r=>feed.close(r))}
    // Deliberate invalid source fails, does not claim completion.
    const invalid=(await post('/api/jobs',{...input,source:join(root,'missing.wav')})).body;
    assert.equal((await awaitStatus(invalid.id,['failed'])).status,'failed');
    await stop();await start();
    assert.equal((await fetchJob(manual.id)).status,'ready');
    assert.equal((await fetchJob(timed.id)).status,'ready');
  }finally{await stop();await rm(root,{recursive:true,force:true})}
});

test('private YouTube upload sends actual MP4 bytes and records provider-confirmed ID (mock only)', {timeout:90000}, async()=>{
  const root=await mkdtemp(join(tmpdir(),'outlawz-upload-test-'));
  const source=join(root,'silence.wav');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','anullsrc=r=44100:cl=mono','-t','1','-c:a','pcm_s16le',source]);
  // Intercept provider endpoints in the isolated child process. No external requests/auth.
  const {writeFile}=await import('node:fs/promises');
  const mock=join(root,'mock.mjs');
  await writeFile(mock,`
    import assert from 'node:assert/strict';
    const real=globalThis.fetch;
    globalThis.fetch=async (url,options={})=>{
      const u=String(url);
      if(!u.startsWith('https://www.googleapis.com/'))return real(url,options);
      assert.equal(options.headers.authorization,'Bearer mock-token');
      if(u.includes('uploadType=resumable')){
        assert.equal(JSON.parse(options.body).status.privacyStatus,'private');
        return new Response(null,{status:200,headers:{location:'https://www.googleapis.com/upload/mock-session'}});
      }
      if(u.endsWith('/mock-session')){
        assert.equal(options.method,'PUT');
        let length=0;let first;
        for await(const piece of options.body){if(!first)first=Buffer.from(piece);length+=piece.byteLength}
        assert.equal(length,Number(options.headers['content-length']));
        assert.ok(length>1000);
        assert.equal(first.toString('ascii',4,8),'ftyp');
        return Response.json({id:'mock-video-id',status:{privacyStatus:'private'}});
      }
      if(u.includes('thumbnails/set')){
        assert.ok(options.body.length>100);
        return Response.json({kind:'youtube#thumbnailSetResponse'});
      }
      throw Error('Unexpected provider route');
    };
  `);
  const portServer=createServer();portServer.listen(0,'127.0.0.1');await once(portServer,'listening');const port=portServer.address().port;await new Promise(r=>portServer.close(r));
  const base='http://127.0.0.1:'+port;
  const proc=spawn(process.execPath,['--import',pathToFileURL(mock).href,join(here,'worker.mjs')],{env:{...process.env,OUTLAWZ_PORT:String(port),OUTLAWZ_OUTPUT:join(root,'output'),YOUTUBE_ACCESS_TOKEN:'mock-token',OUTLAWZ_OPEN:'0'},stdio:['ignore','pipe','pipe']});
  let csrf;let logs='';proc.stderr.on('data',d=>logs+=d);
  try{
    for(let i=0;i<100;i++){try{csrf=(await(await fetch(base)).text()).match(/const csrf='([a-f0-9]+)'/)[1];break}catch{await wait(100)}}
    assert.ok(csrf,logs);
    const r=await fetch(base+'/api/jobs',{method:'POST',headers:{'content-type':'application/json','x-outlawz-token':csrf},body:JSON.stringify({source,duration:1,title:'Owned silent QA',authorized:true,after:'youtube-private',confirmAutoUpload:true})});
    assert.equal(r.status,201);const id=(await r.json()).id;let j;
    for(let i=0;i<180;i++){j=(await(await fetch(base+'/api/jobs')).json()).jobs.find(x=>x.id===id);if(['uploaded','upload-review','failed'].includes(j.status))break;await wait(200)}
    assert.equal(j.status,'uploaded',j.error||logs);assert.equal(j.youtubeId,'mock-video-id');assert.equal(j.youtubePrivacy,'private');assert.equal(j.thumbWarning,null);
  }finally{if(proc.exitCode===null&&proc.signalCode===null){const exited=once(proc,'exit');proc.kill();await exited}await rm(root,{recursive:true,force:true})}
});
