class EntityManager {
  constructor(game) {
    this.game = game;
    this.entities = [];
    this.spawnedChases = new Set();
    this.dangerLevel = 0;
    this.lastAmbientWhisper = 0;
  }
  reset() {
    this.entities = [];
    this.spawnedChases.clear();
    this.dangerLevel = 0;
  }
  update(dt) {
    const game = this.game;
    this.dangerLevel = 0;
    for (let i = this.entities.length - 1; i >= 0; i--) {
      const entity = this.entities[i];
      entity.update(dt, game);
      this.dangerLevel = Math.max(this.dangerLevel, entity.danger || 0);
      if (entity.dead) this.entities.splice(i, 1);
    }
    if (game.time - this.lastAmbientWhisper > 14 + Math.random() * 12 && game.world.getRoomLightAt(game.player.x, game.player.y) < 0.35) {
      this.lastAmbientWhisper = game.time;
      game.audio.whisper((Math.random() * 2 - 1) * 0.8);
      if (game.settings.subtitles) game.ui.subtitle('[distant whisper]', 1.1);
    }
  }
  onDoorOpened(door) {
    const game = this.game;
    if ((door.number === 12 || door.number === 27 || door.number === 38) && !this.spawnedChases.has(door.number)) {
      this.spawnedChases.add(door.number);
      this.spawn(new SmileChase(door.number, door.number + 5));
      return;
    }
    if (door.number > 4 && Math.random() < Math.min(0.14 + door.number * 0.007, 0.38)) this.spawn(new BreakerEntity(door.number));
    if (door.number > 5 && Math.random() < 0.19) this.spawn(new LurkerEntity(door.number));
    if (door.number > 7 && Math.random() < 0.16) this.spawn(new GazeEntity(door.number));
    if (door.number % 6 === 2) {
      game.world.triggerFlicker(0.35);
      game.audio.flicker();
    }
  }
  spawn(entity) {
    entity.start(this.game);
    this.entities.push(entity);
  }
  sprites() { return this.entities.flatMap(e => e.sprites ? e.sprites() : []); }
  hasChase() { return this.entities.some(e => e instanceof SmileChase); }
}

class BreakerEntity {
  constructor(roomNumber) {
    this.roomNumber = roomNumber;
    this.timer = 0;
    this.state = 'warning';
    this.path = [];
    this.segment = 0;
    this.x = 0;
    this.y = 0;
    this.dead = false;
    this.danger = 0.85;
  }
  start(game) {
    const startIndex = Math.max(0, this.roomNumber - 5);
    const endIndex = Math.min(game.world.roomCount, this.roomNumber + 1);
    for (let i = startIndex; i <= endIndex; i++) {
      const room = game.world.getRoomByIndex(i);
      if (room) this.path.push({ x: room.cx, y: room.cy });
    }
    if (this.path.length < 2) this.dead = true;
    else {
      this.x = this.path[0].x;
      this.y = this.path[0].y;
    }
    game.world.triggerFlicker(game.settings.reducedFlicker ? 0.6 : 1.25);
    game.audio.rushWarning();
    game.ui.subtitle('The lights convulse. Something is coming.', 2.2, true);
  }
  update(dt, game) {
    this.timer += dt;
    if (this.state === 'warning') {
      this.danger = 0.75 + Math.sin(game.time * 9) * 0.1;
      if (!game.settings.reducedFlicker) game.world.triggerFlicker(0.08);
      if (this.timer > 2.55) {
        this.state = 'rushing';
        this.timer = 0;
        game.ui.subtitle('[deafening rush]', 1.8, true);
      }
      return;
    }
    this.danger = 1;
    let remaining = dt * 15.5;
    while (remaining > 0 && this.segment < this.path.length - 1) {
      const target = this.path[this.segment + 1];
      const dx = target.x - this.x, dy = target.y - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.05) { this.segment++; continue; }
      const step = Math.min(remaining, dist);
      this.x += dx / dist * step;
      this.y += dy / dist * step;
      remaining -= step;
    }
    game.cameraShake = Math.max(game.cameraShake, 0.35);
    if (Math.hypot(game.player.x - this.x, game.player.y - this.y) < 1.45) {
      if (!game.player.hidden) {
        game.player.kill({ title: 'The Breaker found you.', tip: ENTITY_TIPS.breaker, type: 'breaker' }, game.audio);
      } else {
        game.ui.subtitle('It tears past your hiding place.', 1.4, true);
      }
    }
    if (this.segment >= this.path.length - 1) this.dead = true;
  }
  sprites() {
    if (this.state !== 'rushing') return [];
    return [{ x: this.x, y: this.y, type: 'breaker', radius: 1.15, entity: this }];
  }
}

