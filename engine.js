import { story, CHARACTERS, BACKGROUNDS, CGS } from "./story.js";

const ASSETS = {
  bgs: {
    city: "assets/bg_rainy_city.jpg",
    library: "assets/bg_library.jpg",
    void: "assets/bg_void.jpg",
    hospital: "assets/bg_hospital.jpg",
  },
  chars: {
    elara: "assets/char_elara.png",
    lir: "assets/char_lir.png",
    doctor: "assets/char_doctor.png",
  },
  cgs: {
    ritual: "assets/cg_ritual.jpg",
    bloodrain: "assets/cg_bloodrain.jpg",
    voidend: "assets/cg_ending_void.jpg",
  }
};

class AudioManager {
  constructor(){
    this.ctx = null;
    this.master = 0.8;
    this.bgmVol = 0.7;
    this.sfxVol = 0.85;
    this.voiceVol = 0.75;
    this.bgmNodes = [];
    this.rainNode = null;
    this.isMuted = false;
    this.enabled = true;
  }
  init(){
    try{
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }catch(e){ this.enabled=false; }
  }
  getVolume(type){
    if(this.isMuted) return 0;
    if(type==='bgm') return this.master * this.bgmVol;
    if(type==='sfx') return this.master * this.sfxVol;
    if(type==='voice') return this.master * this.voiceVol;
    return this.master;
  }
  stopBGM(){
    this.bgmNodes.forEach(n=>{
      try{ n.osc?.stop(); n.gain?.disconnect(); }catch{}
    });
    this.bgmNodes=[];
    if(this.rainNode){ try{this.rainNode.stop()}catch{}; this.rainNode=null; }
  }
  playAmbientForBG(bgKey){
    if(!this.enabled || !this.ctx) return;
    if(this.ctx.state==='suspended') this.ctx.resume();
    this.stopBGM();
    const vol = this.getVolume('bgm');
    if(vol<=0.001) return;

    // create different drones per BG
    const createDrone = (freq, type='sawtooth', detune=0, gain=0.08, lfo=0)=>{
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f = this.ctx.createBiquadFilter();
      f.type='lowpass'; f.frequency.value=650 + Math.random()*500;
      osc.type=type; osc.frequency.value=freq; osc.detune.value=detune;
      g.gain.value=0;
      g.gain.linearRampToValueAtTime(gain*vol, this.ctx.currentTime+1.8);
      osc.connect(f); f.connect(g); g.connect(this.ctx.destination);
      osc.start();
      if(lfo>0){
        const lfoOsc = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        lfoOsc.frequency.value=lfo;
        lfoGain.gain.value=60;
        lfoOsc.connect(lfoGain); lfoGain.connect(f.frequency);
        lfoOsc.start();
        this.bgmNodes.push({osc:lfoOsc});
      }
      this.bgmNodes.push({osc, gain:g});
      return {osc,g};
    };

    if(bgKey==='city'){
      createDrone(55,'sawtooth', -2, 0.06, 0.07);
      createDrone(110.5,'triangle', 3, 0.04, 0.11);
      createDrone(185,'sine', 0, 0.018, 0.04);
      // rain noise approximating via filtered noise osc
      const bufferSize= this.ctx.sampleRate*2;
      const buffer=this.ctx.createBuffer(1,bufferSize,this.ctx.sampleRate);
      const data=buffer.getChannelData(0);
      for(let i=0;i<bufferSize;i++){ data[i]=(Math.random()*2-1)* (Math.random()>0.998? 1.5:0.25); }
      const src=this.ctx.createBufferSource(); src.buffer=buffer; src.loop=true;
      const rainF=this.ctx.createBiquadFilter(); rainF.type='bandpass'; rainF.frequency.value=2300; rainF.Q.value=0.7;
      const rainG=this.ctx.createGain(); rainG.gain.value=0.06*vol;
      src.connect(rainF); rainF.connect(rainG); rainG.connect(this.ctx.destination); src.start();
      this.rainNode=src;
      this.bgmNodes.push({osc:src, gain:rainG});
    } else if(bgKey==='library'){
      createDrone(65,'sawtooth', -5, 0.05, 0.05);
      createDrone(130.8,'sawtooth', 5, 0.03, 0.08);
      createDrone(196,'sine',0,0.02,0.02);
    } else if(bgKey==='hospital'){
      createDrone(44,'sawtooth',0,0.07,0.03);
      createDrone(45.5,'sawtooth',0,0.07,0.03); // beating
      createDrone(220,'sine',-2,0.015,0.13); // fluorescent hum
    } else if(bgKey==='void'){
      createDrone(30,'sine',0,0.09,0.02);
      createDrone(60.5,'triangle',2,0.05,0.04);
      createDrone(120.9,'sine',-3,0.03,0.01);
      createDrone(400,'triangle',0,0.008,0.18);
    }
  }
  playSFX(name){
    if(!this.enabled || !this.ctx) return;
    if(this.ctx.state==='suspended') this.ctx.resume();
    const vol=this.getVolume('sfx');
    if(vol<=0.001) return;
    const now=this.ctx.currentTime;
    if(name==='click'){
      const o=this.ctx.createOscillator(); const g=this.ctx.createGain();
      o.frequency.value=880; o.type='sine';
      g.gain.setValueAtTime(0,now); g.gain.linearRampToValueAtTime(0.18*vol, now+0.01); g.gain.exponentialRampToValueAtTime(0.001, now+0.12);
      o.connect(g); g.connect(this.ctx.destination); o.start(); o.stop(now+0.13);
    } else if(name==='page'){
      const o=this.ctx.createOscillator(); const g=this.ctx.createGain(); const f=this.ctx.createBiquadFilter();
      f.type='bandpass'; f.frequency.value=2500;
      o.frequency.setValueAtTime(1200, now); o.frequency.exponentialRampToValueAtTime(200, now+0.22);
      g.gain.setValueAtTime(0,now); g.gain.linearRampToValueAtTime(0.22*vol, now+0.02); g.gain.linearRampToValueAtTime(0, now+0.28);
      o.connect(f); f.connect(g); g.connect(this.ctx.destination); o.start(); o.stop(now+0.3);
    } else if(name==='heartbeat'){
      const o=this.ctx.createOscillator(); const g=this.ctx.createGain();
      o.frequency.value=45; o.type='sine';
      g.gain.setValueAtTime(0,now); g.gain.linearRampToValueAtTime(0.5*vol, now+0.04); g.gain.linearRampToValueAtTime(0, now+0.35);
      o.connect(g); g.connect(this.ctx.destination); o.start(); o.stop(now+0.4);
    } else if(name==='glitch'){
      for(let i=0;i<4;i++){
        const o=this.ctx.createOscillator(); const g=this.ctx.createGain();
        o.frequency.value= 200 + Math.random()*2000; o.type='square';
        g.gain.setValueAtTime(0,now+i*0.03); g.gain.linearRampToValueAtTime(0.12*vol, now+i*0.03+0.01); g.gain.linearRampToValueAtTime(0, now+i*0.03+0.07);
        o.connect(g); g.connect(this.ctx.destination); o.start(now+i*0.03); o.stop(now+i*0.03+0.08);
      }
    }
  }
}

