// Vocal Studio – Bedienung, Audio-Weg, Songs, Karaoke, Aufnahme
{
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const NAMES=['C','Cis','D','Dis','E','F','Fis','G','Gis','A','B','H'];
const KEYN=['C','Cis/Des','D','Dis/Es','E','F','Fis/Ges','G','Gis/As','A','B','H'];
const SCALES={'Dur':[0,2,4,5,7,9,11],'Moll':[0,2,3,5,7,8,10],'Moll harmonisch':[0,2,3,5,7,8,11],'Pentatonik Dur':[0,2,4,7,9],'Pentatonik Moll':[0,3,5,7,10],'Chromatisch':[0,1,2,3,4,5,6,7,8,9,10,11]};
const SL=[
 {id:'inGain',g:'sig',l:'Eingangsverstärkung',min:-12,max:24,st:1,d:0,f:v=>(v>0?'+':'')+v+' dB'},
 {id:'gate',g:'sig',l:'Rauschsperre',min:-90,max:-30,st:1,d:-90,f:v=>v<=-90?'aus':v+' dB'},
 {id:'strength',g:'pro',l:'Tonkorrektur',min:0,max:100,st:1,d:85,f:v=>v+' %'},
 {id:'speed',g:'pro',l:'Geschwindigkeit',min:0,max:300,st:5,d:35,f:v=>v==0?'sofort':v+' ms'},
 {id:'transpose',g:'pro',l:'Transponieren',min:-12,max:12,st:1,d:0,f:v=>(v>0?'+':'')+v+' Halbtöne'},
 {id:'warmth',g:'pro',l:'Wärme',min:0,max:100,st:1,d:40,f:v=>v+' %'},
 {id:'rough',g:'pro',l:'Rauheit',min:0,max:100,st:1,d:5,f:v=>v+' %'},
 {id:'presence',g:'pro',l:'Präsenz',min:0,max:100,st:1,d:40,f:v=>v+' %'},
 {id:'comp',g:'pro',l:'Kompression',min:0,max:100,st:1,d:50,f:v=>v+' %'},
 {id:'reverb',g:'pro',l:'Raumklang',min:0,max:100,st:1,d:20,f:v=>v+' %'},
 {id:'outGain',g:'pro',l:'Ausgangspegel',min:-24,max:6,st:1,d:0,f:v=>(v>0?'+':'')+v+' dB'},
 {id:'backVol',g:'song',l:'Playback-Lautstärke',min:0,max:100,st:1,d:80,f:v=>v+' %'},
 {id:'guideVol',g:'song',l:'Führungston',min:0,max:100,st:1,d:35,f:v=>v+' %'},
 {id:'syncOff',g:'song',l:'Timing-Versatz',min:-400,max:400,st:10,d:0,f:v=>(v>0?'+':'')+v+' ms'}
];
const PRE={
 'Karaoke':{strength:100,speed:10,warmth:40,rough:0,presence:40,comp:55,reverb:25},
 'Natürlich':{strength:55,speed:120,warmth:35,rough:0,presence:25,comp:35,reverb:15},
 'Deutschpop':{strength:85,speed:35,warmth:40,rough:5,presence:40,comp:50,reverb:20},
 'Hard-Tune':{strength:100,speed:0,warmth:30,rough:10,presence:50,comp:60,reverb:12},
 'Rap':{strength:25,speed:150,warmth:45,rough:12,presence:45,comp:65,reverb:8}
};
const KEY_STORE='vocalstudio.v1';
const FMIN={low:75,mid:105,high:150};
const heardOff=()=>((S.syncOff||0)+(S.btComp||0))/1000;
let S={key:2,scale:'Dur',chan:'0',monOn:true,strOn:false,corrOn:true,inDev:'',monDev:'',strDev:'',preset:'Deutschpop',song:'',melOn:true,guideOn:false,backOut:true,range:'mid',monSrc:'corr',speaker:false,tabCap:true,btComp:0,fbOn:true};
SL.forEach(s=>S[s.id]=s.d);
try{const j=JSON.parse(localStorage.getItem(KEY_STORE)||'null');if(j)S=Object.assign(S,j);}catch(e){}
const save=()=>{try{localStorage.setItem(KEY_STORE,JSON.stringify(S));}catch(e){}};

const canSink=!!(window.AudioContext&&'setSinkId' in AudioContext.prototype)||('setSinkId' in HTMLMediaElement.prototype);
const isIOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
if(!canSink||isIOS){
  document.querySelectorAll('.pc').forEach(e=>e.hidden=true);
  document.querySelectorAll('.mob').forEach(e=>e.hidden=false);
  S.strOn=false;
}
let wake=null;
async function keepAwake(on){
  try{
    if(on&&navigator.wakeLock&&!wake){wake=await navigator.wakeLock.request('screen');wake.addEventListener('release',()=>wake=null);}
    if(!on&&wake){await wake.release();wake=null;}
  }catch(e){}
}
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible'&&ctx){
    if(ctx.state!=='running')ctx.resume().catch(()=>{});
    keepAwake(true);
  }
});
let ctx=null,N={},stream=null,audioEl=null,rec=null,recStart=0,send=()=>{},last=null,kd=null,takeNo=0,lastCurve=-1,play={on:false,pos:0,startCtx:0},back={id:null,buf:null,src:null},melSent=null,melOct=0;
const pts=[];let center=57;

/* ---------- UI aufbauen ---------- */
const slHTML=s=>`<div class="sl"><div class="slh"><label for="${s.id}">${s.l}</label><b id="v_${s.id}"></b></div><input type="range" id="${s.id}" min="${s.min}" max="${s.max}" step="${s.st}"></div>`;
$('sigSliders').innerHTML=SL.filter(s=>s.g==='sig').map(slHTML).join('');
$('proSliders').innerHTML=SL.filter(s=>s.g==='pro').map(slHTML).join('');
$('songSliders').innerHTML=SL.filter(s=>s.g==='song').map(slHTML).join('');
$('presets').innerHTML=Object.keys(PRE).map(k=>`<button data-p="${k}">${k}</button>`).join('');
$('key').innerHTML=KEYN.map((k,i)=>`<option value="${i}">${k}</option>`).join('');
$('scale').innerHTML=Object.keys(SCALES).map(k=>`<option>${k}</option>`).join('');

function paintSlider(s){
  const el=$(s.id),v=+S[s.id];
  el.value=v;el.style.setProperty('--p',((v-s.min)/(s.max-s.min)*100)+'%');
  $('v_'+s.id).textContent=s.f(v);
}
function paintAll(){
  SL.forEach(paintSlider);
  $('key').value=S.key;$('scale').value=S.scale;$('chan').value=S.chan;$('range').value=S.range;$('monSrc').value=S.monSrc;
  $('monOn').checked=S.monOn;$('strOn').checked=S.strOn;$('corrOn').checked=S.corrOn;
  $('speaker').checked=!!S.speaker;$('fbOn').checked=S.fbOn!==false;$('tabCap').checked=!!S.tabCap;$('melOn').checked=S.melOn;$('guideOn').checked=S.guideOn;$('backOut').checked=S.backOut;
  document.querySelectorAll('#presets button').forEach(b=>b.classList.toggle('on',b.dataset.p===S.preset));
}
paintAll();

SL.forEach(s=>$(s.id).addEventListener('input',e=>{
  S[s.id]=+e.target.value;
  if(s.g==='pro'&&s.id in PRE['Natürlich']){S.preset='';document.querySelectorAll('#presets button').forEach(b=>b.classList.remove('on'));}
  paintSlider(s);apply();save();
}));
$('presets').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  Object.assign(S,PRE[b.dataset.p]);S.preset=b.dataset.p;paintAll();apply();save();
});
$('key').addEventListener('change',e=>{S.key=+e.target.value;apply();save();});
$('scale').addEventListener('change',e=>{S.scale=e.target.value;apply();save();});
$('chan').addEventListener('change',e=>{S.chan=e.target.value;apply();save();});
$('speaker').addEventListener('change',async e=>{S.speaker=e.target.checked;save();if(ctx){try{await openMic();}catch(err){msg('Mikrofon konnte nicht neu geöffnet werden: '+err.message);}}});
$('monSrc').addEventListener('change',e=>{S.monSrc=e.target.value;apply();save();});
$('range').addEventListener('change',async e=>{S.range=e.target.value;save();if(ctx){stop();await start();}});
$('corrOn').addEventListener('change',e=>{S.corrOn=e.target.checked;apply();save();});
$('monOn').addEventListener('change',e=>{S.monOn=e.target.checked;apply();save();});
$('strOn').addEventListener('change',e=>{S.strOn=e.target.checked;save();streamOut();});
$('inDev').addEventListener('change',async e=>{S.inDev=e.target.value;save();if(ctx){try{await openMic();}catch(err){msg('Mikrofon konnte nicht geöffnet werden: '+err.message);}}});
$('monDev').addEventListener('change',async e=>{S.monDev=e.target.value;save();await setMonitorDevice();});
$('strDev').addEventListener('change',e=>{S.strDev=e.target.value;save();streamOut();});

function msg(t){$('msg').textContent=t||'';}
function setStatus(t,c){const s=$('status');s.textContent=t;s.className=c||'';}

/* ---------- Audio ---------- */
const dbToGain=x=>Math.pow(10,x/20);
function allowedArr(){const a=new Array(12).fill(false);SCALES[S.scale].forEach(i=>a[(i+S.key)%12]=true);return a;}
function curve(k){const n=2048,c=new Float32Array(n),t=Math.tanh(k);for(let i=0;i<n;i++){const x=i/(n-1)*2-1;c[i]=Math.tanh(k*x)/t;}return c;}
function makeIR(sec){
  const sr=ctx.sampleRate,len=Math.floor(sr*sec),pre=Math.floor(sr*0.018),b=ctx.createBuffer(2,len,sr);
  for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=pre;i<len;i++){const t=(i-pre)/sr;d[i]=(Math.random()*2-1)*Math.exp(-t*3.2)*Math.pow(1-i/len,1.5)*0.5;}}
  return b;
}
function sp(p,v){if(ctx)p.setTargetAtTime(v,ctx.currentTime,0.03);}