class LurkerEntity {
  constructor(roomNumber) {
    this.roomNumber = roomNumber;
    this.x = 0; this.y = 0;
    this.exposure = 0;
    this.dead = false;
    this.danger = 0.45;
    this.whisperTimer = 0;
  }
  start(game) {
    const room = game.world.getRoomByIndex(this.roomNumber) || game.world.roomAt(game.player.x, game.player.y);
    if (!room) { this.dead = true; return; }
    const angle = Math.atan2(game.player.y - room.cy, game.player.x - room.cx) + Math.PI + game.rng.range(-1.1, 1.1);
    this.x = Utils.clamp(game.player.x + Math.cos(angle) * game.rng.range(4.5, 7.5), room.x + 1.2, room.x + room.w - 1.2);
    this.y = Utils.clamp(game.player.y + Math.sin(angle) * game.rng.range(4.5, 7.5), room.y + 1.2, room.y + room.h - 1.2);
    game.audio.whisper(0);
    game.ui.subtitle('A wet whisper threads through the dark.', 1.8, true);
  }
  update(dt, game) {
    const player = game.player;
    if (player.dead) return;
    const dx = player.x - this.x, dy = player.y - this.y;
    const dist = Math.hypot(dx, dy);
    const angleTo = Math.atan2(this.y - player.y, this.x - player.x);
    const lookedAt = Utils.angleDiff(angleTo, player.dir) < 0.24 && game.world.hasLineOfSight(player.x, player.y, this.x, this.y);
    const lightWorks = player.flashlightOn && player.flashlight > 0 && lookedAt;
    if (lightWorks) {
      this.exposure += dt;
      this.x -= dx / Math.max(0.01, dist) * dt * 1.25;
      this.y -= dy / Math.max(0.01, dist) * dt * 1.25;
      game.cameraShake = Math.max(game.cameraShake, 0.06);
      if (this.exposure > 1.35) {
        this.dead = true;
        game.ui.subtitle('The shape folds into the wallpaper.', 1.6, true);
      }
    } else {
      this.exposure = Math.max(0, this.exposure - dt * 0.4);
      const speed = game.world.getRoomLightAt(this.x, this.y) < 0.4 ? 1.18 : 0.72;
      if (dist > 0.5) {
        this.x += dx / dist * speed * dt;
        this.y += dy / dist * speed * dt;
      }
    }
    this.whisperTimer -= dt;
    if (this.whisperTimer <= 0) {
      this.whisperTimer = 2.2 + Math.random() * 2.4;
      const pan = Utils.clamp(Math.sin(angleTo - player.dir), -1, 1);
      game.audio.whisper(pan);
    }
    if (dist < 0.72 && !player.hidden) {
      player.damage(28, { title: 'The Lurker reached you.', tip: ENTITY_TIPS.lurker, type: 'lurker' }, game.audio);
      this.dead = true;
    }
    if (player.hidden && dist < 1.8) this.dead = true;
    this.danger = Utils.clamp(1.0 - dist / 8, 0.25, 0.9);
  }
  sprites() { return [{ x: this.x, y: this.y, type: 'lurker', radius: 0.8, entity: this }]; }
}