class ParticleSystem {
  constructor(canvas){
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d');
    this.particles=[];
    this.mode='none';
    this.raf=null;
    this.resize();
    window.addEventListener('resize',()=>this.resize());
  }
  resize(){
    this.canvas.width= window.innerWidth * devicePixelRatio;
    this.canvas.height= window.innerHeight * devicePixelRatio;
    this.canvas.style.width= window.innerWidth+'px';
    this.canvas.style.height= window.innerHeight+'px';
    this.ctx.scale(devicePixelRatio, devicePixelRatio);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
  }
  setMode(mode){
    this.mode=mode;
    this.particles=[];
    if(mode==='rain'){
      for(let i=0;i<140;i++) this.particles.push({
        x:Math.random()*this.w, y:Math.random()*this.h,
        vx: -2 + (Math.random()-0.5)*3, vy:8+Math.random()*12,
        len:12+Math.random()*20, op:0.15+Math.random()*0.5
      });
    } else if(mode==='dust'){
      for(let i=0;i<60;i++) this.particles.push({
        x:Math.random()*this.w, y:Math.random()*this.h,
        vx:(Math.random()-0.5)*0.6, vy:(Math.random()-0.5)*0.6,
        r:1+Math.random()*2, op:0.1+Math.random()*0.3, drift:Math.random()*0.02
      });
    } else if(mode==='void'){
      for(let i=0;i<40;i++) this.particles.push({
        x:Math.random()*this.w, y:Math.random()*this.h,
        vx:(Math.random()-0.5)*0.4, vy:(Math.random()-0.5)*0.4,
        r:0.8+Math.random()*1.8, op:0.08+Math.random()*0.25, phase:Math.random()*Math.PI*2
      });
    }
    if(!this.raf) this.loop();
  }
  loop(){
    const ctx=this.ctx;
    ctx.clearRect(0,0,this.w,this.h);
    if(this.mode==='rain'){
      ctx.strokeStyle='rgba(180,200,255,0.6)';
      this.particles.forEach(p=>{
        p.x+=p.vx; p.y+=p.vy;
        if(p.y>this.h){ p.y=-20; p.x=Math.random()*this.w; }
        if(p.x<0) p.x=this.w; if(p.x>this.w) p.x=0;
        ctx.globalAlpha=p.op;
        ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.lineTo(p.x+p.vx*0.9, p.y+p.len); ctx.lineWidth=1; ctx.stroke();
      });
    } else if(this.mode==='dust'){
      this.particles.forEach(p=>{
        p.x+=p.vx + Math.sin(p.y*0.01+ p.drift)*0.3; p.y+=p.vy;
        if(p.x<0)p.x=this.w; if(p.x>this.w)p.x=0; if(p.y<0)p.y=this.h; if(p.y>this.h)p.y=0;
        ctx.globalAlpha=p.op;
        ctx.fillStyle='#e9c78a';
        ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2); ctx.fill();
      });
    } else if(this.mode==='void'){
      const t=Date.now()*0.001;
      this.particles.forEach(p=>{
        p.x+=p.vx; p.y+=p.vy;
        if(p.x<0)p.x=this.w; if(p.x>this.w)p.x=0; if(p.y<0)p.y=this.h; if(p.y>this.h)p.y=0;
        const pulse=0.5+0.5*Math.sin(t + p.phase);
        ctx.globalAlpha=p.op * pulse;
        ctx.fillStyle='#ff2a4a';
        ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2); ctx.fill();
        if(Math.random()>0.996){
          ctx.globalAlpha=0.06;
          ctx.strokeStyle='#ff2a4a';
          ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.lineTo(p.x+(Math.random()-0.5)*120, p.y+(Math.random()-0.5)*120); ctx.stroke();
        }
      });
    }
    ctx.globalAlpha=1;
    this.raf=requestAnimationFrame(()=>this.loop());
  }
}

class VNEngine {
  constructor(){
    // DOM
    this.bgCurrent=document.getElementById('bg-current');
    this.bgNext=document.getElementById('bg-next');
    this.bgLayer=document.getElementById('bg-layer');
    this.particleCanvas=document.getElementById('particle-canvas');
    this.charSlots={
      left:document.getElementById('char-left'),
      center:document.getElementById('char-center'),
      right:document.getElementById('char-right'),
    };
    this.cgLayer=document.getElementById('cg-layer');
    this.cgImg=document.getElementById('cg-img');
    this.cgCaption=document.getElementById('cg-caption');
    this.flashLayer=document.getElementById('flash-layer');
    this.dialogueWrap=document.getElementById('dialogue-wrap');
    this.speakerName=document.getElementById('speaker-name');
    this.speakerSub=document.getElementById('speaker-sub');
    this.dialogueText=document.getElementById('dialogue-text');
    this.dialogueNext=document.getElementById('dialogue-next');
    this.choiceWrap=document.getElementById('choice-wrap');
    this.choiceList=document.getElementById('choice-list');
    this.topBar=document.getElementById('top-bar');
    this.chapterIndicator=document.getElementById('chapter-indicator');
    this.sanityFill=document.getElementById('sanity-fill');
    this.sanityValue=document.getElementById('sanity-value');
    this.mainMenu=document.getElementById('main-menu');
    this.fader=document.getElementById('fader');
    this.overlay=document.getElementById('overlay');
    this.saveScreen=document.getElementById('save-screen');
    this.saveGrid=document.getElementById('save-grid');
    this.prefsScreen=document.getElementById('prefs-screen');
    this.historyScreen=document.getElementById('history-screen');
    this.historyList=document.getElementById('history-list');
    this.galleryScreen=document.getElementById('gallery-screen');
    this.galleryGrid=document.getElementById('gallery-grid');
    this.endingsList=document.getElementById('endings-list');
    this.aboutScreen=document.getElementById('about-screen');
    this.notifWrap=document.getElementById('notif-wrap');
    this.autoInd=document.getElementById('auto-ind');
    this.skipInd=document.getElementById('skip-ind');
    this.menuSanity=document.getElementById('menu-sanity');

    // Engine state
    this.state={
      currentNodeId:null,
      flags:{},
      sanity:85,
      trust_lir:20,
      chapter:"PROLOGUE // RAIN",
      history:[],
      unlockedCGs:new Set(),
      unlockedEndings:new Map(),
      pages:0,
      playtime:0,
      version:1,
    };
    this.prefs={
      blur:2, trans:60, opacity:88, shake:true, grain:true, chromatic:true, vignette:70, fontsize:18,
      sanityVis:true, chapterVis:true, master:80, bgm:70, sfx:85, voice:75, rainfx:true,
      textSpeed:45, autoSpeed:4, autoAfterChoice:false, skipUnread:false, skipSpeed:8, confirm:true,
      fullscreen:false, dyslexia:false, large:false, contrast:false, reduce:false, gore:true,
    };
    this.isTyping=false;
    this.typeQueue='';
    this.typeIndex=0;
    this.typeTimer=null;
    this.autoPlay=false;
    this.skip=false;
    this.quickSaveSlot=null;
    this.canAdvance=true;
    this.saveMode='save';
    this.audio=new AudioManager();
    this.particles=new ParticleSystem(this.particleCanvas);
    this.autoTimer=null;
    this.imageCache=new Map();
    this.isHiddenUI=false;

    this.loadPrefs();
    this.loadGlobalProgress();
    this.bindEvents();
    this.preloadImages();
    this.applyPrefs();
    this.renderMenuBGSlideshow();
    this.showMainMenu();
    this.startPlaytimeTick();
  }

