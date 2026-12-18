// Vocal Studio – Tonerkennung und Tonkorrektur (PSOLA)
/*CORE-START*/
class PitchCore{
  constructor(sr,fmin){
    this.sr=sr;
    this.N=32768;this.M=this.N-1;
    this.inBuf=new Float32Array(this.N);
    this.acc=new Float32Array(this.N);
    this.ws=new Float32Array(this.N);
    this.pos=0;
    this.fmin=fmin||75;this.fmax=1100;
    this.Tmax=Math.ceil(sr/this.fmin);
    this.L=2*this.Tmax+32;
    this.dec=Math.max(1,Math.round(sr/22050));
    this.dsr=sr/this.dec;
    this.W=Math.round(this.dsr*0.02);
    this.tauMax=Math.ceil(this.dsr/this.fmin);
    this.tauMin=Math.max(2,Math.floor(this.dsr/this.fmax));
    this.F=this.W+this.tauMax+2;
    this.dN=8192;this.dM=this.dN-1;this.dBuf=new Float32Array(this.dN);this.dPos=0;
    this.decSum=0;this.decCnt=0;
    this.frame=new Float32Array(this.F);
    this.cm=new Float32Array(this.tauMax+2);
    this.hop=Math.round(this.dsr*0.008);this.hopCnt=0;
    this.hist=[];
    this.shift=0;this.note=-1;this.voiced=false;
    this.anaMark=0;this.nextSynth=this.L;
    this.gateGain=1;this.gateHold=0;
    this.allowed=[true,false,true,false,true,true,false,true,false,true,false,true];
    this.strength=0.85;this.speed=40;this.transpose=0;this.gate=-100;this.bypass=false;this.chan=0;
    this.last={f:0,midi:0,note:-1,shift:0,voiced:false,db:-100};
    this.msgT=0;this.post=null;
    this.mel=null;this.melOn=false;this.songStart=-1;this.syncOff=0;this.now=null;this.track=null;
  }
  melAt(p){
    const a=this.mel;if(!a||!a.length)return null;
    let lo=0,hi=a.length-1,i=-1;
    while(lo<=hi){const m=(lo+hi)>>1;if(a[m].s<=p){i=m;lo=m+1;}else hi=m-1;}
    if(i>=0&&p<a[i].e)return a[i].m;
    if(i>=0&&p-a[i].e<0.12)return a[i].m;
    if(i+1<a.length&&a[i+1].s-p<0.08)return a[i+1].m;
    return null;
  }
  set(d){for(const k in d)this[k]=d[k];}
  nearest(m){
    const r=Math.round(m);let best=r,bd=99;
    for(let d=-6;d<=6;d++){const c=r+d;if(this.allowed[((c%12)+12)%12]){const dd=Math.abs(m-c);if(dd<bd){bd=dd;best=c;}}}
    return best;
  }
  detect(tNow){
    const F=this.F,W=this.W,tm=this.tauMax,f=this.frame,b=this.dBuf,dM=this.dM,cm=this.cm;
    const st=this.dPos-F;
    for(let i=0;i<F;i++)f[i]=b[(st+i)&dM];
    let en=0;for(let i=0;i<W;i++)en+=f[i]*f[i];
    const db=10*Math.log10(en/W+1e-12);
    let run=0;cm[0]=1;
    for(let tau=1;tau<=tm;tau++){
      let s=0;
      for(let j=0;j<W;j++){const d=f[j]-f[j+tau];s+=d*d;}
      run+=s;cm[tau]=run>0?s*tau/run:1;
    }
    let tau=-1;
    for(let t=this.tauMin;t<tm;t++){
      if(cm[t]<0.15){while(t+1<tm&&cm[t+1]<cm[t])t++;tau=t;break;}
    }
    if(tau<0){
      let mv=1,mt=-1;
      for(let t=this.tauMin;t<tm;t++)if(cm[t]<mv){mv=cm[t];mt=t;}
      if(mv<0.25)tau=mt;
    }
    let voiced=tau>0&&db>Math.max(this.gate,-62);
    let freq=0,midi=0;
    if(voiced){
      let tt=tau;
      if(tau>1&&tau<tm){const a=cm[tau-1],c0=cm[tau],c=cm[tau+1],den=a-2*c0+c;if(Math.abs(den)>1e-9)tt=tau+0.5*(a-c)/den;}
      freq=this.dsr/tt;
      if(freq<this.fmin||freq>this.fmax)voiced=false;
    }
    let target=this.transpose,mn=null;
    if(this.melOn&&this.mel&&this.songStart>=0&&this.now)mn=this.melAt(this.now()-this.songStart-this.syncOff-F*this.dec/2/this.sr);
    if(voiced){
      midi=69+12*Math.log2(freq/440);
      let n=this.note;
      if(mn!==null)n=mn+12*Math.round((midi-mn)/12);
      else{
        const best=this.nearest(midi);
        if(n<0||!this.allowed[((n%12)+12)%12]||Math.abs(midi-best)+0.25<Math.abs(midi-n)||Math.abs(midi-n)>1.5)n=best;
      }
      this.note=n;
      target=(n-midi)*this.strength+this.transpose;
    }else this.note=-1;
    if(this.bypass)target=0;
    const dt=this.hop/this.dsr*1000;
    const al=this.speed<=1?1:1-Math.exp(-dt/this.speed);
    this.shift+=(target-this.shift)*al;
    this.voiced=voiced;
    const T=voiced?this.sr/freq:this.sr/170;
    const tc=tNow-Math.round(F*this.dec/2);
    if(this.track){this.track.push(tc/this.sr,voiced?midi:NaN);return;}
    this.hist.push({t:tc,T:T,ratio:Math.pow(2,this.shift/12),voiced:voiced});
    if(this.hist.length>64)this.hist.shift();
    this.last={f:freq,midi:midi,note:voiced?this.note:-1,shift:this.shift,voiced:voiced,db:db,mel:mn};
  }
  lookup(t){
    const h=this.hist;
    if(!h.length)return{T:this.sr/170,ratio:1,voiced:false};
    let r=h[0];
    for(let i=0;i<h.length;i++){if(h[i].t<=t)r=h[i];else break;}
    return r;
  }
  grain(){
    const s=Math.round(this.nextSynth);
    const tgt=s-this.L;
    const h=this.lookup(tgt);
    let T=Math.round(h.T);if(T<16)T=16;if(T>this.Tmax)T=this.Tmax;
    if(this.anaMark>tgt||tgt-this.anaMark>3*T)this.anaMark=tgt;
    while(this.anaMark+T<=tgt)this.anaMark+=T;
    const a=Math.round(this.anaMark);
    const M=this.M,inB=this.inBuf,acc=this.acc,ws=this.ws,w0=Math.PI/T;
    for(let k=-T+1;k<T;k++){
      const w=0.5+0.5*Math.cos(w0*k);
      const j=(s+k)&M;
      acc[j]+=w*inB[(a+k)&M];ws[j]+=w;
    }
    const r=h.voiced?h.ratio:1;
    this.nextSynth+=Math.max(16,T/r);
  }
  analyze(x){this.feed(x,x.length);}
  feed(x,n){
    const M=this.M,t0=this.pos;
    let e=0;
    for(let i=0;i<n;i++){
      const v=x[i];
      this.inBuf[(t0+i)&M]=v;e+=v*v;
      this.decSum+=v;
      if(++this.decCnt>=this.dec){
        this.dBuf[this.dPos&this.dM]=this.decSum/this.dec;this.dPos++;this.decSum=0;this.decCnt=0;
        if(++this.hopCnt>=this.hop){this.hopCnt=0;if(this.dPos>this.F)this.detect(t0+i);}
      }
    }
    this.pos=t0+n;
    return e;
  }
  process(x,out,n){
    const M=this.M,t0=this.pos;
    const e=this.feed(x,n);
    const db=10*Math.log10(e/n+1e-12);
    if(this.gate<=-99||db>this.gate)this.gateHold=Math.round(0.15*this.sr);
    else this.gateHold=Math.max(0,this.gateHold-n);
    const gt=this.gateHold>0?1:0;
    const end=t0+n;let guard=0;
    while(this.nextSynth-this.Tmax<=end&&guard++<128)this.grain();
    for(let i=0;i<n;i++){
      const k=(t0+i)&M,w=this.ws[k];
      const y=this.acc[k]/(w>0.3?w:0.3);
      this.acc[k]=0;this.ws[k]=0;
      this.gateGain+=(gt-this.gateGain)*(gt>this.gateGain?0.01:0.0008);
      out[i]=y*this.gateGain;
    }
    if(this.post&&(this.msgT+=n)>=this.sr/30){this.msgT=0;this.post(this.last);}
  }
}
/*CORE-END*/