function apply(){
  if(yt.ready)try{yt.player.setVolume(S.backVol);}catch(e){}
  if(!ctx)return;
  sp(N.inG.gain,dbToGain(S.inGain));
  sp(N.warm.gain,S.warmth*0.09);
  sp(N.pres.gain,S.presence*0.08);
  const r=S.rough/100;
  if(lastCurve!==S.rough){N.shaper.curve=curve(1+r*14);lastCurve=S.rough;}
  sp(N.dry.gain,1-r*0.5);sp(N.wetS.gain,r*0.9);
  const c=S.comp/100;
  sp(N.comp.threshold,-c*40);sp(N.comp.ratio,1+c*7);sp(N.make.gain,dbToGain(c*14));
  sp(N.wet.gain,S.reverb/100*0.8);
  sp(N.out.gain,dbToGain(S.outGain));
  sp(N.mon.gain,S.monOn&&S.monSrc!=='dry'?1:0);sp(N.monDry.gain,S.monOn&&S.monSrc==='dry'?1:0);
  sp(N.backG.gain,S.backVol/100);
  sendSong();
  send({strength:S.strength/100,speed:S.speed,transpose:S.transpose,gate:S.gate<=-90?-100:S.gate,bypass:!S.corrOn,chan:+S.chan,allowed:allowedArr()});
}

async function buildGraph(){
  N.inG=ctx.createGain();
  const core=PitchCore.toString();
  const wsrc=core+`
class VocalProc extends AudioWorkletProcessor{
  constructor(o){super();this.core=new PitchCore(sampleRate,o&&o.processorOptions&&o.processorOptions.fmin);this.buf=new Float32Array(128);
    this.core.post=m=>this.port.postMessage(m);this.port.onmessage=e=>this.core.set(e.data);this.core.now=()=>currentTime;}
  process(ins,outs){
    const o=outs[0][0];if(!o)return true;const n=o.length;
    if(this.buf.length!==n)this.buf=new Float32Array(n);
    const i=ins[0],b=this.buf;
    if(!i||!i.length)b.fill(0);
    else{const ch=this.core.chan,L=i[0],R=i[1]||i[0];
      if(ch===1)b.set(L);else if(ch===2)b.set(R);else for(let k=0;k<n;k++)b[k]=0.5*(L[k]+R[k]);}
    this.core.process(b,o,n);
    for(let c=1;c<outs[0].length;c++)outs[0][c].set(o);
    return true;}
}
registerProcessor('vocal-proc',VocalProc);`;
  try{
    const url=URL.createObjectURL(new Blob([wsrc],{type:'application/javascript'}));
    await ctx.audioWorklet.addModule(url);
    N.proc=new AudioWorkletNode(ctx,'vocal-proc',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],processorOptions:{fmin:FMIN[S.range]},channelCount:2,channelCountMode:'explicit',channelInterpretation:'speakers'});
    N.proc.port.onmessage=e=>onPitch(e.data);
    send=d=>N.proc.port.postMessage(d);
  }catch(err){
    // Fallback ohne AudioWorklet (etwas mehr Latenz)
    const core2=new PitchCore(ctx.sampleRate,FMIN[S.range]);core2.post=onPitch;const cx=ctx;core2.now=()=>cx.currentTime;
    const spn=ctx.createScriptProcessor(512,2,1);let buf=new Float32Array(512);
    spn.onaudioprocess=ev=>{
      const ib=ev.inputBuffer,L=ib.getChannelData(0),R=ib.numberOfChannels>1?ib.getChannelData(1):L,o=ev.outputBuffer.getChannelData(0),n=o.length,ch=core2.chan;
      if(buf.length!==n)buf=new Float32Array(n);
      for(let k=0;k<n;k++)buf[k]=ch===1?L[k]:ch===2?R[k]:0.5*(L[k]+R[k]);
      core2.process(buf,o,n);
    };
    N.proc=spn;send=d=>core2.set(d);
    N.fallback=true;
  }
  N.hp=ctx.createBiquadFilter();N.hp.type='highpass';N.hp.frequency.value=75;
  N.warm=ctx.createBiquadFilter();N.warm.type='lowshelf';N.warm.frequency.value=220;
  N.pres=ctx.createBiquadFilter();N.pres.type='peaking';N.pres.frequency.value=3500;N.pres.Q.value=0.8;
  N.dry=ctx.createGain();N.wetS=ctx.createGain();N.shaper=ctx.createWaveShaper();N.shaper.oversample='4x';
  N.sum=ctx.createGain();
  N.comp=ctx.createDynamicsCompressor();N.comp.knee.value=10;N.comp.attack.value=0.005;N.comp.release.value=0.12;
  N.make=ctx.createGain();
  N.revF=ctx.createBiquadFilter();N.revF.type='lowpass';N.revF.frequency.value=6000;
  N.conv=ctx.createConvolver();N.conv.buffer=makeIR(2.2);
  N.wet=ctx.createGain();
  N.out=ctx.createGain();
  N.anIn=ctx.createAnalyser();N.anIn.fftSize=1024;
  N.anOut=ctx.createAnalyser();N.anOut.fftSize=1024;
  N.mon=ctx.createGain();
  // Rückkopplungs-Schutz: 8 schmale Kerbfilter direkt hinter dem Mikrofon
  N.fbIn=ctx.createGain();N.inG.connect(N.fbIn);
  N.fbF=[];let fbLast=N.fbIn;
  for(let i=0;i<8;i++){const f=ctx.createBiquadFilter();f.type='peaking';f.frequency.value=1000;f.Q.value=30;f.gain.value=0;fbLast.connect(f);fbLast=f;N.fbF.push({f:f,on:false,hz:0,t:0});}
  N.fbOut=fbLast;
  N.fbAn=ctx.createAnalyser();N.fbAn.fftSize=4096;N.fbAn.smoothingTimeConstant=0;N.fbOut.connect(N.fbAn);
  fb.cand=-1;fb.cnt=0;fb.hits=[];
  N.monDry=ctx.createGain();N.monDry.gain.value=0;N.fbOut.connect(N.monDry);N.monDry.connect(ctx.destination);
  N.dest=ctx.createMediaStreamDestination();

  N.fbOut.connect(N.anIn);
  N.fbOut.connect(N.proc);
  N.proc.connect(N.hp);N.hp.connect(N.warm);N.warm.connect(N.pres);
  N.pres.connect(N.dry);N.pres.connect(N.shaper);N.shaper.connect(N.wetS);
  N.dry.connect(N.sum);N.wetS.connect(N.sum);
  N.sum.connect(N.comp);N.comp.connect(N.make);
  N.make.connect(N.out);
  N.make.connect(N.revF);N.revF.connect(N.conv);N.conv.connect(N.wet);N.wet.connect(N.out);
  N.lim=ctx.createDynamicsCompressor();N.lim.threshold.value=-2;N.lim.knee.value=0;N.lim.ratio.value=20;N.lim.attack.value=0.002;N.lim.release.value=0.1;
  N.out.connect(N.lim);
  N.clip=ctx.createWaveShaper();{const n=4096,c=new Float32Array(n);for(let i=0;i<n;i++){const x=i/(n-1)*2-1,ax=Math.abs(x);c[i]=Math.sign(x)*(ax<=0.65?ax:0.65+0.24*Math.tanh((ax-0.65)/0.24));}N.clip.curve=c;}
  N.lim.connect(N.clip);
  N.clip.connect(N.anOut);
  N.clip.connect(N.mon);N.mon.connect(ctx.destination);
  // Endstufe für Stream und Aufnahme: Stimme + Begleitung gemeinsam begrenzt
  N.mixC=ctx.createDynamicsCompressor();N.mixC.threshold.value=-3;N.mixC.knee.value=0;N.mixC.ratio.value=20;N.mixC.attack.value=0.002;N.mixC.release.value=0.12;
  N.final=ctx.createWaveShaper();N.final.curve=N.clip.curve;
  N.lim.connect(N.mixC);N.mixC.connect(N.final);
  N.final.connect(N.dest);
  N.recBus=ctx.createGain();N.final.connect(N.recBus);
  // Song: Playback und Führungston
  N.backG=ctx.createGain();N.backDel=ctx.createDelay(1);routeBack();
  N.synC=ctx.createDynamicsCompressor();N.synC.threshold.value=-14;N.synC.ratio.value=4;N.synG=ctx.createGain();N.synG.gain.value=0.8;N.synG.connect(N.synC);N.synC.connect(N.backG);
  N.gOsc=ctx.createOscillator();N.gOsc.type='triangle';
  N.gF=ctx.createBiquadFilter();N.gF.type='lowpass';N.gF.frequency.value=1400;
  N.gG=ctx.createGain();N.gG.gain.value=0;
  N.gOsc.connect(N.gF);N.gF.connect(N.gG);N.gG.connect(ctx.destination);N.gOsc.start();
  melSent=null;
}

async function openMic(){
  if(stream)stream.getTracks().forEach(t=>t.stop());
  if(N.src){try{N.src.disconnect();}catch(e){}}
  const c={echoCancellation:!!S.speaker,noiseSuppression:false,autoGainControl:false,channelCount:{ideal:2},latency:{ideal:0}};
  if(S.inDev)c.deviceId={exact:S.inDev};
  try{stream=await navigator.mediaDevices.getUserMedia({audio:c});}
  catch(e){if(!S.inDev)throw e;delete c.deviceId;S.inDev='';stream=await navigator.mediaDevices.getUserMedia({audio:c});}
  N.src=ctx.createMediaStreamSource(stream);N.src.connect(N.inG);
}

async function listDevices(){
  if(!navigator.mediaDevices||!navigator.mediaDevices.enumerateDevices)return;
  const ds=await navigator.mediaDevices.enumerateDevices();
  const ins=ds.filter(d=>d.kind==='audioinput'&&d.deviceId!=='default'&&d.deviceId!=='communications');
  const outs=ds.filter(d=>d.kind==='audiooutput'&&d.deviceId!=='default'&&d.deviceId!=='communications');
  if(!S.strDev){const vb=outs.find(d=>/cable input/i.test(d.label));if(vb)S.strDev=vb.deviceId;}
  const fill=(sel,list,cur,def)=>{
    sel.innerHTML=`<option value="">${def}</option>`+list.map(d=>`<option value="${esc(d.deviceId)}">${esc(d.label||'Gerät')}</option>`).join('');
    sel.value=list.some(d=>d.deviceId===cur)?cur:'';
  };
  fill($('inDev'),ins,S.inDev,'Standard-Mikrofon');
  fill($('monDev'),outs,S.monDev,'Standard-Ausgabe');
  fill($('strDev'),outs,S.strDev,'Standard-Ausgabe');
}