  // ---------- Persistence ----------
  loadPrefs(){
    try{
      const p=JSON.parse(localStorage.getItem('echoes_prefs')||'{}');
      this.prefs={...this.prefs,...p};
    }catch{}
  }
  savePrefs(){
    localStorage.setItem('echoes_prefs', JSON.stringify(this.prefs));
    this.applyPrefs();
  }
  applyPrefs(){
    const r=document.documentElement;
    // display
    this.bgLayer.style.setProperty('--blur', this.prefs.blur+'px');
    this.bgLayer.classList.toggle('blur', this.prefs.blur>0);
    document.getElementById('global-fx').style.opacity = this.prefs.grain ? '1' : '0';
    document.getElementById('chromatic').parentElement.classList.toggle('chroma-on', this.prefs.chromatic);
    document.getElementById('global-fx').querySelector('.vignette').style.opacity = (this.prefs.vignette/100).toString();
    document.getElementById('global-fx').style.display = this.prefs.reduce ? 'none' : 'block';
    document.body.classList.toggle('reduce-motion', this.prefs.reduce);
    document.body.classList.toggle('high-contrast', this.prefs.contrast);
    document.body.classList.toggle('dyslexia', this.prefs.dyslexia);
    document.body.classList.toggle('large-text', this.prefs.large);
    document.body.classList.toggle('gore-off', !this.prefs.gore);
    document.getElementById('sanity-wrap').style.display = this.prefs.sanityVis ? 'flex' : 'none';
    this.chapterIndicator.style.display = this.prefs.chapterVis ? 'inline-block' : 'none';
    this.dialogueWrap.style.opacity = (this.prefs.opacity/100).toString();
    document.getElementById('dialogue-text').style.fontSize = this.prefs.fontsize+'px';
    // audio
    this.audio.master=this.prefs.master/100;
    this.audio.bgmVol=this.prefs.bgm/100;
    this.audio.sfxVol=this.prefs.sfx/100;
    this.audio.voiceVol=this.prefs.voice/100;
    // bind UI values
    this.syncPrefUI();
  }
  syncPrefUI(){
    const setVal=(id,val, suffix='')=>{
      const el=document.getElementById(id); if(el) el.textContent= val+suffix;
    };
    const setRange=(id,key)=>{
      const el=document.getElementById(id); if(el) el.value=this.prefs[key];
    };
    const setToggle=(id,key)=>{
      const el=document.getElementById(id); if(el){ el.classList.toggle('on', !!this.prefs[key]); el.textContent=this.prefs[key]?'ON':'OFF'; }
    };
    setRange('pref-blur','blur'); setVal('val-blur',this.prefs.blur);
    setRange('pref-trans','trans'); setVal('val-trans',this.prefs.trans);
    setRange('pref-opacity','opacity'); setVal('val-opacity',this.prefs.opacity,'%');
    setToggle('pref-shake','shake'); setToggle('pref-grain','grain'); setToggle('pref-chromatic','chromatic');
    setRange('pref-vignette','vignette'); setVal('val-vignette',this.prefs.vignette);
    setRange('pref-fontsize','fontsize'); setVal('val-fontsize',this.prefs.fontsize,'px');
    setToggle('pref-sanity','sanityVis'); setToggle('pref-chapter','chapterVis');
    setRange('pref-master','master'); setVal('val-master',this.prefs.master);
    setRange('pref-bgm','bgm'); setVal('val-bgm',this.prefs.bgm);
    setRange('pref-sfx','sfx'); setVal('val-sfx',this.prefs.sfx);
    setRange('pref-voice','voice'); setVal('val-voice',this.prefs.voice);
    setToggle('pref-rainfx','rainfx');
    setRange('pref-textspeed','textSpeed'); setVal('val-textspeed',this.prefs.textSpeed);
    setRange('pref-autospeed','autoSpeed'); setVal('val-autospeed',this.prefs.autoSpeed);
    setToggle('pref-autochoice','autoAfterChoice'); setToggle('pref-skipunread','skipUnread');
    setRange('pref-skipspeed','skipSpeed'); setVal('val-skipspeed',this.prefs.skipSpeed,'x');
    setToggle('pref-confirm','confirm');
    setToggle('pref-dyslexia','dyslexia'); setToggle('pref-large','large'); setToggle('pref-contrast','contrast'); setToggle('pref-reduce','reduce'); setToggle('pref-gore','gore');
  }
  loadGlobalProgress(){
    try{
      const g=JSON.parse(localStorage.getItem('echoes_global')||'{}');
      this.globalProg=g;
      this.state.unlockedCGs=new Set(g.cgs||[]);
      this.state.unlockedEndings=new Map(g.endings ? Object.entries(g.endings) : []);
      this.state.sanity=g.lastSanity||85;
      this.updateMenuSanity();
    }catch{ this.globalProg={}; }
  }
  saveGlobalProgress(){
    const data={
      cgs:[...this.state.unlockedCGs],
      endings:Object.fromEntries(this.state.unlockedEndings),
      lastSanity:this.state.sanity,
      lastPlay: Date.now(),
    };
    localStorage.setItem('echoes_global', JSON.stringify(data));
    this.updateMenuSanity();
  }
  updateMenuSanity(){
    if(this.menuSanity){
      this.menuSanity.textContent= this.state.sanity!=null ? `${Math.round(this.state.sanity)}%` : '???';
      this.menuSanity.style.color= this.state.sanity<30 ? '#ff2a4a' : this.state.sanity<60 ? '#e9c78a' : '#4ade80';
    }
    this.sanityFill.style.width= `${Math.max(0,Math.min(100,this.state.sanity))}%`;
    this.sanityValue.textContent= `${Math.round(this.state.sanity)}%`;
    if(this.state.sanity<25){
      this.sanityFill.style.background='#ff0033';
      this.sanityValue.style.color='#ff2a4a';
      document.body.classList.add('low-sanity');
    } else {
      this.sanityFill.style.background='';
      this.sanityValue.style.color='';
      document.body.classList.remove('low-sanity');
    }
  }

  // ---------- Assets ----------
  async preloadImages(){
    const urls=[...Object.values(ASSETS.bgs), ...Object.values(ASSETS.chars), ...Object.values(ASSETS.cgs)];
    await Promise.all(urls.map(src=>new Promise(res=>{
      const img=new Image(); img.src=src; img.onload=()=>{ this.imageCache.set(src,true); res(); }; img.onerror=res;
    })));
  }

  // ---------- Menu BG ----------
  renderMenuBGSlideshow(){
    const bgs=this.mainMenu.querySelectorAll('.menu-bg');
    let idx=0;
    setInterval(()=>{
      bgs.forEach(b=>b.classList.remove('active'));
      idx=(idx+1)%bgs.length;
      bgs[idx].classList.add('active');
    }, 6500);
  }

