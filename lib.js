// Vocal Studio – Hilfsfunktionen: MIDI/Karaoke lesen, Liedtexte, WAV/MP3
const PMIN=[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
const PMAJ=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
let lameP=null;
function curve(k){const n=2048,c=new Float32Array(n),t=Math.tanh(k);for(let i=0;i<n;i++){const x=i/(n-1)*2-1;c[i]=Math.tanh(k*x)/t;}return c;}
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
function ytId(u){
  u=(u||'').trim();
  const m=u.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);
  if(m)return m[1];
  return /^[\w-]{11}$/.test(u)?u:null;
}
function melAtMain(a,p){
  let lo=0,hi=a.length-1,i=-1;
  while(lo<=hi){const m=(lo+hi)>>1;if(a[m].s<=p){i=m;lo=m+1;}else hi=m-1;}
  return i>=0&&p<a[i].e?a[i].m:null;
}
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
function keyOfNotes(ns){
  const h=new Array(12).fill(0);
  for(const n of ns)h[((n.m%12)+12)%12]+=n.e-n.s;
  return bestKey(h);
}
function parseMidi(ab){
  const d=new DataView(ab);let p=0;
  const str=n=>{let s='';for(let i=0;i<n;i++)s+=String.fromCharCode(d.getUint8(p++));return s;};
  const u32=()=>{const v=d.getUint32(p);p+=4;return v;},u16=()=>{const v=d.getUint16(p);p+=2;return v;};
  if(str(4)!=='MThd')throw new Error('Das ist keine MIDI-Datei.');
  const hl=u32();u16();const nt=u16(),div=u16();p=8+hl;
  if(div&0x8000)throw new Error('Dieses MIDI-Zeitformat wird nicht unterstützt.');
  const tracks=[],tempos=[],lyr5=[],lyr1=[];
  const txt=(o,n)=>{const b=new Uint8Array(ab,o,n);try{return new TextDecoder('utf-8',{fatal:true}).decode(b);}catch(e){return new TextDecoder('windows-1252').decode(b);}};
  for(let t=0;t<nt&&p+8<=d.byteLength;t++){
    const id=str(4),len=u32(),end=Math.min(d.byteLength,p+len);
    if(id!=='MTrk'){p=end;continue;}
    let tick=0,run=0,name='';const ev=[],on={},prog=new Array(16).fill(0);
    const vlq=()=>{let v=0,b;do{b=d.getUint8(p++);v=v*128+(b&0x7f);}while(b&0x80&&p<end);return v;};
    while(p<end){
      tick+=vlq();
      let st=d.getUint8(p);
      if(st<0x80)st=run;else{p++;if(st<0xF0)run=st;}
      const ty=st&0xF0,ch=st&0x0F;
      if(st===0xFF){
        const mt=d.getUint8(p++),ml=vlq();
        if(mt===0x51)tempos.push({tick:tick,us:(d.getUint8(p)<<16)|(d.getUint8(p+1)<<8)|d.getUint8(p+2)});
        else if(mt===0x03&&!name)name=txt(p,ml);
        else if(mt===0x05)lyr5.push({tick:tick,x:txt(p,ml)});
        else if(mt===0x01)lyr1.push({tick:tick,x:txt(p,ml)});
        p+=ml;
      }else if(st===0xF0||st===0xF7){p+=vlq();}
      else if(ty===0x90||ty===0x80){
        const k=d.getUint8(p++),v=d.getUint8(p++),key=ch*128+k;
        if(ty===0x90&&v>0)(on[key]=on[key]||[]).push({tick:tick,v:v});
        else{const a=on[key];if(a&&a.length){const o=a.shift();ev.push({s:o.tick,e:tick,m:k,ch:ch,v:o.v,pg:prog[ch]});}}
      }else if(ty===0xC0){prog[ch]=d.getUint8(p);p+=1;}
      else if(ty===0xD0)p+=1;
      else p+=2;
    }
    p=end;
    if(ev.length)tracks.push({name:name.replace(/\0/g,'').trim(),ev:ev});
  }
  tempos.sort((a,b)=>a.tick-b.tick);
  const sec=tk=>{let t=0,lt=0,us=500000;for(const x of tempos){if(x.tick>tk)break;t+=(x.tick-lt)*us/div/1e6;lt=x.tick;us=x.us;}return t+(tk-lt)*us/div/1e6;};
  const r3=v=>Math.round(v*1000)/1000;
  // Liedtext: Lyric-Events bevorzugt, sonst Text-Events (.kar), ohne @-Kopfzeilen
  let raw=lyr5.filter(l=>l.x.trim()).length>3?lyr5:lyr1.filter(l=>!/^@/.test(l.x)&&!/^%/.test(l.x));
  const syl=raw.map(l=>({t:r3(sec(l.tick)),x:l.x})).sort((a,b)=>a.t-b.t);
  const out=tracks.map((tr,i)=>{
    const all=tr.ev.map(e=>({s:r3(sec(e.s)),e:r3(sec(e.e)),m:e.m,ch:e.ch,v:e.v,pg:e.pg})).sort((a,b)=>a.s-b.s);
    return {name:tr.name||('Spur '+(i+1)),drum:tr.ev.every(e=>e.ch===9),all:all,notes:monoNotes(all.map(n=>({s:n.s,e:n.e,m:n.m})))};
  });
  const title=lyr1.filter(l=>/^@T/.test(l.x)).map(l=>l.x.slice(2).trim()).filter(Boolean).slice(0,2).join(' – ');
  return {tracks:out,lyr:karLines(syl),title:title};
}
function karLines(syl){
  const lines=[];let cur=null;
  const nl=()=>{if(cur&&cur.s.length)lines.push(cur);cur=null;};
  for(const s of syl){
    let x=s.x.replace(/\r\n?/g,'\n');
    if(/^[\/\\]/.test(x)){nl();x=x.slice(1);}
    const parts=x.split('\n');
    parts.forEach((part,i)=>{
      if(i>0)nl();
      if(part){if(!cur)cur={t:s.t,s:[]};cur.s.push({t:s.t,x:part});}
    });
    if(/\n$/.test(x))nl();
  }
  nl();
  return lines.length?lines:null;
}
function pickMelody(res){
  const c=res.tracks.map((t,i)=>({t:t,i:i})).filter(o=>!o.t.drum&&o.t.notes.length);
  if(!c.length)return -1;
  if(res.lyr){
    const times=[];res.lyr.forEach(l=>l.s.forEach(s=>times.push(s.t)));
    let best=null;
    for(const o of c){
      const st=o.t.notes.map(n=>n.s);let hit=0,j=0;
      for(const t of times){while(j<st.length&&st[j]<t-0.08)j++;if(j<st.length&&Math.abs(st[j]-t)<=0.08)hit++;}
      if(!best||hit>best.h)best={h:hit,i:o.i};
    }
    if(best&&best.h>=Math.min(10,times.length*0.3))return best.i;
  }
  const nm=c.find(o=>/melod|vocal|voice|gesang|stimme|lead|singer|melodie/i.test(o.t.name));
  if(nm)return nm.i;
  return c.reduce((a,o)=>o.t.notes.length>a.t.notes.length?o:a).i;
}
function monoNotes(ns){
  ns.sort((a,b)=>a.s-b.s||b.m-a.m);
  const r=[];
  for(const n of ns){
    if(n.e-n.s<0.03)continue;
    const l=r[r.length-1];
    if(l&&l.e>n.s){
      if(n.s-l.s<0.03){if(n.m>l.m)r[r.length-1]={...n};continue;}
      l.e=n.s;
    }
    r.push({s:+n.s.toFixed(3),e:+n.e.toFixed(3),m:n.m});
  }
  return r.filter(n=>n.e-n.s>=0.03);
}
function segment(tr){
  const T=[],M=[];
  for(let i=0;i<tr.length;i+=2){T.push(tr[i]);M.push(tr[i+1]);}
  const sm=M.map((v,i)=>{
    if(isNaN(v))return NaN;
    const w=[];for(let k=-2;k<=2;k++){const u=M[i+k];if(u!==undefined&&!isNaN(u))w.push(u);}
    w.sort((a,b)=>a-b);return w[w.length>>1];
  });
  const notes=[];let cur=null;
  const close=(c,e)=>{if(e-c.s>=0.08){const v=c.vals.slice().sort((a,b)=>a-b);notes.push({s:+c.s.toFixed(3),e:+e.toFixed(3),m:Math.round(v[v.length>>1])});}};
  for(let i=0;i<sm.length;i++){
    const v=sm[i],t=T[i];
    if(isNaN(v)){if(cur){close(cur,t);cur=null;}continue;}
    if(!cur){cur={s:t,vals:[v],r:Math.round(v),p:null};continue;}
    if(Math.abs(v-cur.r)<0.65){cur.vals.push(v);cur.p=null;continue;}
    const r=Math.round(v);
    if(!cur.p||cur.p.r!==r)cur.p={r:r,s:t,vals:[]};
    cur.p.vals.push(v);
    if(t-cur.p.s>=0.06){const p=cur.p;close(cur,p.s);cur={s:p.s,vals:p.vals,r:p.r,p:null};}
  }
  if(cur&&T.length)close(cur,T[T.length-1]);
  const out=[];
  for(const n of notes){const l=out[out.length-1];if(l&&l.m===n.m&&n.s-l.e<0.06)l.e=n.e;else out.push(n);}
  return out;
}
function parseLRC(txt){
  const rows=[];
  for(const row of String(txt||'').split(/\r?\n/)){
    const tags=[...row.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
    if(!tags.length)continue;
    const text=row.replace(/\[[^\]]*\]/g,'').trim();
    for(const t of tags)rows.push({t:+t[1]*60+parseFloat(t[2].replace(':','.')),x:text});
  }
  rows.sort((a,b)=>a.t-b.t);
  const out=[];
  rows.forEach((r,i)=>{
    if(!r.x)return;
    const next=rows[i+1]?rows[i+1].t:r.t+5;
    const words=r.x.match(/\S+\s*/g)||[r.x];
    const total=words.reduce((a,w)=>a+w.length,0);
    const span=Math.max(0.6,Math.min(next-r.t-0.15,total*0.1));
    let acc=0;
    out.push({t:Math.round(r.t*1000)/1000,s:words.map(w=>{const t=r.t+span*acc/total;acc+=w.length;return {t:Math.round(t*1000)/1000,x:w};})});
  });
  return out.length?out:null;
}
function wavBlob(chs,len,sr){
  const nc=chs.length,buf=new ArrayBuffer(44+len*nc*2),d=new DataView(buf);
  const ws=(o,s)=>{for(let i=0;i<s.length;i++)d.setUint8(o+i,s.charCodeAt(i));};
  ws(0,'RIFF');d.setUint32(4,36+len*nc*2,true);ws(8,'WAVE');ws(12,'fmt ');
  d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,nc,true);d.setUint32(24,sr,true);
  d.setUint32(28,sr*nc*2,true);d.setUint16(32,nc*2,true);d.setUint16(34,16,true);ws(36,'data');d.setUint32(40,len*nc*2,true);
  let o=44;const idx=new Array(nc).fill(0),pos=new Array(nc).fill(0);
  for(let i=0;i<len;i++){
    for(let c=0;c<nc;c++){
      let blk=chs[c][idx[c]];
      if(pos[c]>=blk.length){idx[c]++;pos[c]=0;blk=chs[c][idx[c]];}
      let v=blk[pos[c]++];v=v>1?1:v<-1?-1:v;
      d.setInt16(o,v<0?v*0x8000:v*0x7FFF,true);o+=2;
    }
  }
  return new Blob([buf],{type:'audio/wav'});
}
function loadLame(){
  if(window.lamejs)return Promise.resolve();
  if(lameP)return lameP;
  const urls=['https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js','https://cdnjs.cloudflare.com/ajax/libs/lamejs/1.2.1/lame.min.js'];
  lameP=new Promise((res,rej)=>{
    const tryUrl=i=>{
      if(i>=urls.length){lameP=null;rej(new Error('Der MP3-Baustein konnte nicht geladen werden. Internetverbindung prüfen.'));return;}
      const sc=document.createElement('script');sc.src=urls[i];
      sc.onload=()=>window.lamejs?res():tryUrl(i+1);
      sc.onerror=()=>tryUrl(i+1);
      document.head.appendChild(sc);
    };
    tryUrl(0);
  });
  return lameP;
}
async function encodeMp3(take,prog){
  await loadLame();
  const enc=new lamejs.Mp3Encoder(2,take.sr,320),out=[],B=1152;
  const l16=new Int16Array(B),r16=new Int16Array(B);
  const toI=(v)=>{v=v>1?1:v<-1?-1:v;return v<0?v*0x8000:v*0x7FFF;};
  let ci=0,pi=0,done=0,n=0;
  const L=take.L,R=take.R;
  while(ci<L.length){
    let k=0;
    while(k<B&&ci<L.length){
      const a=L[ci],b=R[ci];
      const m=Math.min(B-k,a.length-pi);
      for(let j=0;j<m;j++){l16[k+j]=toI(a[pi+j]);r16[k+j]=toI(b[pi+j]);}
      k+=m;pi+=m;
      if(pi>=a.length){ci++;pi=0;}
    }
    const buf=enc.encodeBuffer(k<B?l16.subarray(0,k):l16,k<B?r16.subarray(0,k):r16);
    if(buf.length)out.push(new Uint8Array(buf));
    done+=k;
    if(++n%200===0){prog(done/take.len);await new Promise(r=>setTimeout(r,0));}
  }
  const end=enc.flush();if(end.length)out.push(new Uint8Array(end));
  prog(1);
  return new Blob(out,{type:'audio/mpeg'});
}