async function setMonitorDevice(){
  if(!ctx||!ctx.setSinkId)return;
  try{await ctx.setSinkId(S.monDev||'');}catch(e){msg('Kopfhörer-Ausgang konnte nicht gesetzt werden.');}
}

async function streamOut(){
  if(!ctx||!S.strOn){if(audioEl){audioEl.pause();audioEl.srcObject=null;}return;}
  if(S.strDev&&S.strDev===S.monDev&&S.monOn)msg('Achtung: Stream-Ausgang und Kopfhörer sind dasselbe Gerät – du hörst dich doppelt.');
  if(!audioEl)audioEl=new Audio();
  audioEl.srcObject=N.dest.stream;
  if(audioEl.setSinkId){try{await audioEl.setSinkId(S.strDev||'');}catch(e){msg('Stream-Ausgang konnte nicht gesetzt werden.');}}
  try{await audioEl.play();}catch(e){}
}

async function start(){
  if(ctx){stop();return;}
  msg('');
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){
    msg(isIOS||!window.isSecureContext?'Kein Mikrofonzugriff: Auf dem iPhone muss die Seite über https:// laufen (z. B. von deinem Server), nicht als Datei.':'Kein Mikrofonzugriff möglich. Öffne die Datei in Chrome oder Edge.');
    return;
  }
  try{
    setStatus('Startet …');
    const AC=window.AudioContext||window.webkitAudioContext;
    ctx=new AC({latencyHint:'interactive'});
    ctx.resume().catch(()=>{});
    await buildGraph();
    await openMic();
    await listDevices();
    await setMonitorDevice();
    lastCurve=-1;apply();
    await streamOut();
    if(ctx.state!=='running')await ctx.resume();
    showLatency();
    setStatus('Live','on');
    $('startBtn').textContent='Studio stoppen';$('startBtn').classList.add('stop');
    $('recBtn').disabled=false;
    keepAwake(true);
    save();
  }catch(e){
    msg(e&&e.name==='NotAllowedError'?'Mikrofon wurde blockiert. Erlaube den Zugriff oben in der Adressleiste und starte neu.':'Start fehlgeschlagen: '+(e&&e.message||e));
    stop();setStatus('Fehler','err');
  }
}
function engineMs(){if(!ctx)return 0;const sr=ctx.sampleRate;return (2*Math.ceil(sr/FMIN[S.range])+32+(N.fallback?1024:0))/sr*1000;}
function showLatency(){
  if(!ctx)return;
  const io=((ctx.baseLatency||0)+(ctx.outputLatency||0))*1000+(isIOS?10:6);
  $('lat').textContent=`Mithören korrigiert ca. ${Math.round(io+engineMs())} ms · direkt ca. ${Math.round(io)} ms · ${ctx.sampleRate/1000} kHz`+(N.fallback?' · Kompatibilitätsmodus':'');
  if(N.backDel)N.backDel.delayTime.value=Math.min(0.99,(engineMs()+(S.btComp||0))/1000);
}
function stop(){
  if(rec)finishRec();
  if(play.on)pauseSong();
  back.src=null;melSent=null;
  if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;
  if(audioEl){audioEl.pause();audioEl.srcObject=null;}
  if(ctx)ctx.close();ctx=null;N={};send=()=>{};
  keepAwake(false);
  try{if(navigator.audioSession)navigator.audioSession.type='auto';}catch(e){}
  setStatus('Aus');
  $('startBtn').textContent='Studio starten';$('startBtn').classList.remove('stop');
  $('recBtn').disabled=true;
}
$('startBtn').addEventListener('click',start);
if(navigator.mediaDevices)navigator.mediaDevices.addEventListener('devicechange',()=>{if(ctx)listDevices();});

/* ---------- Aufnahme ---------- */
const canTabCap=!!(navigator.mediaDevices&&navigator.mediaDevices.getDisplayMedia)&&!isIOS&&!/Android|Mobi/i.test(navigator.userAgent);
$('recBtn').addEventListener('click',async()=>{
  if(rec){finishRec();return;}
  if(!ctx||$('recBtn').disabled)return;
  const s=curSong();
  let tab=null;
  // Chrome am PC: Ton dieses Tabs (YouTube) mitschneiden
  if(S.tabCap&&canTabCap&&s&&s.yt){
    $('recBtn').disabled=true;
    try{
      const ds=await navigator.mediaDevices.getDisplayMedia({video:true,audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},preferCurrentTab:true,selfBrowserSurface:'include',systemAudio:'exclude',surfaceSwitching:'exclude'});
      if(!ds.getAudioTracks().length){ds.getTracks().forEach(t=>t.stop());msg('Beim Teilen fehlte der Ton. Bitte „Diesen Tab“ wählen und „Tab-Audio teilen“ anhaken. Jetzt wird nur deine Stimme aufgenommen.');}
      else tab={ds:ds,src:ctx.createMediaStreamSource(ds)};
    }catch(e){msg('Ohne Freigabe kann der YouTube-Ton nicht mit aufgenommen werden – jetzt wird nur deine Stimme aufgenommen.');}
    $('recBtn').disabled=false;
    if(!ctx)return;
  }
  // Eigene WAV-Aufnahme: zuverlässiger als MediaRecorder (Safari nimmt dort teils Stille auf)
  const sp=ctx.createScriptProcessor(4096,2,2),mute=ctx.createGain();mute.gain.value=0;
  rec={sp:sp,mute:mute,L:[],R:[],peak:0,len:0,sr:ctx.sampleRate,tab:tab,prevMon:null};
  sp.onaudioprocess=e=>{
    const ib=e.inputBuffer,L=ib.getChannelData(0),R=ib.numberOfChannels>1?ib.getChannelData(1):L;
    if(rec&&rec.sp===sp){
      rec.L.push(new Float32Array(L));rec.R.push(new Float32Array(R));rec.len+=L.length;
      for(let i=0;i<L.length;i+=8){const a=Math.abs(L[i]);if(a>rec.peak)rec.peak=a;}
    }
    for(let c=0;c<e.outputBuffer.numberOfChannels;c++)e.outputBuffer.getChannelData(c).fill(0);
  };
  if(tab){
    tab.del=ctx.createDelay(1);tab.del.delayTime.value=Math.min(0.99,(engineMs()+(S.btComp||0))/1000);
    tab.src.connect(tab.del);tab.del.connect(sp);
    if(S.monOn){
      // Der Tab-Ton enthält schon, was du hörst: YouTube + deine korrigierte Stimme
      if(S.monSrc==='dry'){rec.prevMon='dry';S.monSrc='corr';$('monSrc').value='corr';apply();}
      msg('Aufnahme mit YouTube-Ton: Es wird genau das aufgenommen, was du hörst. Führungston ist während der Aufnahme aus.');
    }else{
      // Mithören über das Gerät: Stimme aus der App + YouTube aus dem Tab mischen
      N.recBus.connect(sp);
      msg('Aufnahme mit YouTube-Ton läuft.');
    }
    tab.ds.getVideoTracks().forEach(t=>t.addEventListener('ended',()=>{if(rec&&rec.tab===tab)finishRec();}));
  }else N.recBus.connect(sp);
  sp.connect(mute);mute.connect(ctx.destination);
  recStart=performance.now();
  $('recBtn').classList.add('on');$('recBtn').textContent='■ Stopp';
});
function finishRec(){
  const r=rec;rec=null;if(!r)return;
  try{N.recBus&&N.recBus.disconnect(r.sp);}catch(e){}
  try{if(r.tab){r.tab.src.disconnect();if(r.tab.del)r.tab.del.disconnect();r.tab.ds.getTracks().forEach(t=>t.stop());}}catch(e){}
  try{r.sp.disconnect();r.mute.disconnect();}catch(e){}
  if(r.prevMon){S.monSrc=r.prevMon;$('monSrc').value=r.prevMon;apply();}
  $('recBtn').classList.remove('on');$('recBtn').textContent='● Aufnahme';
  if(!r.len){msg('Die Aufnahme ist leer.');return;}
  addTake(wavBlob([r.L,r.R],r.len,r.sr),r.len/r.sr,'audio/wav',r.peak,r);
}

const fmtT=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');
function addTake(blob,sec,type,peak,raw){
  takeNo++;
  const url=URL.createObjectURL(blob),ext=/wav/.test(type)?'wav':/mp4/.test(type)?'m4a':/ogg/.test(type)?'ogg':'webm';
  const d=new Date(),stamp=d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
  const box=$('takes');if(takeNo===1)box.innerHTML='';
  const el=document.createElement('div');el.className='take';
  el.innerHTML=`<div class="row"><span>Take ${takeNo} · ${fmtT(sec)} · ${stamp} Uhr</span><button>Löschen</button></div><audio controls src="${url}"></audio><div class="dl"><span class="mp3">MP3 wird erstellt …</span><a href="${url}" download="Take ${takeNo}.${ext}">WAV (verlustfrei)</a></div>`;
  el.querySelector('button').addEventListener('click',()=>{URL.revokeObjectURL(url);el.remove();});
  el.querySelector('audio').addEventListener('play',()=>{
    if(isIOS&&ctx){stop();msg('Studio pausiert, damit die Aufnahme über den Lautsprecher läuft. Danach einfach wieder „Studio starten“.');}
  });
  if(peak!==undefined&&peak<0.001)msg('Die Aufnahme ist stumm – es kam kein Ton an. Schau beim Singen auf die Anzeigen „Eingang“ und „Ausgang“ links: Bewegen die sich?');
  box.prepend(el);
  const mp=el.querySelector('.mp3'),no=takeNo;
  if(!raw){mp.remove();return;}
  encodeMp3(raw,v=>{mp.textContent='MP3 wird erstellt … '+Math.round(v*100)+' %';}).then(b=>{
    const u=URL.createObjectURL(b);
    const a=document.createElement('a');a.href=u;a.download=`Take ${no}.mp3`;a.className='mp3dl';
    a.textContent=`MP3 herunterladen (320 kbit/s, ${(b.size/1048576).toFixed(1)} MB)`;
    mp.replaceWith(a);raw.L=raw.R=null;
    el.querySelector('button').addEventListener('click',()=>URL.revokeObjectURL(u));
  }).catch(e=>{mp.textContent=e.message||'MP3 konnte nicht erstellt werden – die WAV-Datei geht immer.';});
}