  // ---------- UI Binding ----------
  bindEvents(){
    // click to advance
    const advance=()=>{ if(!this.canAdvance) return; this.handleAdvance(); };
    document.getElementById('dialogue-box').addEventListener('click', advance);
    document.addEventListener('keydown', (e)=>{
      if(e.code==='Space' || e.code==='Enter'){ e.preventDefault(); if(!this.isModalOpen()) advance(); }
      if(e.code==='KeyH'){ this.toggleHideUI(); }
      if(e.code==='Escape'){ this.handleEsc(); }
      if(e.code==='KeyP'){ this.openPrefs(); }
      if(e.code==='KeyS' && e.ctrlKey){ e.preventDefault(); this.quickSave(); }
      if(e.code==='F5'){ e.preventDefault(); this.quickSave(); }
      if(e.code==='F9'){ e.preventDefault(); this.quickLoad(); }
      if(e.code==='ControlLeft' || e.code==='ControlRight'){ this.setSkip(true); }
    });
    document.addEventListener('keyup',(e)=>{
      if(e.code.includes('Control')) this.setSkip(false);
    });

    // main menu buttons
    document.getElementById('m-new').addEventListener('click',()=>this.newGame());
    document.getElementById('m-continue').addEventListener('click',()=>this.continueGame());
    document.getElementById('m-load').addEventListener('click',()=>this.openSaveLoad('load'));
    document.getElementById('m-gallery').addEventListener('click',()=>this.openGallery());
    document.getElementById('m-prefs').addEventListener('click',()=>this.openPrefs());
    document.getElementById('m-about').addEventListener('click',()=>this.openAbout());
    const aboutStart=document.getElementById('about-start');
    if(aboutStart) aboutStart.addEventListener('click',()=>{ this.closeModals(); this.newGame(); });
    const aboutReset=document.getElementById('about-reset');
    if(aboutReset) aboutReset.addEventListener('click',()=>{
      if(confirm('Erase ALL local saves, gallery, endings?')){
        localStorage.clear(); location.reload();
      }
    });

    // top bar
    document.getElementById('btn-history').addEventListener('click',()=>this.openHistory());
    document.getElementById('btn-save').addEventListener('click',()=>this.quickSave());
    document.getElementById('btn-load').addEventListener('click',()=>this.quickLoad());
    document.getElementById('btn-prefs').addEventListener('click',()=>this.openPrefs());
    document.getElementById('btn-hide').addEventListener('click',()=>this.toggleHideUI());
    document.getElementById('btn-menu').addEventListener('click',()=>this.showMainMenu());

    // modals close
    document.querySelectorAll('.close-modal').forEach(b=>b.addEventListener('click',()=>this.closeModals()));
    this.overlay.addEventListener('click',()=>this.closeModals());

    // save tabs
    document.querySelectorAll('.modal-tabs .tab').forEach(tab=>{
      tab.addEventListener('click',()=>{
        if(tab.closest('#save-screen')){
          document.querySelectorAll('#save-screen .tab').forEach(t=>t.classList.remove('active'));
          tab.classList.add('active');
          this.saveMode=tab.dataset.tab;
          this.renderSaveGrid();
        }
        if(tab.closest('#prefs-tabs')){
          document.querySelectorAll('#prefs-tabs .tab').forEach(t=>t.classList.remove('active'));
          tab.classList.add('active');
          document.querySelectorAll('.prefs-panel').forEach(p=>p.classList.remove('active'));
          document.getElementById('panel-'+tab.dataset.ptab).classList.add('active');
        }
      });
    });

    // prefs inputs
    const bindRange=(id,key,cb)=>{
      const el=document.getElementById(id);
      if(!el) return;
      el.addEventListener('input',()=>{
        this.prefs[key]= parseInt(el.value);
        if(cb) cb();
        this.savePrefs();
      });
    };
    const bindToggle=(id,key,cb)=>{
      const el=document.getElementById(id);
      if(!el) return;
      el.addEventListener('click',()=>{
        this.prefs[key]=!this.prefs[key];
        if(cb) cb();
        this.savePrefs();
      });
    };
    bindRange('pref-blur','blur'); bindRange('pref-trans','trans'); bindRange('pref-opacity','opacity');
    bindRange('pref-vignette','vignette'); bindRange('pref-fontsize','fontsize');
    bindRange('pref-master','master'); bindRange('pref-bgm','bgm'); bindRange('pref-sfx','sfx'); bindRange('pref-voice','voice');
    bindRange('pref-textspeed','textSpeed'); bindRange('pref-autospeed','autoSpeed'); bindRange('pref-skipspeed','skipSpeed');
    bindToggle('pref-shake','shake'); bindToggle('pref-grain','grain'); bindToggle('pref-chromatic','chromatic');
    bindToggle('pref-sanity','sanityVis'); bindToggle('pref-chapter','chapterVis'); bindToggle('pref-rainfx','rainfx');
    bindToggle('pref-autochoice','autoAfterChoice'); bindToggle('pref-skipunread','skipUnread'); bindToggle('pref-confirm','confirm');
    bindToggle('pref-dyslexia','dyslexia'); bindToggle('pref-large','large'); bindToggle('pref-contrast','contrast'); bindToggle('pref-reduce','reduce'); bindToggle('pref-gore','gore');

    document.getElementById('pref-fullscreen').addEventListener('click',()=>{
      if(!document.fullscreenElement){ document.documentElement.requestFullscreen(); this.prefs.fullscreen=true; } else { document.exitFullscreen(); this.prefs.fullscreen=false; }
      const btn=document.getElementById('pref-fullscreen'); btn.textContent=this.prefs.fullscreen?'ON':'OFF'; btn.classList.toggle('on', this.prefs.fullscreen);
      this.savePrefs();
    });
    document.getElementById('test-audio').addEventListener('click',()=>{
      this.audio.init(); this.audio.playAmbientForBG(this.state.currentNodeId? story[this.state.currentNodeId].bg : 'city');
      this.audio.playSFX('page'); this.audio.playSFX('heartbeat');
      this.showNotif('Audio landscape test — drone + rain + textures', 'gold');
    });
  }

  isModalOpen(){
    return ![this.saveScreen, this.prefsScreen, this.historyScreen, this.galleryScreen, this.aboutScreen].every(el=>el.classList.contains('hidden'));
  }
  closeModals(){
    [this.saveScreen, this.prefsScreen, this.historyScreen, this.galleryScreen, this.aboutScreen].forEach(el=>el.classList.add('hidden'));
    this.overlay.classList.add('hidden');
  }
  handleEsc(){
    if(this.isModalOpen()) this.closeModals();
    else if(!this.mainMenu.classList.contains('hidden')){ /* maybe resume if has game */ if(this.state.currentNodeId) this.hideMainMenu(); }
    else this.showMainMenu();
  }

  // ---------- Game Flow ----------
  showMainMenu(){
    this.mainMenu.classList.remove('hidden');
    this.updateMenuSanity();
    // pause auto
    this.setAuto(false);
    this.setSkip(false);
  }
  hideMainMenu(){
    this.mainMenu.classList.add('hidden');
  }
  async fadeBlack(duration=600, toBlack=true){
    return new Promise(res=>{
      this.fader.classList.toggle('on', toBlack);
      setTimeout(res, duration);
    });
  }