class GazeEntity {
  constructor(roomNumber) {
    this.roomNumber = roomNumber;
    this.x = 0; this.y = 0;
    this.dead = false;
    this.danger = 0.35;
    this.life = 0;
  }
  start(game) {
    const room = game.world.getRoomByIndex(this.roomNumber) || game.world.roomAt(game.player.x, game.player.y);
    if (!room) { this.dead = true; return; }
    const wall = game.rng.pick(['n','s','e','w']);
    this.x = game.rng.range(room.x + 2, room.x + room.w - 2);
    this.y = game.rng.range(room.y + 2, room.y + room.h - 2);
    if (wall === 'n') this.y = room.y + 0.7;
    if (wall === 's') this.y = room.y + room.h - 0.7;
    if (wall === 'e') this.x = room.x + room.w - 0.7;
    if (wall === 'w') this.x = room.x + 0.7;
    game.ui.subtitle('You feel watched from inside the walls.', 1.8, true);
  }
  update(dt, game) {
    this.life += dt;
    const player = game.player;
    const dist = Math.hypot(player.x - this.x, player.y - this.y);
    const angle = Math.atan2(this.y - player.y, this.x - player.x);
    const staring = Utils.angleDiff(angle, player.dir) < 0.20 && game.world.hasLineOfSight(player.x, player.y, this.x, this.y);
    if (staring && dist < 8.5 && !player.hidden) {
      player.damage(dt * 18, { title: 'You stared back.', tip: ENTITY_TIPS.gaze, type: 'gaze' }, game.audio);
      game.cameraShake = Math.max(game.cameraShake, 0.12);
      game.ui.subtitle('Look away.', 0.55, true);
      this.danger = 0.85;
    } else this.danger = 0.25;
    const room = game.world.roomAt(player.x, player.y);
    if ((room && !room.branch && room.index > this.roomNumber) || this.life > 32) this.dead = true;
  }
  sprites() { return [{ x: this.x, y: this.y, type: 'gaze', radius: 0.9, entity: this }]; }
}

class SmileChase {
  constructor(startRoom, endRoom) {
    this.startRoom = startRoom;
    this.endRoom = endRoom;
    this.path = [];
    this.x = 0; this.y = 0;
    this.segment = 0;
    this.dead = false;
    this.danger = 1;
    this.grace = 1.0;
  }
  start(game) {
    for (let i = Math.max(0, this.startRoom - 2); i <= Math.min(game.world.roomCount, this.endRoom); i++) {
      const room = game.world.getRoomByIndex(i);
      if (room) this.path.push({ x: room.cx, y: room.cy, index: i });
    }
    if (this.path.length < 2) { this.dead = true; return; }
    this.x = this.path[0].x;
    this.y = this.path[0].y;
    this.segment = 0;
    game.audio.startChase();
    game.world.triggerFlicker(game.settings.reducedFlicker ? 0.55 : 1.0);
    game.ui.subtitle('The hallway smiles. RUN.', 2.4, true);
  }
  update(dt, game) {
    this.grace = Math.max(0, this.grace - dt);
    const speed = 5.4 + Math.min(2.8, (this.startRoom / 20));
    let remaining = dt * speed;
    while (remaining > 0 && this.segment < this.path.length - 1) {
      const target = this.path[this.segment + 1];
      const dx = target.x - this.x, dy = target.y - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.05) { this.segment++; continue; }
      const step = Math.min(remaining, dist);
      this.x += dx / dist * step;
      this.y += dy / dist * step;
      remaining -= step;
    }
    game.cameraShake = Math.max(game.cameraShake, 0.18);
    game.world.triggerFlicker(game.settings.reducedFlicker ? 0.08 : 0.18);
    if (Math.hypot(game.player.x - this.x, game.player.y - this.y) < 1.25 && this.grace <= 0) {
      game.player.kill({ title: 'The Smile caught you.', tip: ENTITY_TIPS.smile, type: 'smile' }, game.audio);
    }
    const room = game.world.roomAt(game.player.x, game.player.y);
    if (room && !room.branch && room.index >= this.endRoom) {
      this.dead = true;
      game.audio.stopChase();
      game.ui.subtitle('The music collapses behind you.', 2.0, true);
    }
  }
  sprites() { return [{ x: this.x, y: this.y, type: 'smile', radius: 1.2, entity: this }]; }
}