/* ---------- Tonart erkennen ---------- */
const PMAJ=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
const PMIN=[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
function pearson(a,b){const n=12,ma=a.reduce((x,y)=>x+y)/n,mb=b.reduce((x,y)=>x+y)/n;let s=0,sa=0,sb=0;for(let i=0;i<n;i++){const x=a[i]-ma,y=b[i]-mb;s+=x*y;sa+=x*x;sb+=y*y;}return s/Math.sqrt(sa*sb||1);}
function bestKey(h){
  let best={r:-2,k:0,s:'Dur'};
  for(let r=0;r<12;r++){
    const rot=p=>p.map((_,i)=>p[(i-r+12)%12]);
    const a=pearson(h,rot(PMAJ)),b=pearson(h,rot(PMIN));
    if(a>best.r)best={r:a,k:r,s:'Dur'};
    if(b>best.r)best={r:b,k:r,s:'Moll'};
  }
  return best;
}
$('detectBtn').addEventListener('click',()=>{
  if(kd){finishKD();return;}
  if(!ctx){$('keyInfo').textContent='Erst das Studio starten, dann zur Musik singen.';return;}
  kd={h:new Array(12).fill(0),n:0,end:performance.now()+20000};
  $('detectBtn').classList.add('on');
});
function finishKD(){
  const k=kd;kd=null;$('detectBtn').classList.remove('on');$('detectBtn').textContent='Tonart erkennen';
  if(k.n<40){$('keyInfo').textContent='Zu wenig Gesang erkannt – bitte nochmal und etwas länger singen.';return;}
  const best=bestKey(k.h);
  S.key=best.k;S.scale=best.s;paintAll();apply();save();
  $('keyInfo').textContent=`Erkannt: ${KEYN[best.k]}-${best.s} (Treffer ${Math.round(Math.max(0,best.r)*100)} %). Passt es nicht, stell die Tonart von Hand ein.`;
}

/* ---------- Anzeige ---------- */
function onPitch(m){
  last=m;
  const now=performance.now();
  pts.push({t:now,raw:m.voiced?m.midi:NaN,cor:m.voiced?m.midi+m.shift:NaN});
  while(pts.length&&now-pts[0].t>6500)pts.shift();
  if(kd&&m.voiced){kd.h[((Math.round(m.midi)%12)+12)%12]++;kd.n++;}
}
const nn=m=>{const r=Math.round(m);return NAMES[((r%12)+12)%12]+(Math.floor(r/12)-1);};
const tb=new Float32Array(1024);
function level(an){an.getFloatTimeDomainData(tb);let s=0;for(let i=0;i<tb.length;i++)s+=tb[i]*tb[i];return 10*Math.log10(s/tb.length+1e-12);}
function meter(an,bar,lab){
  if(!an){$(bar).style.width='0';$(lab).textContent='–';return;}
  const db=level(an);$(bar).style.width=Math.max(0,Math.min(100,(db+60)/60*100))+'%';
  $(lab).textContent=db<-80?'–':Math.round(db)+' dB';
}
const cv=$('graph'),g=cv.getContext('2d');
function draw(){
  const dpr=window.devicePixelRatio||1,w=cv.clientWidth,h=cv.clientHeight;
  if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);}
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
  const s=curSong(),now=performance.now(),span=6000,nowX=s?w*0.6:w,k=(nowX-40)/span,x=t=>nowX+(t-now)*k;
  const p0=s?songPos()-heardOff():0,perf=p=>now+(p-p0)*1000;
  const vs=pts.filter(p=>!isNaN(p.raw)).slice(-60);
  let vis=[];
  if(s){const a=p0-span/1000,b=p0+(w-nowX)/k/1000;vis=s.notes.filter(n=>n.e>a&&n.s<b);}
  let tc=vs.length?vs.reduce((a,p)=>a+p.raw,0)/vs.length:center;
  if(vis.length){
    const am=vis.reduce((a,n)=>a+n.m,0)/vis.length;
    if(vs.length>20)melOct=12*Math.round((tc-am)/12);
    tc=am+melOct;
  }
  center+=(tc-center)*0.04;
  const lo=center-9,hi=center+9,y=m=>h-(m-lo)/(hi-lo)*h,al=allowedArr();
  g.font='12px Manrope,system-ui,sans-serif';g.textBaseline='middle';
  for(let n=Math.ceil(lo);n<=Math.floor(hi);n++){
    const on=al[((n%12)+12)%12],yy=y(n);
    g.strokeStyle=on?'rgba(255,220,190,.16)':'rgba(255,255,255,.04)';g.lineWidth=1;
    g.beginPath();g.moveTo(40,yy);g.lineTo(w,yy);g.stroke();
    if(on){g.fillStyle='rgba(255,220,190,.6)';g.fillText(nn(n),4,yy);}
  }
  if(s){
    const nh=Math.max(5,h/(hi-lo)*0.75);
    for(const n of vis){
      const x1=Math.max(40,x(perf(n.s))),x2=x(perf(n.e)),yy=y(n.m+melOct),act=n.s<=p0&&p0<n.e;
      if(x2<=x1)continue;
      g.fillStyle=act?'rgba(63,211,189,.9)':'rgba(63,211,189,.38)';
      g.fillRect(x1,yy-nh/2,Math.max(2,x2-x1-1),nh);
    }
    g.strokeStyle='rgba(255,255,255,.4)';g.lineWidth=1;g.beginPath();g.moveTo(nowX,0);g.lineTo(nowX,h);g.stroke();
  }
  const line=(key,col,lw)=>{
    g.strokeStyle=col;g.lineWidth=lw;g.lineJoin='round';g.beginPath();let pen=false,pt=0;
    for(const p of pts){const v=p[key];if(isNaN(v)||p.t-pt>150){pen=false;}if(!isNaN(v)){const X=x(p.t),Y=y(v);if(X<40){pt=p.t;continue;}if(pen)g.lineTo(X,Y);else g.moveTo(X,Y);pen=true;}pt=p.t;}
    g.stroke();
  };
  line('raw','rgba(255,255,255,.55)',1.5);
  line('cor','#ff8a3d',3);
}
function loop(){
  const now=performance.now();
  if(last&&ctx){
    if(last.voiced){
      const c=Math.round((last.midi-Math.round(last.midi))*100);
      $('note').textContent=nn(last.midi);
      $('hz').textContent=`${Math.round(last.f)} Hz · ${c>0?'+':''}${c} ct`;
      $('tnote').textContent=nn(last.midi+last.shift);
      const sh=Math.round(last.shift*100);
      $('corr').textContent=S.corrOn?`Korrektur ${sh>0?'+':''}${sh} ct`+(last.mel!=null?' · nach Melodie':''):'Korrektur aus (Direkt)';
    }else{$('note').textContent='–';$('hz').textContent='– Hz · – ct';$('tnote').textContent='–';$('corr').textContent='Korrektur –';}
  }
  meter(ctx&&N.anIn,'inM','inDb');meter(ctx&&N.anOut,'outM','outDb');
  if(rec)$('recTime').textContent=fmtT((now-recStart)/1000);
  if(kd){const left=Math.max(0,Math.ceil((kd.end-now)/1000));$('detectBtn').textContent=`Hört zu … ${left} s`;if(now>kd.end)finishKD();}
  if(play.on){const s=curSong();if(s&&!s.yt&&songPos()>=s.dur){pauseSong();play.pos=0;}if(s&&s.yt&&ctx&&now-yt.lastSync>400){yt.lastSync=now;sendSong();}updTime();}
  guide();
  karaoke();
  draw();
  requestAnimationFrame(loop);
}