  async newGame(){
    if(this.prefs.confirm && this.state.currentNodeId){
      if(!confirm('Start new case file? Current progress will be overwritten but memories remain saved.')) return;
    }
    this.audio.init();
    this.state={
      currentNodeId:null,
      flags:{},
      sanity:85,
      trust_lir:20,
      chapter:"PROLOGUE // RAIN",
      history:[],
      unlockedCGs:this.state.unlockedCGs,
      unlockedEndings:this.state.unlockedEndings,
      pages:0,
      playtime:0,
      version:1,
    };
    this.saveGlobalProgress();
    await this.fadeBlack(500,true);
    this.hideMainMenu();
    this.closeModals();
    await new Promise(r=>setTimeout(r,200));
    await this.fadeBlack(400,false);
    this.goToNode('prologue_1');
  }
  continueGame(){
    // try autosave
    const auto=localStorage.getItem('echoes_autosave');
    if(auto){
      try{
        const data=JSON.parse(auto);
        this.state.flags=data.flags||{};
        this.state.sanity=data.sanity||85;
        this.state.trust_lir=data.trust_lir||20;
        this.state.history=data.history||[];
        this.hideMainMenu();
        this.goToNode(data.currentNodeId);
        return;
      }catch{}
    }
    if(this.state.currentNodeId){
      this.hideMainMenu();
      return;
    }
    // if no continue, new game
    this.newGame();
  }

  async goToNode(nodeId){
    if(!nodeId){ this.showEndingScreen(); return; }
    const node=story[nodeId];
    if(!node){ console.warn('Missing node',nodeId); return; }

    // handle onEnter before render for flags
    if(node.onEnter) {
      node.onEnter(this.state, this);
    }

    this.state.currentNodeId=nodeId;
    this.state.chapter=node.chapter||this.state.chapter;
    this.updateMenuSanity();
    this.chapterIndicator.textContent=this.state.chapter;

    // auto save
    this.autoSave();

    // Particles / audio mapping
    this.applyEnvironment(node.bg);

    // BG transition
    await this.transitionBG(node.bg);

    // CG
    if(node.cg){
      this.showCG(node.cg, node.text ? '' : '');
    } else {
      // hide CG unless ending wants it
      if(!this.isEndingNode(nodeId)) this.hideCG();
    }

    // Characters
    this.renderCharacters(node.chars||[]);

    // Speaker / text
    const charData = node.speaker ? CHARACTERS[node.speaker] : CHARACTERS.NARRATOR;
    this.speakerName.textContent= charData.name || '';
    this.speakerSub.textContent= charData.sub || '';
    document.getElementById('nameplate').style.display= node.speaker ? 'inline-flex' : 'none';

    // store history
    if(node.text){
      this.state.history.push({
        id:nodeId,
        speaker: node.speaker || 'NARRATOR',
        text: node.text,
        chapter: this.state.chapter,
        ts: Date.now(),
        sanity: this.state.sanity,
      });
      if(this.state.history.length>180) this.state.history.shift();
    }

    // Effects
    if(node.effect){
      await this.playEffect(node.effect);
    }

    // Type text
    this.canAdvance=false;
    this.typeText(node.text || '', node.choices ? false : true);

    // handle next vs choices
    if(node.choices && node.choices.length>0){
      // wait till typing done then show choices
      this.pendingChoices=node.choices;
    } else {
      this.pendingNext=node.next;
    }
  }

  isEndingNode(id){ return id && id.startsWith('ending_'); }

  applyEnvironment(bgKey){
    this.audio.init();
    this.audio.playAmbientForBG(bgKey);
    if(!this.prefs.rainfx){ this.particles.setMode('none'); return; }
    if(bgKey==='city') this.particles.setMode('rain');
    else if(bgKey==='library') this.particles.setMode('dust');
    else if(bgKey==='void') this.particles.setMode('void');
    else if(bgKey==='hospital') this.particles.setMode('none');
    else this.particles.setMode('none');
  }

  async transitionBG(bgKey){
    const src= ASSETS.bgs[bgKey] || ASSETS.bgs.city;
    if(this.bgCurrent.src && this.bgCurrent.src.includes(src.split('/').pop())){
      // same bg, maybe slight zoom
      return;
    }
    const transDuration = 1400 - (this.prefs.trans*10); // inverse?
    this.bgNext.src=src;
    this.bgNext.style.transitionDuration= (transDuration/1000)+'s';
    this.bgCurrent.style.transitionDuration= (transDuration/1000)+'s';
    // prep next visible
    await new Promise(r=>setTimeout(r,30));
    this.bgNext.classList.add('active');
    this.bgCurrent.classList.remove('active');
    // swap refs after
    await new Promise(r=>setTimeout(r, Math.max(300, transDuration)));
    const tmp=this.bgCurrent;
    this.bgCurrent=this.bgNext;
    this.bgNext=tmp;
    this.bgNext.classList.remove('active');
  }

  renderCharacters(charDefs){
    // hide all first
    Object.values(this.charSlots).forEach(slot=>{
      slot.classList.remove('visible','speaking');
    });
    charDefs.forEach(def=>{
      const slot=this.charSlots[def.pos];
      if(!slot) return;
      const img=slot.querySelector('.char-sprite');
      img.src= ASSETS.chars[def.id] || '';
      img.style.filter=''; // could add mood filters
      if(def.visible) slot.classList.add('visible');
      if(def.speaking) slot.classList.add('speaking');
      // mood tint
      if(def.mood==='dark'){ img.style.filter='brightness(0.6) contrast(1.2) grayscale(0.4)'; }
      if(def.mood==='glow'){ img.style.filter='brightness(1.2) saturate(1.2) drop-shadow(0 0 18px rgba(233,199,138,0.3))'; }
      if(def.mood==='glitch'){ slot.style.animation='shake 0.2s infinite'; setTimeout(()=>slot.style.animation='',400); }
    });
  }

  showCG(cgKey, caption=''){
    const src=ASSETS.cgs[cgKey] || cgKey;
    this.cgImg.src=src;
    this.cgCaption.textContent=caption;
    this.cgLayer.classList.remove('hidden');
  }
  hideCG(){
    this.cgLayer.classList.add('hidden');
  }

  async playEffect(effect){
    if(!effect) return;
    if(effect.type==='shake' && this.prefs.shake && !this.prefs.reduce){
      document.getElementById('app').classList.add('shake');
      setTimeout(()=>document.getElementById('app').classList.remove('shake'), 400);
    }
    if(effect.type==='flash'){
      const fl=this.flashLayer;
      fl.className=''; fl.classList.add('flash-'+effect.color);
      fl.style.opacity='1';
      setTimeout(()=>{ fl.style.opacity='0'; }, effect.duration||250);
    }
    if(effect.type==='chromatic'){
      document.getElementById('global-fx').parentElement?.classList?.add?.('chroma-on');
      document.getElementById('app').classList.add('chroma-on');
      setTimeout(()=>{ document.getElementById('app').classList.remove('chroma-on'); }, effect.duration||600);
    }
    if(effect.type==='audio'){
      this.audio.playSFX(effect.sfx || 'heartbeat');
    }
  }

