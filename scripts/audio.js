class AudioSystem {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.master = null;
    this.ambience = null;
    this.music = null;
    this.noiseBuffer = null;
    this.activeLoops = new Map();
    this.lastFootstep = 0;
  }
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.settings.volume;
    this.master.connect(this.ctx.destination);
    this.ambience = this.ctx.createGain();
    this.ambience.gain.value = 0.45;
    this.ambience.connect(this.master);
    this.music = this.ctx.createGain();
    this.music.gain.value = 0;
    this.music.connect(this.master);
    this.noiseBuffer = this.createNoiseBuffer(2);
    this.startAmbience();
  }
  setSettings(settings) {
    this.settings = settings;
    if (this.master) this.master.gain.setTargetAtTime(settings.volume, this.ctx.currentTime, 0.05);
  }
  createNoiseBuffer(seconds) {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, rate * seconds, rate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = last * 0.985 + (Math.random() * 2 - 1) * 0.015;
      data[i] = last * 2.6;
    }
    return buffer;
  }
  startAmbience() {
    if (!this.ctx || this.activeLoops.has('ambience')) return;
    const low = this.ctx.createOscillator();
    const lowGain = this.ctx.createGain();
    low.type = 'sine';
    low.frequency.value = 37;
    lowGain.gain.value = 0.18;
    low.connect(lowGain).connect(this.ambience);
    low.start();

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.12;
    noise.connect(filter).connect(gain).connect(this.ambience);
    noise.start();
    this.activeLoops.set('ambience', { low, lowGain, noise, filter, gain });
  }
  update(game) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const loop = this.activeLoops.get('ambience');
    if (loop) {
      const danger = game.entities ? game.entities.dangerLevel : 0;
      const roomDark = game.world ? 1 - game.world.getRoomLightAt(game.player.x, game.player.y) : 0.5;
      loop.low.frequency.setTargetAtTime(34 + danger * 24 + roomDark * 7, t, 0.25);
      loop.lowGain.gain.setTargetAtTime(0.11 + danger * 0.22 + roomDark * 0.08, t, 0.25);
      loop.filter.frequency.setTargetAtTime(430 + danger * 900, t, 0.35);
    }
  }
  oneShot({ type = 'sine', freq = 220, endFreq = null, duration = 0.25, gain = 0.2, attack = 0.005, decay = 0.2, destination = null, pan = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t + duration);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration + decay);
    if (panner) {
      panner.pan.value = Utils.clamp(pan, -1, 1);
      osc.connect(amp).connect(panner).connect(destination || this.master);
    } else {
      osc.connect(amp).connect(destination || this.master);
    }
    osc.start(t);
    osc.stop(t + duration + decay + 0.05);
  }
  noiseShot({ duration = 0.35, gain = 0.2, filterFreq = 1000, type = 'bandpass', pan = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.8;
    const amp = this.ctx.createGain();
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    if (panner) {
      panner.pan.value = pan;
      src.connect(filter).connect(amp).connect(panner).connect(this.master);
    } else src.connect(filter).connect(amp).connect(this.master);
    src.start(t);
    src.stop(t + duration + 0.05);
  }
  click() { this.ensure(); this.oneShot({ type: 'triangle', freq: 360, endFreq: 160, gain: 0.08, duration: 0.06, decay: 0.08 }); }
  footstep(speed, crouched) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const interval = crouched ? 0.58 : Utils.clamp(0.48 - speed * 0.035, 0.24, 0.48);
    if (now - this.lastFootstep < interval) return;
    this.lastFootstep = now;
    this.noiseShot({ duration: crouched ? 0.08 : 0.12, gain: crouched ? 0.035 : 0.075, filterFreq: crouched ? 240 : 340, type: 'lowpass' });
    this.oneShot({ type: 'sine', freq: crouched ? 58 : 72, endFreq: 42, gain: crouched ? 0.025 : 0.05, duration: 0.04, decay: 0.06 });
  }
  door(openLocked) {
    this.ensure();
    if (openLocked) {
      this.oneShot({ type: 'sawtooth', freq: 92, endFreq: 58, gain: 0.18, duration: 0.18, decay: 0.28 });
      this.noiseShot({ duration: 0.42, gain: 0.12, filterFreq: 520, type: 'lowpass' });
    } else {
      this.oneShot({ type: 'square', freq: 180, endFreq: 120, gain: 0.12, duration: 0.05, decay: 0.10 });
    }
  }
  pickup() { this.ensure(); this.oneShot({ type: 'triangle', freq: 540, endFreq: 880, gain: 0.11, duration: 0.09, decay: 0.18 }); }
  damage() { this.ensure(); this.noiseShot({ duration: 0.26, gain: 0.32, filterFreq: 1200, type: 'bandpass' }); this.oneShot({ type: 'sawtooth', freq: 90, endFreq: 36, gain: 0.22, duration: 0.18, decay: 0.2 }); }
  death() { this.ensure(); this.noiseShot({ duration: 1.2, gain: 0.4, filterFreq: 380, type: 'lowpass' }); this.oneShot({ type: 'sawtooth', freq: 130, endFreq: 24, gain: 0.28, duration: 1.0, decay: 0.8 }); }
  flicker() { this.ensure(); this.noiseShot({ duration: 0.08, gain: 0.18, filterFreq: 2600, type: 'highpass' }); }
  whisper(pan = 0) { this.ensure(); this.noiseShot({ duration: 0.9, gain: 0.085, filterFreq: 1800, type: 'bandpass', pan }); }
  rushWarning() { this.ensure(); this.noiseShot({ duration: 1.3, gain: 0.24, filterFreq: 120, type: 'lowpass' }); this.oneShot({ type: 'sine', freq: 48, endFreq: 65, gain: 0.18, duration: 1.1, decay: 0.4 }); }
  startChase() {
    this.ensure();
    if (this.activeLoops.has('chase')) return;
    const t = this.ctx.currentTime;
    const bass = this.ctx.createOscillator();
    const pulse = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const trem = this.ctx.createGain();
    bass.type = 'sawtooth'; bass.frequency.value = 54;
    pulse.type = 'square'; pulse.frequency.value = 108;
    gain.gain.value = 0.0001;
    bass.connect(gain); pulse.connect(gain); gain.connect(this.music);
    this.music.gain.setTargetAtTime(0.36, t, 0.35);
    gain.gain.setTargetAtTime(0.18, t, 0.18);
    bass.start(); pulse.start();
    this.activeLoops.set('chase', { bass, pulse, gain, trem });
  }
  stopChase() {
    if (!this.ctx || !this.activeLoops.has('chase')) return;
    const t = this.ctx.currentTime;
    const loop = this.activeLoops.get('chase');
    this.music.gain.setTargetAtTime(0.0001, t, 0.5);
    loop.gain.gain.setTargetAtTime(0.0001, t, 0.35);
    setTimeout(() => {
      try { loop.bass.stop(); loop.pulse.stop(); } catch (_) {}
    }, 900);
    this.activeLoops.delete('chase');
  }
}
