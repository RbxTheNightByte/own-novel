class Game {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.save = new SaveSystem();
    this.settings = this.save.loadSettings();
    window.__thresholdsSettings = this.settings;
    this.input = new InputSystem(this.canvas);
    this.audio = new AudioSystem(this.settings);
    this.ui = new UIManager(this.save);
    this.renderer = new Renderer(this.canvas, this.settings);
    this.state = GAME_STATE.BOOT;
    this.world = null;
    this.player = null;
    this.entities = null;
    this.rng = new RNG(Date.now() >>> 0);
    this.time = 0;
    this.lastTime = performance.now();
    this.fps = 60;
    this.cameraShake = 0;
    this.checkpoint = 0;
    this.openedIds = [];
    this.settingsSync = this.ui.bindSettings(this.settings, (settings) => this.applySettings(settings));
    this.bindButtons();
    this.boot();
    requestAnimationFrame((t) => this.loop(t));
  }
  bindButtons() {
    document.getElementById('newGameBtn').addEventListener('click', () => { this.audio.click(); this.startNewRun(); });
    document.getElementById('continueBtn').addEventListener('click', () => { this.audio.click(); this.continueRun(); });
    document.getElementById('settingsBtn').addEventListener('click', () => { this.audio.click(); this.prevScreen = GAME_STATE.MENU; this.ui.showSettings(); });
    document.getElementById('pauseSettingsBtn').addEventListener('click', () => { this.audio.click(); this.prevScreen = GAME_STATE.PAUSED; this.ui.showSettings(); });
    document.getElementById('settingsBackBtn').addEventListener('click', () => { this.audio.click(); this.backFromSettings(); });
    document.getElementById('resumeBtn').addEventListener('click', () => { this.audio.click(); this.resume(); });
    document.getElementById('saveQuitBtn').addEventListener('click', () => { this.audio.click(); this.saveRun(); this.toMenu(); });
    document.getElementById('respawnBtn').addEventListener('click', () => { this.audio.click(); this.respawn(); });
    document.getElementById('deathMenuBtn').addEventListener('click', () => { this.audio.click(); this.toMenu(); });
    document.getElementById('resetSaveBtn').addEventListener('click', () => { this.audio.click(); this.save.clearRun(); this.ui.continueBtn.disabled = true; this.ui.subtitle('Save deleted.', 1.2, true); });
    this.canvas.addEventListener('click', () => {
      if (this.state === GAME_STATE.PLAYING) { this.audio.ensure(); this.input.lockPointer(); }
    });
  }
  boot() {
    const steps = [
      [0.2, 'Tuning the lights...'], [0.45, 'Numbering the doors...'], [0.68, 'Teaching the wardrobes to breathe...'], [0.9, 'Waking the hall...']
    ];
    let i = 0;
    const tick = () => {
      if (i < steps.length) {
        this.ui.bootProgress(steps[i][0], steps[i][1]);
        i++;
        setTimeout(tick, 240);
      } else {
        this.ui.bootProgress(1, 'Ready.');
        setTimeout(() => { this.state = GAME_STATE.MENU; this.ui.showMenu(); }, 300);
      }
    };
    tick();
  }
  applySettings(settings) {
    this.settings = settings;
    window.__thresholdsSettings = settings;
    this.save.saveSettings(settings);
    this.audio.setSettings(settings);
    this.renderer.setSettings(settings);
  }
  backFromSettings() {
    if (this.prevScreen === GAME_STATE.PAUSED) this.ui.showPause(); else this.ui.showMenu();
  }
  startNewRun() {
    this.audio.ensure();
    const seed = (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
    this.loadRun({ seed, openedDoor: 0, checkpoint: 0, openedIds: [], player: null }, false);
    this.ui.subtitle('The first room exhales around you.', 2.2, true);
  }
  continueRun() {
    this.audio.ensure();
    const data = this.save.loadRun();
    if (!data) { this.ui.showMenu(); return; }
    this.loadRun(data, true);
    this.ui.subtitle('You return where the hallway last remembered you.', 2.2, true);
  }
  loadRun(data, restorePlayer) {
    this.state = GAME_STATE.PLAYING;
    this.rng = new RNG(data.seed);
    let generated = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        generated = new WorldGenerator((data.seed + attempt * 1337) >>> 0, 42).generate();
        break;
      } catch (error) {
        console.warn(error.message);
      }
    }
    if (!generated) generated = new WorldGenerator(0xC0FFEE, 42).generate();
    this.world = new World(generated);
    this.world.restoreOpened(data.openedDoor || 0, data.openedIds || []);
    const spawn = this.spawnForDoor(data.checkpoint || data.openedDoor || 0);
    this.player = new Player(spawn);
    if (restorePlayer && data.player) this.player.restore(data.player, spawn);
    else if ((data.checkpoint || 0) > 0) {
      this.player.inventory.batteries = 1;
      this.player.inventory.bandages = 1;
      this.player.flashlight = 90;
    }
    this.entities = new EntityManager(this);
    this.checkpoint = data.checkpoint || 0;
    this.openedIds = data.openedIds || [];
    this.cameraShake = 0;
    this.ui.showHud();
    this.input.lockPointer();
    this.saveRun();
  }
  spawnForDoor(doorNumber) {
    const room = doorNumber > 0 ? this.world?.getRoomByIndex(doorNumber) : null;
    if (room) return { x: room.cx, y: room.cy, dir: 0 };
    return this.world ? this.world.spawn : { x: 0, y: 0, dir: 0 };
  }
  saveRun() {
    if (!this.world || !this.player) return;
    const openIds = this.world.doors.filter(d => d.open).map(d => d.id);
    this.save.saveRun({
      seed: this.world.seed,
      openedDoor: this.world.openedDoor,
      openedIds: openIds,
      checkpoint: this.checkpoint,
      player: this.player.serialize()
    });
  }
  toMenu() {
    this.state = GAME_STATE.MENU;
    if (this.audio) this.audio.stopChase();
    this.input.unlockPointer();
    this.ui.showMenu();
  }
  pause() {
    if (this.state !== GAME_STATE.PLAYING) return;
    this.state = GAME_STATE.PAUSED;
    this.input.unlockPointer();
    this.saveRun();
    this.ui.showPause();
  }
  resume() {
    if (this.state !== GAME_STATE.PAUSED) return;
    this.state = GAME_STATE.PLAYING;
    this.ui.showHud();
    this.input.lockPointer();
  }
  respawn() {
    const data = this.save.loadRun() || { seed: Date.now() >>> 0, checkpoint: 0, openedDoor: 0 };
    const cp = data.checkpoint || 0;
    this.loadRun({ seed: data.seed, openedDoor: cp, checkpoint: cp, openedIds: [], player: null }, false);
    this.ui.subtitle(cp > 0 ? `You wake at Door ${Utils.formatDoor(cp)}.` : 'You wake where the nightmare began.', 2.0, true);
  }
  handleInput() {
    if (this.input.hit('Escape')) {
      if (this.state === GAME_STATE.PLAYING) this.pause();
      else if (this.state === GAME_STATE.PAUSED) this.resume();
    }
    if (this.state !== GAME_STATE.PLAYING) return;
    if (this.input.hit('KeyF')) this.player.toggleFlashlight(this.ui);
    if (this.input.hit('KeyR')) this.player.reloadBattery(this.ui, this.audio);
    if (this.input.hit('KeyH')) this.player.useBandage(this.ui, this.audio);
    const target = this.world.getTarget(this.player);
    this.ui.prompt(target);
    if (this.input.hit('KeyE')) {
      const result = this.world.interact(target, this.player, this.audio, this.ui);
      if (result.door) this.onDoorOpened(result.door);
    }
  }
  onDoorOpened(door) {
    if (!this.openedIds.includes(door.id)) this.openedIds.push(door.id);
    if (door.number > 0 && door.number % 10 === 0) {
      this.checkpoint = door.number;
      this.ui.subtitle(`Checkpoint reached: Door ${Utils.formatDoor(door.number)}.`, 2.3, true);
    }
    if (door.number >= this.world.roomCount) {
      this.ui.subtitle('You found the final threshold. The building lets go.', 5, true);
      this.save.clearRun();
    } else {
      this.entities.onDoorOpened(door);
    }
    this.saveRun();
  }
  update(dt) {
    this.time += dt;
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.9);
    this.audio.update(this);
    if (this.state !== GAME_STATE.PLAYING) return;
    this.player.update(dt, this.input, this.world, this.settings, this.audio);
    this.world.update(dt, this.player);
    this.entities.update(dt);
    if (this.player.dead) {
      this.state = GAME_STATE.DEAD;
      this.audio.stopChase();
      this.input.unlockPointer();
      this.ui.showDeath(this.player.lastDamageCause, this.checkpoint);
      return;
    }
  }
  loop(timestamp) {
    const rawDt = Math.min(0.05, (timestamp - this.lastTime) / 1000 || 0.016);
    this.lastTime = timestamp;
    this.fps = Utils.lerp(this.fps, 1 / rawDt, 0.06);
    this.handleInput();
    this.update(rawDt);
    this.renderer.render(this);
    if (this.state === GAME_STATE.PLAYING) this.ui.update(this, rawDt, this.fps);
    this.input.endFrame();
    requestAnimationFrame((t) => this.loop(t));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.game = new Game();
});