/* ---------- Songs ---------- */
const DB={
  db:null,
  open(){
    if(this.db)return Promise.resolve(this.db);
    return new Promise((res,rej)=>{
      const r=indexedDB.open('vocalstudio',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('songs',{keyPath:'id'});
      r.onsuccess=()=>{this.db=r.result;res(r.result);};
      r.onerror=()=>rej(r.error);
    });
  },
  async req(mode,fn){
    const db=await this.open();
    return new Promise((res,rej)=>{const q=fn(db.transaction('songs',mode).objectStore('songs'));q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);});
  },
  all(){return this.req('readonly',st=>st.getAll());},
  put(s){return this.req('readwrite',st=>st.put(s));},
  del(id){return this.req('readwrite',st=>st.delete(id));}
};
let songs=[],memOnly=false,draft=null,tmpCtx=null,seeking=false,syncTimer=0;
const curSong=()=>songs.find(s=>s.id===S.song)||null;
const songPos=()=>{const s=curSong();if(s&&s.yt)return ytTime();return play.on&&ctx?ctx.currentTime-play.startCtx:play.pos;};
const songDurNow=s=>{if(s.yt&&yt.ready){const d=yt.player.getDuration();if(d>0)return d;}return s.dur||1;};
/* ---------- YouTube ---------- */
const yt={api:null,player:null,ready:false,vid:null,base:0,perf:0,raw:-1,lastSync:0,buf:false};
function ytId(u){
  u=(u||'').trim();
  const m=u.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);
  if(m)return m[1];
  return /^[\w-]{11}$/.test(u)?u:null;
}
function ytApi(){
  if(yt.api)return yt.api;
  yt.api=new Promise((res,rej)=>{
    if(window.YT&&window.YT.Player)return res();
    const prev=window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady=()=>{if(prev)prev();res();};
    const sc=document.createElement('script');sc.src='https://www.youtube.com/iframe_api';
    sc.onerror=()=>{yt.api=null;rej(new Error('YouTube konnte nicht geladen werden. Internetverbindung prüfen.'));};
    document.head.appendChild(sc);
  });
  return yt.api;
}
async function ytLoad(id){
  $('ytBox').hidden=false;
  try{await ytApi();}catch(e){msg(e.message);return;}
  if(yt.player&&yt.ready){if(yt.vid!==id){yt.player.cueVideoById(id);yt.vid=id;}return;}
  yt.vid=id;
  if(yt.player)return;
  yt.player=new YT.Player('ytPlayer',{width:'100%',height:'100%',videoId:id,
    playerVars:{playsinline:1,rel:0,modestbranding:1},
    events:{
      onReady:()=>{yt.ready=true;try{yt.player.setVolume(S.backVol);}catch(e){}if(yt.player.getVideoData&&yt.player.getVideoData().video_id!==yt.vid)yt.player.cueVideoById(yt.vid);},
      onStateChange:e=>ytState(e.data),
      onError:e=>msg(e.data===101||e.data===150?'Dieses Video erlaubt kein Abspielen in anderen Seiten. Nimm eine andere Karaoke-Version.':'YouTube meldet einen Fehler – bitte den Link prüfen.')
    }});
}
function ytState(st){
  const s=curSong();if(!s||!s.yt)return;
  yt.buf=st===3;
  if(st===1){
    yt.raw=-1;play.on=true;ytTime();
    $('playBtn').textContent='⏸ Pause';
    if(!ctx)msg('Tipp: Erst „Studio starten“, damit dein Mikrofon läuft.');
    const d=yt.player.getDuration();
    if(d>0&&Math.abs(d-(s.dur||0))>1){s.dur=d;if(!memOnly&&!s.temp)DB.put(s).catch(()=>{});}
  }else if(st!==3){
    play.on=false;$('playBtn').textContent='▶ Abspielen';
    if(N.gG)sp(N.gG.gain,0);
  }
  sendSong();
}
function ytTime(){
  if(!yt.player||!yt.ready)return 0;
  const t=yt.player.getCurrentTime()||0,n=performance.now();
  if(t!==yt.raw){yt.raw=t;yt.base=t;yt.perf=n;}
  return play.on&&!yt.buf?yt.base+(n-yt.perf)/1000:t;
}
function melAtMain(a,p){
  let lo=0,hi=a.length-1,i=-1;
  while(lo<=hi){const m=(lo+hi)>>1;if(a[m].s<=p){i=m;lo=m+1;}else hi=m-1;}
  return i>=0&&p<a[i].e?a[i].m:null;
}
function routeBack(){
  if(!N.backG)return;
  try{N.backG.disconnect();N.backDel.disconnect();}catch(e){}
  N.backG.connect(ctx.destination);
  N.backDel.delayTime.value=Math.min(0.99,(engineMs()+(S.btComp||0))/1000);
  if(S.backOut){N.backG.connect(N.backDel);N.backDel.connect(N.mixC);}
}
function sendSong(){
  const s=curSong(),d={melOn:!!(s&&S.melOn),songStart:play.on&&ctx&&!yt.buf?ctx.currentTime-songPos():-1,syncOff:heardOff()};
  if(s&&melSent!==s.id){d.mel=s.notes;melSent=s.id;}
  if(!s&&melSent){d.mel=null;melSent=null;}
  send(d);
}
function guide(){
  if(!ctx||!N.gOsc)return;
  const s=curSong();
  const n=s&&play.on&&S.guideOn&&!(rec&&rec.tab)?melAtMain(s.notes,songPos()-S.syncOff/1000):null;
  if(n==null){if(N.gG.gain.value>0.0001)sp(N.gG.gain,0);return;}
  N.gOsc.frequency.setTargetAtTime(440*Math.pow(2,(n+melOct-69)/12),ctx.currentTime,0.008);
  N.gG.gain.setTargetAtTime(S.guideVol/100*0.25,ctx.currentTime,0.02);
}
function updTime(){
  const s=curSong();if(!s)return;
  const dur=songDurNow(s);
  const p=seeking?$('seek').value/1000*dur:songPos();
  $('songTime').textContent=fmtT(Math.max(0,p))+' / '+fmtT(dur);
  if(!seeking){const v=Math.min(1000,p/dur*1000);$('seek').value=v;$('seek').style.setProperty('--p',v/10+'%');}
}
async function decodeFile(f){
  const ab=await f.arrayBuffer();
  const AC=window.AudioContext||window.webkitAudioContext;
  const c=ctx||(tmpCtx=tmpCtx||new AC());
  return new Promise((res,rej)=>{const p=c.decodeAudioData(ab,res,rej);if(p&&p.then)p.then(res,rej);});
}
async function playSong(){
  const s=curSong();if(!s||play.on)return;
  if(s.yt){
    if(yt.ready)yt.player.playVideo();
    if(!ctx)await start();
    return;
  }
  if(!ctx){await start();if(!ctx)return;}
  if(s.backing&&back.id!==s.id){
    $('playBtn').textContent='Lädt …';
    try{back.buf=await decodeFile(s.backing);}catch(e){back.buf=null;msg('Das Playback konnte nicht geladen werden.');}
    back.id=s.id;
  }
  if(!s.backing){back.buf=null;back.id=s.id;}
  if(play.pos>=s.dur-0.1)play.pos=0;
  const t0=ctx.currentTime+0.06;
  if(back.buf&&play.pos<back.buf.duration){
    const src=ctx.createBufferSource();src.buffer=back.buf;src.connect(N.backG);src.start(t0,play.pos);back.src=src;
  }
  play.startCtx=t0-play.pos;play.on=true;
  synReset();synTick();
  sendSong();
  $('playBtn').textContent='⏸ Pause';
}
function pauseSong(){
  if(!play.on)return;
  const cs=curSong();
  if(cs&&cs.yt){
    if(yt.ready)yt.player.pauseVideo();
    play.on=false;$('playBtn').textContent='▶ Abspielen';
    if(N.gG)sp(N.gG.gain,0);
    sendSong();return;
  }
  play.pos=Math.max(0,songPos());play.on=false;
  synReset();
  if(back.src){try{back.src.stop();back.src.disconnect();}catch(e){}back.src=null;}
  if(N.gG)sp(N.gG.gain,0);
  sendSong();
  $('playBtn').textContent='▶ Abspielen';
}
function renderSongSel(){
  const q=($('songFind').value||'').trim().toLowerCase();
  const list=q?songs.filter(s=>s.id===S.song||s.name.toLowerCase().includes(q)):songs;
  $('songSel').innerHTML='<option value="">Kein Song – freies Singen</option>'+list.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  $('songSel').value=curSong()?S.song:'';
}
function selectSong(id){
  if(play.on)pauseSong();
  play.pos=0;back.id=null;back.buf=null;
  S.song=id||'';
  const s=curSong();if(!s)S.song='';
  $('songBody').hidden=!s;$('delSongBtn').hidden=!s;
  if(s){
    S.key=s.key;S.scale=s.scale;S.syncOff=s.sync||0;
    $('lyrics').textContent=s.lyrics||'';$('lyrics').hidden=!s.lyrics;
    const src=synOn(s)?'Begleitung aus der MIDI-Datei':s.yt?(canTabCap?'YouTube-Playback (für die Aufnahme „YouTube-Ton mit aufnehmen“ einschalten)':'YouTube-Playback (den YouTube-Ton kann das iPhone nicht mit aufnehmen)'):s.backing?'mit Playback':'ohne Playback – nur Führungston';
    $('songInfo').textContent=(s.notes.length?`${s.notes.length} Noten`:'keine Melodie – Korrektur nach Tonart')+` · ${KEYN[s.key]}-${s.scale} · `+(s.dur>1?fmtT(s.dur)+' · ':'')+src;
  }
  karaKey='';
  $('keepSong').hidden=!(s&&s.temp);
  $('tabCapRow').hidden=$('tabCapHint').hidden=!(s&&s.yt&&canTabCap);
  if(s&&s.temp)$('songInfo').textContent='Vorübergehend aus der Online-Bibliothek · '+$('songInfo').textContent;
  if(s&&s.yt)ytLoad(s.yt);
  else{$('ytBox').hidden=true;if(yt.ready)try{yt.player.pauseVideo();}catch(e){}}
  melOct=0;
  paintAll();save();apply();updTime();
}
async function loadSongs(){
  try{songs=await DB.all();}catch(e){memOnly=true;songs=[];}
  songs.sort((a,b)=>a.name.localeCompare(b.name,'de'));
  renderSongSel();selectSong(S.song);
}

// Melodie aus einer Gesangsspur auslesen
async function extractMelody(buf,prog){
  const sr=buf.sampleRate,n=buf.length,ch=buf.numberOfChannels,mono=new Float32Array(n);
  for(let c=0;c<ch;c++){const d=buf.getChannelData(c);for(let i=0;i<n;i++)mono[i]+=d[i]/ch;}
  let pk=0;for(let i=0;i<n;i++){const a=Math.abs(mono[i]);if(a>pk)pk=a;}
  if(pk>0){const k=0.5/pk;for(let i=0;i<n;i++)mono[i]*=k;}
  const core=new PitchCore(sr);core.track=[];core.hop=Math.round(core.dsr*0.012);
  const B=8192;
  for(let i=0,b=0;i<n;i+=B,b++){
    core.analyze(mono.subarray(i,Math.min(n,i+B)));
    if(b%30===0){prog(i/n);await new Promise(r=>setTimeout(r,0));}
  }
  return segment(core.track);
}


// MIDI-/Karaoke-Leser (.mid, .kar): alle Spuren, Instrumente, Liedtext mit Timing

// Silben in Zeilen aufteilen ("/" oder "\" = neue Zeile, Zeilenumbrüche)

// Melodie-Spur finden: passt am besten zum Liedtext, sonst Name, sonst die meisten Noten


