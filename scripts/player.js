class Player {
  constructor(spawn) {
    this.x = spawn.x;
    this.y = spawn.y;
    this.dir = spawn.dir || 0;
    this.pitch = 0;
    this.radius = 0.23;
    this.health = 100;
    this.maxHealth = 100;
    this.stamina = 100;
    this.maxStamina = 100;
    this.flashlight = 82;
    this.flashlightOn = true;
    this.crouched = false;
    this.hidden = false;
    this.hideObject = null;
    this.hideTime = 0;
    this.damageFlash = 0;
    this.sanity = 100;
    this.inventory = { batteries: 1, bandages: 1, coins: 0, keys: {} };
    this.dead = false;
    this.lastDamageCause = null;
    this.bob = 0;
    this.speed = 0;
  }
  restore(data, spawn) {
    if (!data) return;
    this.x = data.x || spawn.x;
    this.y = data.y || spawn.y;
    this.dir = data.dir || spawn.dir || 0;
    this.health = Utils.clamp(data.health || 100, 1, 100);
    this.flashlight = Utils.clamp(data.flashlight ?? 82, 0, 100);
    this.flashlightOn = data.flashlightOn ?? true;
    this.inventory = Object.assign({ batteries: 0, bandages: 0, coins: 0, keys: {} }, data.inventory || {});
    this.inventory.keys = Object.assign({}, this.inventory.keys || {});
  }
  serialize() {
    return {
      x: this.x, y: this.y, dir: this.dir,
      health: this.health,
      flashlight: this.flashlight,
      flashlightOn: this.flashlightOn,
      inventory: this.inventory
    };
  }
  update(dt, input, world, settings, audio) {
    if (this.dead) return;
    const mouse = input.consumeMouse();
    this.dir = Utils.angleWrap(this.dir + mouse.dx * settings.sensitivity);
    this.pitch = Utils.clamp(this.pitch - mouse.dy * settings.sensitivity * 0.55, -0.55, 0.55);
    if (this.hidden) {
      this.hideTime += dt;
      this.speed = 0;
      this.stamina = Math.min(this.maxStamina, this.stamina + dt * 15);
      if (this.hideTime > 12) this.sanity = Math.max(0, this.sanity - dt * 4);
      return;
    }
    this.crouched = input.down('ControlLeft') || input.down('ControlRight') || input.down('KeyC');
    const axis = input.axis();
    const sprint = (input.down('ShiftLeft') || input.down('ShiftRight')) && axis.y > 0.1 && !this.crouched && this.stamina > 4;
    let targetSpeed = this.crouched ? 1.35 : sprint ? 3.55 : 2.05;
    if (sprint) this.stamina = Math.max(0, this.stamina - dt * 24);
    else this.stamina = Math.min(this.maxStamina, this.stamina + dt * (this.crouched ? 18 : 11));
    const forwardX = Math.cos(this.dir), forwardY = Math.sin(this.dir);
    const rightX = Math.cos(this.dir + Math.PI / 2), rightY = Math.sin(this.dir + Math.PI / 2);
    let vx = (forwardX * axis.y + rightX * axis.x) * targetSpeed;
    let vy = (forwardY * axis.y + rightY * axis.x) * targetSpeed;
    if (axis.x === 0 && axis.y === 0) { vx = 0; vy = 0; }
    this.speed = Math.hypot(vx, vy);
    this.move(vx * dt, vy * dt, world);
    if (this.speed > 0.3) {
      this.bob += dt * (this.crouched ? 5.0 : sprint ? 12.0 : 8.2);
      audio.footstep(this.speed, this.crouched);
    }
    if (this.flashlightOn) {
      this.flashlight = Math.max(0, this.flashlight - dt * 2.6);
      if (this.flashlight <= 0) this.flashlightOn = false;
    }
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.8);
    this.sanity = Math.min(100, this.sanity + dt * 3);
  }
  move(dx, dy, world) {
    const nx = this.x + dx;
    if (!world.collides(nx, this.y, this.radius, this.crouched)) this.x = nx;
    const ny = this.y + dy;
    if (!world.collides(this.x, ny, this.radius, this.crouched)) this.y = ny;
  }
  toggleFlashlight(ui) {
    if (this.flashlight <= 0 && !this.flashlightOn) {
      ui.subtitle('The flashlight is dead. Press R if you have a battery.', 1.8);
      return;
    }
    this.flashlightOn = !this.flashlightOn;
    ui.subtitle(this.flashlightOn ? 'Flashlight on.' : 'Flashlight off.', 0.8);
  }
  reloadBattery(ui, audio) {
    if (this.inventory.batteries <= 0) {
      ui.subtitle('No spare batteries.', 1.2);
      return;
    }
    if (this.flashlight > 85) {
      ui.subtitle('The flashlight is already nearly full.', 1.2);
      return;
    }
    this.inventory.batteries--;
    this.flashlight = Math.min(100, this.flashlight + 58);
    this.flashlightOn = true;
    audio.pickup();
    ui.subtitle('Battery loaded.', 1.2);
  }
  useBandage(ui, audio) {
    if (this.inventory.bandages <= 0) {
      ui.subtitle('No bandages.', 1.2);
      return;
    }
    if (this.health >= 96) {
      ui.subtitle('You are steady enough for now.', 1.2);
      return;
    }
    this.inventory.bandages--;
    this.health = Math.min(this.maxHealth, this.health + 32);
    audio.pickup();
    ui.subtitle('You wrap the wound and keep moving.', 1.6);
  }
  enterHide(object) {
    this.hidden = true;
    this.hideObject = object;
    this.hideTime = 0;
    this.x = object.x;
    this.y = object.y;
  }
  exitHide() {
    if (!this.hidden) return;
    const object = this.hideObject;
    this.hidden = false;
    this.hideObject = null;
    this.hideTime = 0;
    if (object) {
      this.x = object.x + Math.cos(this.dir) * 0.75;
      this.y = object.y + Math.sin(this.dir) * 0.75;
    }
  }
  hasKey(keyId) { return !!this.inventory.keys[keyId]; }
  consumeKey(keyId) { delete this.inventory.keys[keyId]; }
  damage(amount, cause, audio) {
    if (this.dead) return;
    this.health = Math.max(0, this.health - amount);
    this.damageFlash = 1;
    this.lastDamageCause = cause;
    audio.damage();
    if (this.health <= 0) this.kill(cause, audio);
  }
  kill(cause, audio) {
    if (this.dead) return;
    this.dead = true;
    this.health = 0;
    this.lastDamageCause = cause || { title: 'The hall claimed you.', tip: ENTITY_TIPS.darkness };
    audio.death();
  }
}