  typeText(fullText, allowAdvanceAtEnd=true){
    this.isTyping=true;
    this.canAdvance=false;
    this.dialogueText.innerHTML='';
    this.dialogueNext.style.opacity='0';
    this.choiceWrap.classList.add('hidden');

    // parse html-like tags? keep as is for spans
    // For typewriter, we need to progressively reveal, but preserve tags.
    // Simple approach: create temporary div to parse.
    const container=document.createElement('div');
    container.innerHTML= fullText.replace(/\n/g,'<br>');

    const nodes = this.flattenForTypewriter(container);
    // nodes is array of {type:'text'|'tagStart'|'tagEnd', content}
    let nodeIdx=0, charIdx=0;
    let currentHTML='';
    const speed = this.prefs.reduce ? 0 : (100 - this.prefs.textSpeed); // 0 fast, 100 slow
    const baseDelay = Math.max(2, (speed*0.6)); // ms per char
    const skipMode = this.skip;

    const step=()=>{
      if(this.skip && this.prefs.skipSpeed>4){
        // instantly finish if skipping fast
        this.dialogueText.innerHTML= fullText.replace(/\n/g,'<br>');
        this.finishTyping(allowAdvanceAtEnd);
        return;
      }
      if(nodeIdx>=nodes.length){
        this.finishTyping(allowAdvanceAtEnd);
        return;
      }
      const node=nodes[nodeIdx];
      if(node.type==='tag'){
        currentHTML+=node.content;
        nodeIdx++; charIdx=0;
        this.dialogueText.innerHTML=currentHTML;
        this.typeTimer=setTimeout(step, baseDelay*0.2);
      } else {
        // text
        if(charIdx < node.content.length){
          currentHTML+= this.escapeForType(node.content[charIdx]);
          charIdx++;
          this.dialogueText.innerHTML=currentHTML;
          const ch=node.content[charIdx-1];
          if(ch==='.'|| ch==='!'|| ch==='?' ){
            this.typeTimer=setTimeout(step, baseDelay*6 + Math.random()*40);
          } else if(ch===','|| ch===';'){
            this.typeTimer=setTimeout(step, baseDelay*3);
          } else {
            this.typeTimer=setTimeout(step, baseDelay + Math.random()*baseDelay*0.5);
          }
          // occasional sfx tick
          if(!this.skip && this.prefs.sfx>0 && Math.random()>0.88){
            // we don't play every char to avoid spam, but subtle? skip
          }
        } else {
          nodeIdx++; charIdx=0;
          this.typeTimer=setTimeout(step, baseDelay*0.5);
        }
      }
    };
    if(speed<=2 || this.skip){
      this.dialogueText.innerHTML= fullText.replace(/\n/g,'<br>');
      this.finishTyping(allowAdvanceAtEnd);
    } else {
      step();
    }
  }
  flattenForTypewriter(root){
    // returns array like [{type:'text',content:'hello'}, {type:'tag',content:'<span class=...>'}, ...]
    const result=[];
    const walk=(node)=>{
      if(node.nodeType===3){ // text
        if(node.textContent) result.push({type:'text', content:node.textContent});
      } else if(node.nodeType===1){
        const tagName=node.tagName.toLowerCase();
        const outerStart = `<${tagName}${[...node.attributes].map(a=>` ${a.name}="${a.value}"`).join('')}>`;
        const outerEnd = `</${tagName}>`;
        result.push({type:'tag', content:outerStart});
        for(const child of node.childNodes) walk(child);
        result.push({type:'tag', content:outerEnd});
      } else {
        // other nodes
        for(const child of node.childNodes) walk(child);
      }
    };
    for(const child of root.childNodes) walk(child);
    return result;
  }
  escapeForType(c){
    if(c==='<' ) return '&lt;';
    if(c==='>') return '&gt;';
    if(c==='&') return '&amp;';
    return c;
  }
  finishTyping(allowAdvance){
    this.isTyping=false;
    this.dialogueNext.style.opacity='1';
    this.canAdvance=allowAdvance;
    if(this.pendingChoices && this.pendingChoices.length>0){
      this.showChoices(this.pendingChoices);
      this.canAdvance=false;
    } else if(this.autoPlay){
      const delay = (110 - this.prefs.autoSpeed*10)*35; // speed 1..10 -> delay
      clearTimeout(this.autoTimer);
      this.autoTimer=setTimeout(()=>{ if(this.autoPlay) this.handleAdvance(); }, delay);
    }
    this.audio.playSFX('page');
  }

  handleAdvance(){
    if(this.isTyping){
      // fast-forward typing
      clearTimeout(this.typeTimer);
      const currentId=this.state.currentNodeId;
      const node=story[currentId];
      if(node){
        this.dialogueText.innerHTML= (node.text||'').replace(/\n/g,'<br>');
        this.finishTyping(!node.choices);
      }
      return;
    }
    if(this.choiceWrap && !this.choiceWrap.classList.contains('hidden')){
      return; // must pick choice
    }
    if(this.pendingNext){
      const next=this.pendingNext;
      this.pendingNext=null;
      this.pendingChoices=null;
      this.goToNode(next);
    } else if(this.state.currentNodeId && story[this.state.currentNodeId].next){
      this.goToNode(story[this.state.currentNodeId].next);
    } else {
      // ending? return to menu if no next
      if(this.isEndingNode(this.state.currentNodeId)){
        this.showEndingScreen();
      }
    }
  }

  showChoices(choices){
    this.choiceList.innerHTML='';
    const frag=document.createDocumentFragment();
    const filtered=choices.filter(ch=>{
      if(ch.reqFlag && !this.state.flags[ch.reqFlag]) return false;
      if(ch.reqSanityMin !=null && this.state.sanity < ch.reqSanityMin) return false;
      if(ch.reqSanityMax !=null && this.state.sanity > ch.reqSanityMax) return false;
      if(ch.reqTrust !=null && this.state.trust_lir < ch.reqTrust) return false;
      return true;
    });
    // If filtered empty but there were hidden reqs, show locked hint
    choices.forEach((ch, idx)=>{
      const isLocked = !filtered.includes(ch);
      const btn=document.createElement('button');
      btn.className='choice-card'+(isLocked?' locked':'')+(ch.next&&ch.next.startsWith('ending_')?' danger':'');
      const numStr= String(idx+1).padStart(2,'0');
      const hint= ch.hint || '';
      btn.innerHTML=`
        <div class="c-num">${isLocked ? '██' : numStr}</div>
        <div style="flex:1">
          <div class="c-text">${isLocked ? '[DATA REDACTED — requirements not met]' : ch.text}</div>
          ${hint ? `<div class="c-hint">${hint}</div>` : ''}
        </div>
        <div class="c-num">↳</div>
      `;
      if(!isLocked){
        btn.addEventListener('click',()=>{
          this.audio.playSFX('click');
          // apply deltas
          if(ch.sanityDelta) this.state.sanity = Math.max(0, Math.min(100, this.state.sanity + ch.sanityDelta));
          if(ch.trustDelta) this.state.trust_lir = Math.max(0, Math.min(100, this.state.trust_lir + ch.trustDelta));
          if(ch.setFlag){
            Object.assign(this.state.flags, ch.setFlag);
          }
          this.updateMenuSanity();
          if(ch.sanityDelta && ch.sanityDelta<0){
            this.showNotif(`Sanity ${ch.sanityDelta>0?'+':''}${ch.sanityDelta}`, 'danger');
          }
          if(ch.trustDelta){
            this.showNotif(`Trust LIR ${ch.trustDelta>0?'+':''}${ch.trustDelta}`, 'gold');
          }
          this.choiceWrap.classList.add('hidden');
          this.pendingChoices=null;
          this.goToNode(ch.next);
          this.saveGlobalProgress();
        });
      }
      frag.appendChild(btn);
    });
    this.choiceList.appendChild(frag);
    this.choiceWrap.classList.remove('hidden');
    if(this.autoPlay && !this.prefs.autoAfterChoice){
      this.setAuto(false);
    }
  }