function keyOfNotes(ns){
  const h=new Array(12).fill(0);
  for(const n of ns)h[((n.m%12)+12)%12]+=n.e-n.s;
  return bestKey(h);
}
function drawPrev(){
  const c=$('nsPrev'),x2=c.getContext('2d'),dpr=window.devicePixelRatio||1,w=c.clientWidth,h=c.clientHeight;
  c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);x2.setTransform(dpr,0,0,dpr,0,0);x2.clearRect(0,0,w,h);
  const ns=draft&&draft.notes||[];if(!ns.length)return;
  let lo=127,hi=0;for(const n of ns){lo=Math.min(lo,n.m);hi=Math.max(hi,n.m);}
  lo-=2;hi+=2;const dur=ns[ns.length-1].e||1;
  x2.fillStyle='#3fd3bd';
  for(const n of ns){const yy=h-(n.m-lo)/(hi-lo)*h;x2.fillRect(n.s/dur*w,yy-2,Math.max(1,(n.e-n.s)/dur*w),4);}
}
const nsInfo=t=>$('nsInfo').textContent=t;
const nsProg=v=>$('nsProg').style.width=Math.round(v*100)+'%';
function setDraft(notes){
  draft.notes=notes;
  if(notes.length){
    const k=keyOfNotes(notes);draft.key=k.k;draft.scale=k.s;
    nsInfo(`${notes.length} Noten erkannt · Tonart ${KEYN[k.k]}-${k.s} · Länge ${fmtT(notes[notes.length-1].e)}`);
  }else nsInfo('Keine Melodie gefunden. Ist das wirklich eine Gesangsspur bzw. eine MIDI-Spur mit Melodie?');
  drawPrev();
  canSave();
}
function canSave(){$('nsSave').disabled=!(draft&&!draft.busy&&(draft.notes.length||draft.back||ytId($('nsYt').value)));}
$('nsYt').addEventListener('input',()=>{
  if(!draft)return;
  const v=$('nsYt').value.trim();
  if(v&&!ytId(v))nsInfo('Das sieht nicht wie ein YouTube-Link aus.');
  else if(v&&!draft.notes.length)nsInfo('YouTube-Video erkannt. Eine Melodie-Datei ist optional.');
  canSave();
});
$('addSongBtn').addEventListener('click',()=>{
  draft={notes:[],midi:null,melIdx:-1,lyr:null,back:null,busy:false};
  ['nsName','nsLyrics','nsYt','nsLrcQ'].forEach(i=>$(i).value='');$('nsLrcRes').innerHTML='';
  $('nsMel').value='';$('nsBack').value='';$('nsTrack').hidden=true;
  nsProg(0);nsInfo('Noch keine Melodie geladen.');drawPrev();$('nsSave').disabled=true;
  $('addPanel').hidden=false;$('addPanel').scrollIntoView({behavior:'smooth',block:'start'});
});
$('nsCancel').addEventListener('click',()=>{$('addPanel').hidden=true;draft=null;});
$('nsMel').addEventListener('change',async e=>{
  const f=e.target.files&&e.target.files[0];if(!f||!draft)return;
  if(!$('nsName').value)$('nsName').value=f.name.replace(/\.[^.]+$/,'').replace(/[_]+/g,' ');
  $('nsTrack').hidden=true;$('nsSave').disabled=true;nsProg(0);
  if(/\.(midi?|kar)$/i.test(f.name)||/midi/i.test(f.type)){
    try{
      const res=parseMidi(await f.arrayBuffer());
      const mi=pickMelody(res);
      if(mi<0)throw new Error('In der MIDI-Datei wurde keine Melodie-Spur gefunden.');
      draft.midi=res;draft.melIdx=mi;draft.lyr=res.lyr;
      const opts=res.tracks.map((t,i)=>({t:t,i:i})).filter(o=>!o.t.drum&&o.t.notes.length);
      $('nsTrack').innerHTML=opts.map(o=>`<option value="${o.i}">${esc(o.t.name)} · ${o.t.notes.length} Noten</option>`).join('');
      $('nsTrack').value=mi;$('nsTrack').hidden=opts.length<2;
      nsProg(1);setDraft(res.tracks[mi].notes);
      nsInfo($('nsInfo').textContent+(res.lyr?` · Liedtext mit Timing (${res.lyr.length} Zeilen)`:'')+' · Begleitung spielt die App selbst'+(opts.length>1?' · Falsche Melodie-Spur? Oben auswählen.':''));
    }catch(err){nsInfo(err.message);}
  }else{
    draft.busy=true;canSave();
    try{
      nsInfo('Datei wird gelesen …');
      const buf=await decodeFile(f);
      nsInfo('Melodie wird ausgelesen … das dauert je nach Länge 10–30 Sekunden.');
      const notes=await extractMelody(buf,nsProg);
      nsProg(1);if(draft)setDraft(notes);
    }catch(err){nsInfo('Die Datei konnte nicht gelesen werden. Versuch es mit MP3 oder WAV.');}
    if(draft){draft.busy=false;canSave();}
  }
});
$('nsTrack').addEventListener('change',e=>{if(draft&&draft.midi){draft.melIdx=+e.target.value;setDraft(draft.midi.tracks[draft.melIdx].notes);}});
$('nsBack').addEventListener('change',e=>{if(draft){draft.back=e.target.files&&e.target.files[0]||null;canSave();}});
$('nsSave').addEventListener('click',async()=>{
  if(!draft)return;
  const ytv=ytId($('nsYt').value);
  if(!draft.notes.length&&!draft.back&&!ytv)return;
  if(!draft.notes.length){draft.key=S.key;draft.scale=S.scale;}
  const name=$('nsName').value.trim()||'Mein Song';
  let dur=draft.notes.length?draft.notes[draft.notes.length-1].e+1:0;
  let midiBack=null;
  if(draft.midi){
    midiBack=[];draft.midi.tracks.forEach((t,i)=>{if(i!==draft.melIdx)midiBack.push(...t.all);});
    midiBack.sort((a,b)=>a.s-b.s);
    for(const n of midiBack)dur=Math.max(dur,n.e+1);
  }
  if(draft.back){
    nsInfo('Playback wird geprüft …');
    try{const b=await decodeFile(draft.back);dur=Math.max(dur,b.duration);}
    catch(e){nsInfo('Die Playback-Datei kann nicht gelesen werden. Versuch es mit MP3 oder WAV.');return;}
  }
  const s={id:'s'+Date.now().toString(36),name:name,notes:draft.notes,key:draft.key,scale:draft.scale,lyrics:$('nsLyrics').value.trim(),backing:draft.back||null,yt:ytv||null,dur:dur,sync:0,lyr:draft.lyr||null,midiBack:midiBack&&midiBack.length?midiBack:null};
  if(!memOnly){try{await DB.put(s);}catch(e){memOnly=true;}}
  if(memOnly)msg('Der Song konnte nicht dauerhaft gespeichert werden und ist nach dem Neuladen weg.');
  songs.push(s);songs.sort((a,b)=>a.name.localeCompare(b.name,'de'));
  $('addPanel').hidden=true;draft=null;
  S.song=s.id;renderSongSel();selectSong(s.id);
});
$('songSel').addEventListener('change',e=>selectSong(e.target.value));
$('delSongBtn').addEventListener('click',async()=>{
  const b=$('delSongBtn'),s=curSong();if(!s)return;
  if(!b.dataset.arm){b.dataset.arm='1';b.textContent='Wirklich löschen?';setTimeout(()=>{delete b.dataset.arm;b.textContent='Löschen';},3000);return;}
  delete b.dataset.arm;b.textContent='Löschen';
  if(!memOnly&&!s.temp){try{await DB.del(s.id);}catch(e){}}
  songs=songs.filter(x=>x!==s);renderSongSel();selectSong('');
});
$('playBtn').addEventListener('click',()=>{if(play.on)pauseSong();else playSong();});
$('backBtn').addEventListener('click',()=>{const cs=curSong();if(cs&&cs.yt){if(yt.ready){yt.player.seekTo(0,true);yt.raw=-1;}return;}const was=play.on;if(was)pauseSong();play.pos=0;updTime();if(was)playSong();});
$('seek').addEventListener('input',()=>{seeking=true;const v=$('seek').value;$('seek').style.setProperty('--p',v/10+'%');updTime();});
$('seek').addEventListener('change',()=>{
  const s=curSong();seeking=false;if(!s)return;
  if(s.yt){if(yt.ready){yt.player.seekTo($('seek').value/1000*songDurNow(s),true);yt.raw=-1;}return;}
  const was=play.on;if(was)pauseSong();
  play.pos=$('seek').value/1000*s.dur;updTime();
  if(was)playSong();
});
$('melOn').addEventListener('change',e=>{S.melOn=e.target.checked;save();sendSong();});
$('guideOn').addEventListener('change',e=>{S.guideOn=e.target.checked;save();});
$('tabCap').addEventListener('change',e=>{S.tabCap=e.target.checked;save();});
$('backOut').addEventListener('change',e=>{S.backOut=e.target.checked;save();routeBack();});
$('syncOff').addEventListener('input',()=>{
  const s=curSong();if(!s)return;
  s.sync=S.syncOff;clearTimeout(syncTimer);
  syncTimer=setTimeout(()=>{if(!memOnly&&!s.temp)DB.put(s).catch(()=>{});},500);
});
/* ---------- Begleitung aus MIDI (eingebauter Synthesizer) ---------- */
const syn={next:0,voices:[],noise:null};
const synOn=s=>!!(s&&s.midiBack&&s.midiBack.length&&!s.backing&&!s.yt);
function synReset(){
  for(const v of syn.voices){try{v.o.stop();}catch(e){}}
  syn.voices=[];
  const s=curSong();syn.next=0;
  if(synOn(s)){const p=songPos(),a=s.midiBack;while(syn.next<a.length&&a[syn.next].e<p)syn.next++;}
}
function noiseBuf(){
  if(syn.noise&&syn.noise.sampleRate===ctx.sampleRate)return syn.noise;
  const b=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),d=b.getChannelData(0);
  for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  return syn.noise=b;
}
const INSTR=[ // [Wellenform, Anschlag, Abklingen, Halten, Filter, Lautstärke] nach GM-Familie
  ['triangle',0.004,0.5,0.25,4000,0.16],['sine',0.002,0.35,0.1,5000,0.14],['square',0.01,0.1,0.75,2000,0.06],['sawtooth',0.003,0.25,0.2,2600,0.08],
  ['triangle',0.004,0.2,0.8,900,0.26],['sawtooth',0.08,0.3,0.85,1800,0.06],['sawtooth',0.06,0.3,0.85,1600,0.06],['sawtooth',0.02,0.2,0.8,2200,0.07],
  ['square',0.02,0.2,0.8,2400,0.06],['square',0.03,0.2,0.8,1800,0.06],['sawtooth',0.01,0.2,0.7,3000,0.06],['sawtooth',0.2,0.4,0.8,1200,0.05],
  ['sawtooth',0.05,0.4,0.6,2000,0.05],['triangle',0.003,0.4,0.2,3000,0.12],['sine',0.002,0.3,0.1,4000,0.12],['triangle',0.01,0.3,0.4,2000,0.08]
];
function synVoice(n,t0,t1){
  const now=ctx.currentTime,T0=Math.max(t0,now+0.005),vel=(n.v||90)/127;
  if(n.ch===9){synDrum(n.m,T0,vel);return;}
  if(syn.voices.length>110)return;
  const [type,att,dec,sus,cut,gain]=INSTR[Math.min(15,(n.pg||0)>>3)];
  const o=ctx.createOscillator(),fl=ctx.createBiquadFilter(),g=ctx.createGain();
  o.type=type;o.frequency.value=440*Math.pow(2,(n.m-69)/12);
  fl.type='lowpass';fl.frequency.value=cut;
  const pk=gain*vel,end=Math.max(t1,T0+0.04);
  g.gain.setValueAtTime(0,T0);g.gain.linearRampToValueAtTime(pk,T0+att);
  g.gain.setTargetAtTime(pk*sus,T0+att,dec/3);g.gain.setTargetAtTime(0,end,0.03);
  o.connect(fl);fl.connect(g);g.connect(N.synG);
  o.start(T0);o.stop(end+0.2);
  syn.voices.push({o:o,end:end+0.2});
}
function synDrum(m,t,vel){
  const g=ctx.createGain();g.connect(N.synG);
  if(m===35||m===36){
    const o=ctx.createOscillator();o.frequency.setValueAtTime(150,t);o.frequency.exponentialRampToValueAtTime(45,t+0.12);
    g.gain.setValueAtTime(0.55*vel,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.3);
    o.connect(g);o.start(t);o.stop(t+0.32);syn.voices.push({o:o,end:t+0.32});return;
  }
  const src=ctx.createBufferSource(),f=ctx.createBiquadFilter();src.buffer=noiseBuf();
  let dur=0.2,lvl=0.2;
  if(m===37||m===38||m===39||m===40){f.type='bandpass';f.frequency.value=1800;f.Q.value=0.7;dur=0.18;lvl=0.4;}
  else if(m===42||m===44){f.type='highpass';f.frequency.value=7500;dur=0.05;lvl=0.14;}
  else if(m===46||(m>=49&&m<=59)){f.type='highpass';f.frequency.value=6500;dur=0.45;lvl=0.12;}
  else{f.type='bandpass';f.frequency.value=300+(m%12)*70;f.Q.value=1.2;dur=0.22;lvl=0.25;}
  g.gain.setValueAtTime(lvl*vel,t);g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  src.connect(f);f.connect(g);src.start(t,Math.random()*0.5);src.stop(t+dur+0.02);
  syn.voices.push({o:src,end:t+dur+0.02});
}
function synTick(){
  const s=curSong();
  if(!ctx||!play.on||!synOn(s)||!N.synG)return;
  const pos=songPos(),until=pos+0.4,a=s.midiBack;
  while(syn.next<a.length&&a[syn.next].s<until){
    const n=a[syn.next++];
    if(n.e<pos)continue;
    synVoice(n,play.startCtx+n.s,play.startCtx+n.e);
  }
  const now=ctx.currentTime;syn.voices=syn.voices.filter(v=>v.end>now);
}
setInterval(synTick,60);

