class UIManager {
  constructor(saveSystem) {
    this.saveSystem = saveSystem;
    this.bootScreen = document.getElementById('bootScreen');
    this.loadingFill = document.getElementById('loadingFill');
    this.loadingText = document.getElementById('loadingText');
    this.mainMenu = document.getElementById('mainMenu');
    this.hud = document.getElementById('hud');
    this.pauseMenu = document.getElementById('pauseMenu');
    this.settingsPanel = document.getElementById('settingsPanel');
    this.deathScreen = document.getElementById('deathScreen');
    this.continueBtn = document.getElementById('continueBtn');
    this.promptEl = document.getElementById('prompt');
    this.subtitleEl = document.getElementById('subtitle');
    this.subtitleTimer = 0;
    this.subtitleSticky = false;
    this.doorCounter = document.getElementById('doorCounter');
    this.objective = document.getElementById('objective');
    this.healthFill = document.getElementById('healthFill');
    this.staminaFill = document.getElementById('staminaFill');
    this.batteryFill = document.getElementById('batteryFill');
    this.inventory = document.getElementById('inventory');
    this.fpsCounter = document.getElementById('fpsCounter');
    this.damageOverlay = document.getElementById('damageOverlay');
    this.hideOverlay = document.getElementById('hideOverlay');
    this.chaseBanner = document.getElementById('chaseBanner');
    this.deathTitle = document.getElementById('deathTitle');
    this.deathCause = document.getElementById('deathCause');
    this.deathTip = document.getElementById('deathTip');
    this.bound = false;
  }
  bootProgress(value, text) {
    this.loadingFill.style.width = Math.round(value * 100) + '%';
    if (text) this.loadingText.textContent = text;
  }
  showOnly(screen) {
    for (const el of [this.bootScreen, this.mainMenu, this.pauseMenu, this.settingsPanel, this.deathScreen]) el.classList.remove('active');
    if (screen) screen.classList.add('active');
  }
  showMenu() {
    this.hud.classList.add('hidden');
    this.continueBtn.disabled = !this.saveSystem.hasRun();
    this.showOnly(this.mainMenu);
  }
  showHud() {
    this.hud.classList.remove('hidden');
    this.showOnly(null);
  }
  showPause() { this.showOnly(this.pauseMenu); }
  showSettings() { this.showOnly(this.settingsPanel); }
  showDeath(cause, checkpoint) {
    this.deathTitle.textContent = cause?.title || 'The hall claimed you.';
    this.deathCause.textContent = checkpoint > 0 ? `Checkpoint: Door ${Utils.formatDoor(checkpoint)}.` : 'No checkpoint reached yet.';
    this.deathTip.textContent = cause?.tip || ENTITY_TIPS.darkness;
    this.hud.classList.add('hidden');
    this.showOnly(this.deathScreen);
  }
  bindSettings(settings, onChange) {
    const volume = document.getElementById('volumeSlider');
    const sensitivity = document.getElementById('sensitivitySlider');
    const renderScale = document.getElementById('renderScaleSlider');
    const motion = document.getElementById('motionToggle');
    const flicker = document.getElementById('flickerToggle');
    const subtitles = document.getElementById('subtitleToggle');
    const fps = document.getElementById('fpsToggle');
    const sync = () => {
      volume.value = settings.volume;
      sensitivity.value = settings.sensitivity;
      renderScale.value = settings.renderScale;
      motion.checked = settings.motion;
      flicker.checked = settings.reducedFlicker;
      subtitles.checked = settings.subtitles;
      fps.checked = settings.fps;
    };
    sync();
    const apply = () => {
      settings.volume = parseFloat(volume.value);
      settings.sensitivity = parseFloat(sensitivity.value);
      settings.renderScale = parseFloat(renderScale.value);
      settings.motion = motion.checked;
      settings.reducedFlicker = flicker.checked;
      settings.subtitles = subtitles.checked;
      settings.fps = fps.checked;
      onChange(settings);
    };
    for (const el of [volume, sensitivity, renderScale, motion, flicker, subtitles, fps]) el.addEventListener('input', apply);
    return sync;
  }
  update(game, dt, fps) {
    if (!game.player || !game.world) return;
    const p = game.player;
    this.doorCounter.textContent = `Door ${Utils.formatDoor(game.world.openedDoor)}`;
    const targetDoor = Math.min(game.world.roomCount, game.world.openedDoor + 1);
    if (game.entities && game.entities.hasChase()) this.objective.textContent = 'Run. Open every numbered door. Do not stop.';
    else if (p.hidden) this.objective.textContent = 'Hold still. Listen.';
    else this.objective.textContent = `Find Door ${Utils.formatDoor(targetDoor)}.`;
    this.healthFill.style.width = `${p.health}%`;
    this.staminaFill.style.width = `${p.stamina}%`;
    this.batteryFill.style.width = `${p.flashlight}%`;
    this.damageOverlay.style.opacity = p.damageFlash * 0.55;
    this.hideOverlay.classList.toggle('hidden', !p.hidden);
    this.chaseBanner.classList.toggle('hidden', !(game.entities && game.entities.hasChase()));
    const keyCount = Object.keys(p.inventory.keys).length;
    this.inventory.innerHTML = `
      <div class="slot"><strong>${keyCount}</strong> key${keyCount === 1 ? '' : 's'}</div>
      <div class="slot"><strong>${p.inventory.batteries}</strong> batteries <small>(R)</small></div>
      <div class="slot"><strong>${p.inventory.bandages}</strong> bandages <small>(H)</small></div>
      <div class="slot"><strong>${p.inventory.coins}</strong> coins</div>`;
    this.fpsCounter.textContent = `${fps.toFixed(0)} FPS`;
    this.fpsCounter.classList.toggle('hidden', !game.settings.fps);
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0 && !this.subtitleSticky) this.subtitleEl.classList.add('hidden');
    }
  }
  prompt(target) {
    if (!target) {
      this.promptEl.classList.add('hidden');
      return;
    }
    this.promptEl.innerHTML = `<kbd>E</kbd>${target.action} ${target.label}`;
    this.promptEl.classList.remove('hidden');
  }
  subtitle(text, seconds = 2, important = false) {
    if (!important && window.__thresholdsSettings && !window.__thresholdsSettings.subtitles) return;
    this.subtitleEl.textContent = text;
    this.subtitleEl.classList.remove('hidden');
    this.subtitleTimer = seconds;
    this.subtitleSticky = false;
  }
}