  // ---------- Auto / Skip ----------
  setAuto(on){
    this.autoPlay=on;
    this.autoInd.classList.toggle('hidden', !on);
    if(!on) clearTimeout(this.autoTimer);
    else if(!this.isTyping && this.canAdvance){
      const delay= (110 - this.prefs.autoSpeed*10)*35;
      clearTimeout(this.autoTimer);
      this.autoTimer=setTimeout(()=>this.handleAdvance(), delay);
    }
  }
  setSkip(on){
    // respect skipUnread pref
    if(on && !this.prefs.skipUnread){
      // only skip read text: check history contains current?
      // For simplicity, we allow skipping but if node not in history before, don't skip fast
      // We'll implement: if unread, slow skip
    }
    this.skip=on;
    this.skipInd.classList.toggle('hidden', !on);
    if(on){
      // rapid advance loop
      const loop=()=>{
        if(!this.skip) return;
        this.handleAdvance();
        setTimeout(loop, 90 / (this.prefs.skipSpeed||8));
      };
      loop();
    }
  }
  toggleHideUI(){
    this.isHiddenUI=!this.isHiddenUI;
    this.dialogueWrap.classList.toggle('hidden-ui', this.isHiddenUI);
    this.topBar.style.opacity= this.isHiddenUI ? '0' : '1';
    this.topBar.style.pointerEvents= this.isHiddenUI ? 'none' : 'auto';
  }

  // ---------- Saves ----------
  autoSave(){
    try{
      const data={
        currentNodeId:this.state.currentNodeId,
        flags:this.state.flags,
        sanity:this.state.sanity,
        trust_lir:this.state.trust_lir,
        history:this.state.history.slice(-80),
        chapter:this.state.chapter,
        ts:Date.now(),
      };
      localStorage.setItem('echoes_autosave', JSON.stringify(data));
    }catch{}
  }
  quickSave(){
    this.saveToSlot('quick');
    this.showNotif('Quick save stored // F9 to load', 'gold');
    this.audio.playSFX('click');
  }
  quickLoad(){
    const raw=localStorage.getItem('echoes_save_quick');
    if(!raw){ this.showNotif('No quick save found', 'danger'); return; }
    try{
      const data=JSON.parse(raw);
      this.loadFromData(data);
      this.showNotif('Quick loaded', 'gold');
    }catch{ this.showNotif('Quick save corrupted', 'danger'); }
  }
  saveToSlot(slotId){
    const data={
      currentNodeId:this.state.currentNodeId,
      flags:this.state.flags,
      sanity:this.state.sanity,
      trust_lir:this.state.trust_lir,
      history:this.state.history,
      chapter:this.state.chapter,
      ts:Date.now(),
      previewText: story[this.state.currentNodeId]?.text?.slice(0,120) || '',
      bg:story[this.state.currentNodeId]?.bg || 'city',
      playtime:this.state.playtime||0,
    };
    localStorage.setItem('echoes_save_'+slotId, JSON.stringify(data));
    if(slotId!=='quick' && slotId!=='auto') this.renderSaveGrid();
  }
  loadFromData(data){
    this.state.flags=data.flags||{};
    this.state.sanity=data.sanity||85;
    this.state.trust_lir=data.trust_lir||20;
    this.state.history=data.history||[];
    this.state.chapter=data.chapter||"PROLOGUE // RAIN";
    this.hideMainMenu();
    this.closeModals();
    this.goToNode(data.currentNodeId);
  }
  getAllSaves(){
    const saves=[];
    for(let i=1;i<=12;i++){
      const key='echoes_save_'+i;
      const raw=localStorage.getItem(key);
      if(raw){ try{ saves.push({id:i, data:JSON.parse(raw)}); }catch{} } else saves.push({id:i, data:null});
    }
    // auto slots
    const autoRaw=localStorage.getItem('echoes_autosave');
    const autoData= autoRaw ? JSON.parse(autoRaw) : null;
    const quickRaw=localStorage.getItem('echoes_save_quick');
    const quickData= quickRaw ? JSON.parse(quickRaw) : null;
    return {slots:saves, auto:autoData, quick:quickData};
  }
  renderSaveGrid(){
    this.saveGrid.innerHTML='';
    const {slots, auto, quick}=this.getAllSaves();
    const mode=this.saveMode;

    const createCard=(id, data, label)=>{
      const card=document.createElement('div');
      card.className='save-slot'+(data?'':' empty');
      const thumbSrc= data ? (ASSETS.bgs[data.bg]||ASSETS.bgs.city) : '';
      const thumb = thumbSrc ? `<img class="save-thumb" src="${thumbSrc}" alt="">` : `<div class="save-thumb" style="display:grid;place-items:center;font-family:var(--mono);font-size:10px;color:var(--text-ghost)">EMPTY</div>`;
      const title= data ? (data.chapter||'UNKNOWN') : 'NO DATA';
      const meta= data ? `${new Date(data.ts).toLocaleString()}<br>${(data.previewText||'').slice(0,68)}...` : 'Click to create new memory';
      const sanity= data ? `${Math.round(data.sanity||0)}% SAN` : '';
      card.innerHTML=`${thumb}<div class="save-info"><div class="save-num">${label}</div><div class="save-title">${title}</div><div class="save-meta">${meta}</div></div><div class="save-sanity">${sanity}</div>`;
      card.addEventListener('click',()=>{
        if(mode==='save'){
          if(!data || confirm(`Overwrite ${label}?`)){
            this.saveToSlot(id);
            this.showNotif(`${label} saved`, 'gold');
          }
        } else {
          if(data){
            this.loadFromData(data);
            this.showNotif(`${label} loaded`, 'gold');
          }
        }
      });
      card.addEventListener('contextmenu',(e)=>{
        e.preventDefault();
        if(data && confirm(`Delete ${label}?`)){
          localStorage.removeItem('echoes_save_'+id);
          this.renderSaveGrid();
          this.showNotif(`${label} erased`, 'danger');
        }
      });
      return card;
    };

    if(mode==='auto'){
      if(auto){
        this.saveGrid.appendChild(createCard('autosave', auto, 'AUTO // LAST CHECKPOINT'));
      } else {
        const empty=document.createElement('div'); empty.className='save-slot empty'; empty.innerHTML='<div class="save-info">No auto save yet</div>'; this.saveGrid.appendChild(empty);
      }
      if(quick){
        this.saveGrid.appendChild(createCard('quick', quick, 'QUICK // F9'));
      }
      return;
    }

    slots.forEach(s=>{
      this.saveGrid.appendChild(createCard(s.id, s.data, `SLOT ${String(s.id).padStart(2,'0')}`));
    });
  }
  openSaveLoad(tab='save'){
    this.saveMode=tab;
    this.renderSaveGrid();
    document.querySelectorAll('#save-screen .tab').forEach(t=>{ t.classList.toggle('active', t.dataset.tab===tab); });
    this.saveScreen.classList.remove('hidden');
    this.overlay.classList.remove('hidden');
  }