/* ---------- Mitlaufender Liedtext ---------- */
let karaKey='';
function karaoke(){
  const s=curSong(),box=$('kara');
  if(!s||!s.lyr){if(!box.hidden)box.hidden=true;return;}
  box.hidden=false;
  const p=songPos()-heardOff()+0.05,L=s.lyr;
  let li=-1;for(let i=0;i<L.length;i++){if(L[i].t<=p+0.6)li=i;else break;}
  const cur=L[Math.max(0,li)],nxt=L[Math.max(0,li)+1];
  let si=0;if(li>=0)for(const x of cur.s){if(x.t<=p)si++;}
  const key=li+':'+si;
  if(key===karaKey)return;
  karaKey=key;
  $('karaNow').innerHTML=li<0?'<span class="wait">♪ ♪ ♪</span>':cur.s.map((x,i)=>`<span class="${i<si?'sung':''}">${esc(x.x)}</span>`).join('');
  $('karaNext').textContent=li<0?cur.s.map(x=>x.x).join(''):nxt?nxt.s.map(x=>x.x).join(''):'';
}

/* ---------- Liedtext-Suche (LRCLIB, freie Liedtext-Datenbank mit Timing) ---------- */

async function lrcSearch(q){
  const url='https://lrclib.net/api/search?q='+encodeURIComponent(q);
  let r;
  try{r=await fetch(url,{headers:{'Lrclib-Client':'VocalStudio/1.6 (https://hotte1982.github.io/vocal-studio/)'}});}
  catch(e){r=await fetch(url);}
  if(r.status===429)throw new Error('Zu viele Suchen hintereinander – kurz warten und nochmal versuchen.');
  if(!r.ok)throw new Error('Die Liedtext-Suche antwortet gerade nicht ('+r.status+').');
  const j=await r.json();
  return (Array.isArray(j)?j:[]).filter(x=>x&&(x.syncedLyrics||x.plainLyrics));
}
function lrcUI(inp,btn,box,onPick){
  const run=async()=>{
    const q=($(inp).value.trim()||(inp==='nsLrcQ'?$('nsName').value.trim():''));if(!q)return;
    $(box).innerHTML='<p class="hint">Suche läuft …</p>';
    try{
      const res=(await lrcSearch(q)).sort((a,b)=>(b.syncedLyrics?1:0)-(a.syncedLyrics?1:0)).slice(0,12);
      if(!res.length){$(box).innerHTML='<p class="hint">Nichts gefunden. Versuch „Interpret Titel“.</p>';return;}
      $(box).innerHTML=res.map((x,i)=>`<button class="lrc" data-i="${i}"><b>${esc(x.trackName||x.name||'?')}</b><span>${esc(x.artistName||'')}${x.duration?' · '+fmtT(x.duration):''} · ${x.syncedLyrics?'mit Timing':'ohne Timing'}</span></button>`).join('')+'<p class="hint">Liedtexte von lrclib.net</p>';
      $(box).querySelectorAll('button.lrc').forEach(b=>b.addEventListener('click',()=>{
        const x=res[+b.dataset.i];
        const lyr=x.syncedLyrics?parseLRC(x.syncedLyrics):null;
        onPick(x,lyr);
        $(box).innerHTML=`<p class="hint">Gewählt: ${esc(x.artistName||'')} – ${esc(x.trackName||'')}${lyr?' · Text läuft im Takt mit':' · nur Text ohne Timing'}</p>`;
      }));
    }catch(err){$(box).innerHTML=`<p class="hint">${esc(err.message||'Die Liedtext-Suche ist gerade nicht erreichbar.')}</p>`;}
  };
  $(btn).addEventListener('click',run);
  $(inp).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();run();}});
}
lrcUI('nsLrcQ','nsLrcBtn','nsLrcRes',(x,lyr)=>{
  if(!draft)return;
  if(lyr)draft.lyr=lyr;
  if(!lyr&&x.plainLyrics&&!$('nsLyrics').value)$('nsLyrics').value=x.plainLyrics;
  if(!$('nsName').value)$('nsName').value=(x.artistName?x.artistName+' – ':'')+(x.trackName||'');
});
lrcUI('sLrcQ','sLrcBtn','sLrcRes',(x,lyr)=>{
  const s=curSong();if(!s)return;
  if(lyr)s.lyr=lyr;else if(x.plainLyrics){s.lyrics=x.plainLyrics;}
  if(!s.dur&&x.duration)s.dur=x.duration;
  if(!memOnly&&!s.temp)DB.put(s).catch(()=>{});
  selectSong(s.id);
});
$('sLrcToggle').addEventListener('click',()=>{
  const p=$('sLrc');p.hidden=!p.hidden;
  const s=curSong();if(!p.hidden&&s&&!$('sLrcQ').value)$('sLrcQ').value=s.name;
});
$('nsYtFind').addEventListener('click',()=>{
  const q=($('nsName').value.trim()||'')+' karaoke';
  window.open('https://www.youtube.com/results?search_query='+encodeURIComponent(q),'_blank','noopener');
});

