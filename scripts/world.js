class World {
  constructor(data) {
    this.seed = data.seed;
    this.width = data.width;
    this.height = data.height;
    this.tiles = data.tiles;
    this.rooms = data.rooms;
    this.corridors = data.corridors;
    this.doors = data.doors;
    this.interactables = data.interactables;
    this.lights = data.lights;
    this.decals = data.decals;
    this.spawn = data.spawn;
    this.roomCount = data.roomCount;
    this.time = 0;
    this.globalFlicker = 0;
    this.openedDoor = 0;
    this.currentRoomIndex = 0;
    this.doorMap = new Map();
    for (const door of this.doors) this.doorMap.set(`${Math.floor(door.x)},${Math.floor(door.y)}`, door);
  }
  index(x, y) { return y * this.width + x; }
  inBounds(x, y) { return x >= 0 && y >= 0 && x < this.width && y < this.height; }
  tileAt(x, y) {
    const tx = Math.floor(x), ty = Math.floor(y);
    if (!this.inBounds(tx, ty)) return TILE.WALL;
    return this.tiles[this.index(tx, ty)];
  }
  setTile(x, y, tile) {
    const tx = Math.floor(x), ty = Math.floor(y);
    if (this.inBounds(tx, ty)) this.tiles[this.index(tx, ty)] = tile;
  }
  isTileSolid(tile) { return tile === TILE.WALL || tile === TILE.DOOR || tile === TILE.LOCKED_DOOR; }
  isSolidAt(x, y) { return this.isTileSolid(this.tileAt(x, y)); }
  collides(x, y, radius, crouched = false) {
    const minX = Math.floor(x - radius), maxX = Math.floor(x + radius);
    const minY = Math.floor(y - radius), maxY = Math.floor(y + radius);
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        if (!this.inBounds(tx, ty) || this.isTileSolid(this.tiles[this.index(tx, ty)])) {
          const closestX = Utils.clamp(x, tx, tx + 1);
          const closestY = Utils.clamp(y, ty, ty + 1);
          if (Utils.dist2(x, y, closestX, closestY) < radius * radius) return true;
        }
      }
    }
    for (const object of this.interactables) {
      if (object.collected || !object.solid) continue;
      if (object.low && crouched) continue;
      const rr = radius + (object.radius || 0.35);
      if (Utils.dist2(x, y, object.x, object.y) < rr * rr) return true;
    }
    return false;
  }
  update(dt, player) {
    this.time += dt;
    this.globalFlicker = Math.max(0, this.globalFlicker - dt * 1.7);
    const room = this.roomAt(player.x, player.y);
    if (room && !room.branch) this.currentRoomIndex = Math.max(this.currentRoomIndex, room.index);
  }
  roomAt(x, y) {
    for (let i = 0; i < this.rooms.length; i++) {
      const r = this.rooms[i];
      if (x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h) return r;
    }
    return null;
  }
  getRoomByIndex(index) { return this.rooms.find(r => !r.branch && r.index === index); }
  getRoomLightAt(x, y) {
    const room = this.roomAt(x, y);
    let value = room ? 0.14 : 0.06;
    for (const light of this.lights) {
      const d = Math.hypot(light.x - x, light.y - y);
      if (d > light.radius) continue;
      const flicker = 0.72 + 0.28 * Math.sin(this.time * light.flicker * 4.1 + light.phase);
      const fault = room ? room.lightFault : 0;
      const panic = this.globalFlicker > 0 ? (Math.sin(this.time * 48 + light.phase) > 0 ? 0.12 : 1.3) : 1;
      value += (1 - d / light.radius) * light.base * flicker * (1 - fault * 0.55) * panic;
    }
    return Utils.clamp(value * (this.globalFlicker > 0 ? 0.72 + Math.random() * 0.42 : 1), 0.03, 1);
  }
  triggerFlicker(amount = 1) { this.globalFlicker = Math.max(this.globalFlicker, amount); }
  hasLineOfSight(x1, y1, x2, y2, ignoreDoor = null) {
    const dx = x2 - x1, dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) return true;
    const step = 0.08;
    const sx = dx / dist * step, sy = dy / dist * step;
    let x = x1, y = y1;
    for (let t = 0; t < dist; t += step) {
      x += sx; y += sy;
      const tile = this.tileAt(x, y);
      if (this.isTileSolid(tile)) {
        if (ignoreDoor) {
          const key = `${Math.floor(x)},${Math.floor(y)}`;
          const d = this.doorMap.get(key);
          if (d === ignoreDoor) continue;
        }
        return false;
      }
    }
    return true;
  }
  getDoorAtTile(x, y) { return this.doorMap.get(`${Math.floor(x)},${Math.floor(y)}`); }
  getTarget(player) {
    if (player.hidden) return { type: 'hide', label: 'Leave hiding place', action: 'Exit' };
    const dirX = Math.cos(player.dir), dirY = Math.sin(player.dir);
    let best = null;
    const consider = (target, distance, angle, label, action) => {
      const score = distance + angle * 2.1;
      if (!best || score < best.score) best = Object.assign({ distance, angle, label, action, score }, target);
    };
    for (const door of this.doors) {
      if (door.open) continue;
      const dx = door.x - player.x, dy = door.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 2.45) continue;
      const angle = Utils.angleDiff(Math.atan2(dy, dx), player.dir);
      if (angle < 0.46 && this.hasLineOfSight(player.x, player.y, door.x, door.y, door)) {
        consider({ type: 'door', door }, distance, angle, door.label, door.locked ? 'Unlock' : 'Open');
      }
    }
    for (const object of this.interactables) {
      if (object.collected) continue;
      const dx = object.x - player.x, dy = object.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance > (object.hide ? 2.1 : 1.85)) continue;
      const angle = Utils.angleDiff(Math.atan2(dy, dx), player.dir);
      if (angle < 0.50 && this.hasLineOfSight(player.x, player.y, object.x, object.y)) {
        consider({ type: 'object', object }, distance, angle, object.label, object.action || 'Interact');
      }
    }
    return best;
  }
  openDoor(door, player) {
    if (door.open) return { ok: true, opened: false };
    if (door.locked) {
      if (!player.hasKey(door.requiresKey)) return { ok: false, reason: `Door ${Utils.formatDoor(door.number)} needs a key.` };
      player.consumeKey(door.requiresKey);
      door.locked = false;
    }
    door.open = true;
    this.setTile(door.x, door.y, TILE.FLOOR);
    this.openedDoor = Math.max(this.openedDoor, door.number);
    const room = this.getRoomByIndex(door.roomIndex);
    if (room) room.visited = true;
    return { ok: true, opened: true, doorNumber: door.number };
  }
  restoreOpened(openedDoor, openedIds) {
    const idSet = new Set(openedIds || []);
    for (const door of this.doors) {
      if (door.number <= openedDoor || idSet.has(door.id)) {
        door.open = true;
        door.locked = false;
        this.setTile(door.x, door.y, TILE.FLOOR);
      }
    }
    this.openedDoor = openedDoor || 0;
    this.currentRoomIndex = openedDoor || 0;
  }
  interact(target, player, audio, ui) {
    if (!target) return { changed: false };
    if (target.type === 'hide') {
      player.exitHide();
      ui.subtitle('You slip back into the room.', 1.5);
      return { changed: true };
    }
    if (target.type === 'door') {
      const result = this.openDoor(target.door, player);
      if (!result.ok) {
        audio.door(false);
        ui.subtitle(result.reason, 2.0);
        return { changed: false };
      }
      audio.door(true);
      ui.subtitle(target.door.locked ? 'The lock gives way.' : `Door ${Utils.formatDoor(target.door.number)} opens.`, 1.4);
      return { changed: result.opened, door: target.door };
    }
    const object = target.object;
    if (object.hide) {
      player.enterHide(object);
      ui.subtitle(object.type === 'bed' ? 'You crawl beneath the bed. Hold still.' : 'You pull the wardrobe doors shut.', 1.9);
      return { changed: true };
    }
    if (object.type === 'drawer') {
      if (object.searched) {
        ui.subtitle('Empty.', 1.1);
        return { changed: false };
      }
      object.searched = true;
      if (object.loot) {
        this.grantLoot(object.loot, player, ui, audio);
      } else {
        ui.subtitle('Dust, receipts, and a smell like wet ash.', 1.8);
      }
      return { changed: true };
    }
    if (object.type === 'loot') {
      object.collected = true;
      this.grantLoot({ type: object.lootType, keyId: object.keyId, doorNumber: object.doorNumber, amount: 1 }, player, ui, audio);
      return { changed: true };
    }
    if (object.type === 'note' || object.text) {
      ui.subtitle(object.text, 4.5, true);
      object.searched = true;
      return { changed: true };
    }
    if (object.type === 'lowObstacle') {
      ui.subtitle('Crouch to squeeze under it.', 1.6);
      return { changed: false };
    }
    ui.subtitle('Nothing useful. It feels recently touched.', 1.4);
    return { changed: false };
  }
  grantLoot(loot, player, ui, audio) {
    audio.pickup();
    if (loot.type === 'battery') {
      player.inventory.batteries += loot.amount || 1;
      ui.subtitle('Battery found. Press R to reload the flashlight.', 2.0);
    } else if (loot.type === 'bandage') {
      player.inventory.bandages += loot.amount || 1;
      ui.subtitle('Bandage found. Press H to patch yourself.', 2.0);
    } else if (loot.type === 'key') {
      player.inventory.keys[loot.keyId] = { doorNumber: loot.doorNumber };
      ui.subtitle(`Key ${Utils.formatDoor(loot.doorNumber)} added to your pocket.`, 2.0);
    } else if (loot.type === 'coin') {
      player.inventory.coins += loot.amount || 1;
      ui.subtitle('Old coins. Cold enough to hurt.', 1.6);
    }
  }
  activeSprites() {
    const sprites = [];
    for (const object of this.interactables) {
      if (object.collected) continue;
      sprites.push({ x: object.x, y: object.y, type: object.sprite || object.type, object, radius: object.radius || 0.35 });
    }
    for (const light of this.lights) sprites.push({ x: light.x, y: light.y, type: 'lamp', light, radius: 0.22 });
    return sprites;
  }
}