  // ---------- Prefs / History / Gallery ----------
  openPrefs(){
    this.syncPrefUI();
    this.prefsScreen.classList.remove('hidden');
    this.overlay.classList.remove('hidden');
  }
  openHistory(){
    this.historyList.innerHTML='';
    const frag=document.createDocumentFragment();
    [...this.state.history].reverse().forEach(entry=>{
      const div=document.createElement('div');
      div.className='history-entry';
      div.innerHTML=`<div class="h-speaker">${entry.speaker} // ${entry.chapter}</div><div class="h-text">${entry.text.replace(/\n/g,'<br>')}</div>`;
      div.addEventListener('click',()=>{
        // Jump back? restore up to that point
        if(confirm(`Jump back to: ${entry.speaker} ? This will rewind sanity/flags to that moment? (For now only jumps text)`)){
          this.closeModals();
          this.goToNode(entry.id);
        }
      });
      frag.appendChild(div);
    });
    this.historyList.appendChild(frag);
    this.historyScreen.classList.remove('hidden');
    this.overlay.classList.remove('hidden');
  }
  openAbout(){
    this.aboutScreen.classList.remove('hidden');
    this.overlay.classList.remove('hidden');
  }
  openGallery(){
    this.galleryGrid.innerHTML='';
    Object.entries(ASSETS.cgs).forEach(([key,src])=>{
      const unlocked=this.state.unlockedCGs.has(key);
      const card=document.createElement('div');
      card.className='gallery-card'+(unlocked?'':' locked');
      card.innerHTML=`<img src="${src}" alt="${key}"><div class="g-label">${key.toUpperCase()} // ${unlocked?'UNLOCKED':'LOCKED'}</div>`;
      if(unlocked){
        card.addEventListener('click',()=>{
          this.showCG(key);
          setTimeout(()=>{ if(confirm('Close CG viewer?')) this.hideCG(); }, 800);
          this.closeModals();
        });
      }
      this.galleryGrid.appendChild(card);
    });
    this.endingsList.innerHTML='';
    const allEndings=["LIBRARIAN","CO-AUTHOR","OBLIVION","SEVERANCE","ARCHIVE & BLOOD"];
    allEndings.forEach(e=>{
      const chip=document.createElement('div');
      const unlocked=this.state.unlockedEndings.has(e);
      chip.className='ending-chip'+(unlocked?' unlocked':'');
      chip.textContent= e + (unlocked ? ` — ${this.state.unlockedEndings.get(e)}` : ' // LOCKED');
      this.endingsList.appendChild(chip);
    });
    this.galleryScreen.classList.remove('hidden');
    this.overlay.classList.remove('hidden');
  }

  // ---------- Endings ----------
  setEnding(id, desc){
    // Note: this is called via story onEnter via passing setEnding
    // Actually onEnter expects to call s.setEnding — we attach method to state temporarily
  }
  // we need to patch story onEnter to have access to engine's setEnding; we handle via state proxy below
  // So we override before goToNode? We'll wrap state.setEnding
  // Let's add method to state object referencing engine
  showEndingScreen(){
    // after ending node text finishes, show final overlay
    this.canAdvance=false;
    setTimeout(async()=>{
      const endingId=this.state.currentNodeId? story[this.state.currentNodeId].chapter.replace('ENDING // ','') : 'UNKNOWN';
      this.showNotif(`ENDING REACHED: ${endingId}`, 'gold');
      this.saveGlobalProgress();
      // show gallery button hint
      const cta=document.createElement('div');
      cta.style.cssText='position:absolute;left:50%;top:58%;transform:translate(-50%,-50%);z-index:55;display:flex;flex-direction:column;gap:12px;align-items:center';
      cta.innerHTML=`
        <div style="font-family:var(--serif);font-size:28px;letter-spacing:0.12em;color:var(--text)">ARCHIVE COMPLETE</div>
        <div style="font-family:var(--mono);font-size:11px;letter-spacing:0.22em;color:var(--text-ghost)">ENDING: ${endingId}</div>
        <div style="display:flex;gap:10px;margin-top:12px">
          <button id="end-menu" style="padding:12px 18px;border:1px solid var(--border);background:rgba(17,17,26,0.9);font-family:var(--mono);font-size:11px;letter-spacing:0.16em">MAIN MENU</button>
          <button id="end-gallery" style="padding:12px 18px;border:1px solid var(--accent-dim);background:rgba(60,12,20,0.5);font-family:var(--mono);font-size:11px;letter-spacing:0.16em;color:var(--accent2)">GALLERY</button>
          <button id="end-replay" style="padding:12px 18px;border:1px solid var(--border);background:rgba(17,17,26,0.9);font-family:var(--mono);font-size:11px;letter-spacing:0.16em">REPLAY LAST CHOICE</button>
        </div>
      `;
      document.getElementById('app').appendChild(cta);
      document.getElementById('end-menu').addEventListener('click',()=>{
        cta.remove(); this.showMainMenu();
      });
      document.getElementById('end-gallery').addEventListener('click',()=>{
        cta.remove(); this.openGallery();
      });
      document.getElementById('end-replay').addEventListener('click',()=>{
        cta.remove(); this.goToNode('chapter3_choice_final');
      });
    }, 800);
  }

  // ---------- Notif ----------
  showNotif(text, type='default'){
    const n=document.createElement('div');
    n.className='notif '+type;
    n.innerHTML=`<div class="n-icon">${type==='gold' ? '◈' : type==='danger' ? '!' : '>'}</div><div class="n-text">${text}</div>`;
    this.notifWrap.appendChild(n);
    setTimeout(()=>{ n.style.opacity='0'; n.style.transform='translateY(-10px)'; setTimeout(()=>n.remove(), 400); }, 2800);
  }

  // ---------- Unlock helpers attached to state ----------
  attachStateHelpers(){
    // Provide state helpers for story onEnter
    this.state.setEnding=(id,desc)=>{
      this.state.unlockedEndings.set(id, desc);
      this.saveGlobalProgress();
      this.showNotif(`New ending unlocked: ${id}`, 'gold');
    };
    this.state.unlockCG=(key)=>{
      this.state.unlockedCGs.add(key);
      this.saveGlobalProgress();
      this.showNotif(`Evidence unlocked: ${key}`, 'gold');
    };
  }

  startPlaytimeTick(){
    setInterval(()=>{ this.state.playtime=(this.state.playtime||0)+1; },1000);
  }
}

// Instantiate after DOM ready
window.addEventListener('DOMContentLoaded',()=>{
  const engine=new VNEngine();
  window.VN=engine;
  engine.attachStateHelpers();
  // Patch story onEnter that expects state.setEnding but we already attached
  // Also ensure any future onEnter sees helpers
  const originalGoTo=engine.goToNode.bind(engine);
  engine.goToNode=async (id)=>{
    engine.attachStateHelpers();
    return originalGoTo(id);
  };
  // expose quick test
  console.log('ECHOES VN Engine loaded — press [Esc] for menu, type VN.newGame() to start');
});