/* ---------- Sammel-Import von Karaoke-Dateien ---------- */
function songFromMidi(res,mi,name){
  const notes=mi>=0?res.tracks[mi].notes:[];
  const k=notes.length?keyOfNotes(notes):{k:S.key,s:S.scale};
  const back=[];res.tracks.forEach((t,i)=>{if(i!==mi)back.push(...t.all);});
  back.sort((a,b)=>a.s-b.s);
  let dur=notes.length?notes[notes.length-1].e+1:0;
  for(const n of back)dur=Math.max(dur,n.e+1);
  return {id:'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name:name,notes:notes,key:k.k,scale:k.s,lyrics:'',backing:null,yt:null,dur:dur,sync:0,lyr:res.lyr||null,midiBack:back.length?back:null};
}
$('importBtn').addEventListener('click',()=>$('importFiles').click());
$('importFiles').addEventListener('change',async e=>{
  const files=[...(e.target.files||[])];e.target.value='';
  if(!files.length)return;
  let ok=0,bad=[];
  for(let i=0;i<files.length;i++){
    const f=files[i];
    $('importInfo').textContent=`Importiere ${i+1} von ${files.length}: ${f.name}`;
    try{
      const res=parseMidi(await f.arrayBuffer());
      const mi=pickMelody(res);
      if(mi<0)throw new Error('keine Melodie');
      const name=res.title||f.name.replace(/\.[^.]+$/,'').replace(/[_]+/g,' ');
      const s=songFromMidi(res,mi,name);
      if(!memOnly){try{await DB.put(s);}catch(err){memOnly=true;}}
      songs.push(s);ok++;
    }catch(err){bad.push(f.name);}
    await new Promise(r=>setTimeout(r,0));
  }
  songs.sort((a,b)=>a.name.localeCompare(b.name,'de'));
  renderSongSel();
  $('importInfo').textContent=`${ok} Song${ok===1?'':'s'} importiert.`+(bad.length?` Nicht lesbar: ${bad.slice(0,5).join(', ')}${bad.length>5?' …':''}`:'');
  if(memOnly)msg('Die Songs konnten nicht dauerhaft gespeichert werden und sind nach dem Neuladen weg.');
});
$('songFind').addEventListener('input',()=>renderSongSel());

/* ---------- MP3-Export (lamejs, 320 kbit/s) ---------- */



/* ---------- Online-Bibliothek (Karaoke-Dateien im eigenen GitHub-Repo) ---------- */
const LIB=(()=>{
  const h=location.hostname,parts=location.pathname.split('/').filter(Boolean);
  if(/\.github\.io$/i.test(h)&&parts.length)return {owner:h.split('.')[0],repo:parts[0]};
  return {owner:'Hotte1982',repo:'vocal-studio'};
})();
let libList=null;
async function libLoad(){
  $('libInfo').textContent='Bibliothek wird geladen …';
  try{
    const r=await fetch(`https://api.github.com/repos/${LIB.owner}/${LIB.repo}/contents/songs`);
    if(r.status===404){libList=[];$('libInfo').textContent='Im Repo gibt es noch keinen Ordner „songs“.';libRender();return;}
    if(!r.ok)throw new Error('GitHub antwortet nicht ('+r.status+').');
    const j=await r.json();
    libList=(Array.isArray(j)?j:[]).filter(f=>f.type==='file'&&/\.(kar|midi?)$/i.test(f.name)).sort((a,b)=>a.name.localeCompare(b.name,'de'));
    $('libInfo').textContent=libList.length?`${libList.length} Karaoke-Datei${libList.length===1?'':'en'} online`:'Der Ordner „songs“ ist noch leer.';
    libRender();
  }catch(e){$('libInfo').textContent=e.message||'Die Bibliothek ist gerade nicht erreichbar.';}
}
function libRender(){
  const q=($('libFind').value||'').trim().toLowerCase();
  const list=(libList||[]).filter(f=>!q||f.name.toLowerCase().includes(q)).slice(0,200);
  $('libRes').innerHTML=list.map((f,i)=>`<button class="lrc" data-n="${esc(f.name)}"><b>${esc(f.name.replace(/\.[^.]+$/,'').replace(/[_]+/g,' '))}</b><span>${Math.max(1,Math.round(f.size/1024))} KB · antippen zum Laden</span></button>`).join('');
  $('libRes').querySelectorAll('button.lrc').forEach(b=>b.addEventListener('click',()=>{
    const f=libList.find(x=>x.name===b.dataset.n);if(f)libOpen(f.download_url,f.name);
  }));
}
async function libOpen(url,fname){
  $('libInfo').textContent='Lade '+fname+' …';
  try{
    const r=await fetch(url);
    if(!r.ok)throw new Error('Datei nicht erreichbar ('+r.status+').');
    const res=parseMidi(await r.arrayBuffer());
    const mi=pickMelody(res);
    if(mi<0)throw new Error('In der Datei wurde keine Melodie gefunden.');
    const s=songFromMidi(res,mi,res.title||fname.replace(/\.[^.]+$/,'').replace(/[_]+/g,' '));
    s.temp=true;s.src=url;
    songs=songs.filter(x=>!(x.temp&&x.src===url));
    songs.push(s);songs.sort((a,b)=>a.name.localeCompare(b.name,'de'));
    S.song=s.id;renderSongSel();selectSong(s.id);
    $('libInfo').textContent=`„${s.name}“ geladen – nur vorübergehend. Mit „In meine Songs speichern“ behältst du ihn.`;
  }catch(e){
    $('libInfo').textContent=(e instanceof TypeError?'Diese Adresse lässt keinen Zugriff aus dem Browser zu. Direkte Links zu GitHub (raw) funktionieren.':e.message);
  }
}
$('libToggle').addEventListener('click',()=>{const p=$('libPanel');p.hidden=!p.hidden;if(!p.hidden&&!libList)libLoad();});
$('libReload').addEventListener('click',libLoad);
$('libFind').addEventListener('input',libRender);
$('libUrlBtn').addEventListener('click',()=>{const u=$('libUrl').value.trim();if(/^https?:\/\//i.test(u))libOpen(u,decodeURIComponent(u.split('/').pop().split('?')[0])||'Song');});
$('keepSong').addEventListener('click',async()=>{
  const s=curSong();if(!s||!s.temp)return;
  delete s.temp;
  if(!memOnly){try{await DB.put(s);}catch(e){memOnly=true;}}
  selectSong(s.id);
  $('libInfo').textContent=`„${s.name}“ ist jetzt in deinen Songs gespeichert.`;
});
$('libRepo').textContent=`github.com/${LIB.owner}/${LIB.repo} → Ordner „songs“`;

/* ---------- Bluetooth-/Lautsprecher-Verzögerung ---------- */
function paintBt(){const el=$('btComp'),v=S.btComp||0;el.value=v;el.style.setProperty('--p',(v/5)+'%');$('v_btComp').textContent=v?v+' ms':'aus';}
paintBt();
$('btComp').addEventListener('input',e=>{S.btComp=+e.target.value;paintBt();save();showLatency();sendSong();});
let btm=null;
$('btMeasure').addEventListener('click',()=>{
  const AC=window.AudioContext||window.webkitAudioContext;
  const c=ctx||new AC();c.resume&&c.resume();
  const t0=c.currentTime+1.0,per=0.6,n=12,p0=performance.now(),c0=c.currentTime;
  for(let i=0;i<n;i++){
    const o=c.createOscillator(),g=c.createGain(),t=t0+i*per;
    o.frequency.value=i%4===0?1500:1000;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(0.6,t+0.003);g.gain.exponentialRampToValueAtTime(0.001,t+0.06);
    o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+0.08);
  }
  btm={c:c,own:c!==ctx,taps:[],clicks:[...Array(n)].map((_,i)=>p0+(t0-c0+i*per)*1000),end:p0+(t0-c0+n*per+1)*1000};
  $('btPanel').hidden=false;$('btInfo').textContent='Gleich geht es los …';
  setTimeout(btFinish,(t0-c0+n*per+1.2)*1000);
});
$('btTap').addEventListener('pointerdown',e=>{
  e.preventDefault();if(!btm)return;
  btm.taps.push(performance.now());$('btInfo').textContent=btm.taps.length+' getippt';
});
function btFinish(){
  const m=btm;btm=null;if(!m)return;
  if(m.own)try{m.c.close();}catch(e){}
  const d=[];
  for(const t of m.taps){
    let best=null;for(const c of m.clicks){const x=t-c;if(x>=-100&&x<500)best=x;}
    if(best!==null)d.push(best);
  }
  if(d.length<6){$('btInfo').textContent='Zu wenige Tipper erkannt – bitte nochmal messen.';return;}
  d.sort((a,b)=>a-b);
  const med=d[d.length>>1],v=Math.max(0,Math.min(500,Math.round(med/10)*10));
  S.btComp=v;paintBt();save();showLatency();sendSong();
  $('btInfo').textContent=`Gemessen: etwa ${v} ms. Eingestellt – du kannst den Wert mit dem Regler noch anpassen.`;
}

/* ---------- Rückkopplungs-Schutz ---------- */
const fb={cand:-1,cnt:0,hits:[],buf:null,duck:0};
function fbReset(){if(!N.fbF)return;for(const x of N.fbF){x.on=false;x.hz=0;x.f.gain.setTargetAtTime(0,ctx.currentTime,0.05);}fbInfo();}
function fbInfo(){
  const n=N.fbF?N.fbF.filter(x=>x.on).length:0;
  $('fbInfo').innerHTML=S.fbOn===false?'Aus – Pfeifen wird nicht automatisch unterdrückt.':n?`${n} Pfeif-Frequenz${n===1?'':'en'} herausgefiltert (${N.fbF.filter(x=>x.on).map(x=>Math.round(x.hz)+' Hz').join(', ')}). <button id="fbReset" type="button">Zurücksetzen</button>`:'Aktiv – erkennt Pfeifen und filtert genau diese Frequenz heraus.';
  const b=$('fbReset');if(b)b.addEventListener('click',fbReset);
}
function fbTick(){
  if(!ctx||!N.fbAn||S.fbOn===false)return;
  const an=N.fbAn,n=an.frequencyBinCount,sr=ctx.sampleRate;
  if(!fb.buf||fb.buf.length!==n)fb.buf=new Float32Array(n);
  const d=fb.buf;an.getFloatFrequencyData(d);
  const hz=sr/an.fftSize,lo=Math.ceil(120/hz),hi=Math.min(n-2,Math.floor(9000/hz));
  let mx=-200,mi=-1,sum=0,cnt=0;
  for(let i=lo;i<=hi;i++){const v=d[i];if(v>mx){mx=v;mi=i;}sum+=v;cnt++;}
  const avg=sum/cnt;
  let tonal=false;
  if(mi>0&&mx>-45&&mx-avg>32){
    // Reiner Ton? Stimme hat starke Obertöne bzw. Grundton darunter
    const lvl=k=>{let m=-200;for(let j=Math.round(k)-2;j<=Math.round(k)+2;j++)if(j>0&&j<n&&d[j]>m)m=d[j];return m;};
    const h2=lvl(mi*2),h3=lvl(mi*3),sub=lvl(mi/2),sub3=lvl(mi/3);
    tonal=h2<mx-28&&h3<mx-30&&sub<mx-28&&sub3<mx-30;
  }
  if(tonal&&Math.abs(mi-fb.cand)<=1)fb.cnt++;else{fb.cand=tonal?mi:-1;fb.cnt=tonal?1:0;}
  if(fb.cnt>=5){
    const a=d[mi-1],b=d[mi],c=d[mi+1],den=a-2*b+c,off=den?0.5*(a-c)/den:0,f=(mi+off)*hz;
    let slot=N.fbF.find(x=>x.on&&Math.abs(x.hz-f)<f*0.03);
    if(slot){slot.f.gain.setTargetAtTime(Math.max(-40,slot.f.gain.value-6),ctx.currentTime,0.01);}
    else{
      slot=N.fbF.find(x=>!x.on)||N.fbF.reduce((o,x)=>x.t<o.t?x:o);
      slot.on=true;slot.hz=f;slot.f.frequency.setValueAtTime(f,ctx.currentTime);slot.f.gain.setTargetAtTime(-24,ctx.currentTime,0.01);
    }
    slot.t=performance.now();fb.cand=-1;fb.cnt=0;
    const now=performance.now();fb.hits=fb.hits.filter(t=>now-t<3000);fb.hits.push(now);
    if(fb.hits.length>=3&&N.mon){
      // Notbremse: Mithören kurz deutlich leiser
      fb.duck=now+4000;N.mon.gain.setTargetAtTime(0.25*(S.monOn&&S.monSrc!=='dry'?1:0),ctx.currentTime,0.02);N.monDry.gain.setTargetAtTime(0.25*(S.monOn&&S.monSrc==='dry'?1:0),ctx.currentTime,0.02);
      msg('Starke Rückkopplung erkannt – Mithören kurz leiser gestellt. Tipp: Lautsprecher weiter weg vom Mikrofon oder Kopfhörer nutzen.');
    }
    fbInfo();
  }
  if(fb.duck&&performance.now()>fb.duck){fb.duck=0;apply();}
}
setInterval(fbTick,50);
$('fbOn').addEventListener('change',e=>{S.fbOn=e.target.checked;save();if(!S.fbOn)fbReset();fbInfo();});
fbInfo();

loadSongs();
requestAnimationFrame(loop);
}
