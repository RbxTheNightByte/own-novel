class WorldGenerator {
  constructor(seed, roomCount = 42) {
    this.seed = seed >>> 0;
    this.roomCount = roomCount;
    this.rng = new RNG(this.seed);
    this.width = 1400;
    this.height = 1400;
    this.tiles = new Uint8Array(this.width * this.height);
    this.tiles.fill(TILE.WALL);
    this.rooms = [];
    this.corridors = [];
    this.doors = [];
    this.interactables = [];
    this.lights = [];
    this.decals = [];
    this.occupied = [];
  }
  generate() {
    const start = { index: 0, x: 694, y: 694, w: 12, h: 10, theme: ROOM_THEMES[0], branch: false };
    start.cx = start.x + start.w / 2;
    start.cy = start.y + start.h / 2;
    this.addRoom(start);
    let current = start;
    let lastDir = { x: 1, y: 0 };
    for (let i = 1; i <= this.roomCount; i++) {
      const result = this.createNextRoom(current, lastDir, i);
      current = result.room;
      lastDir = result.dir;
    }
    this.decorateRooms();
    this.placeKeysAndLocks();
    return {
      seed: this.seed,
      width: this.width,
      height: this.height,
      tiles: this.tiles,
      rooms: this.rooms,
      corridors: this.corridors,
      doors: this.doors,
      interactables: this.interactables,
      lights: this.lights,
      decals: this.decals,
      spawn: { x: start.cx, y: start.cy + 1.6, dir: 0 },
      roomCount: this.roomCount
    };
  }
  idx(x, y) { return y * this.width + x; }
  inBounds(x, y) { return x > 1 && y > 1 && x < this.width - 2 && y < this.height - 2; }
  tile(x, y) { return this.inBounds(x, y) ? this.tiles[this.idx(x, y)] : TILE.WALL; }
  set(x, y, value) { if (this.inBounds(x, y)) this.tiles[this.idx(x, y)] = value; }
  carveRect(x, y, w, h) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, TILE.FLOOR);
  }
  markOccupied(rect) { this.occupied.push({ x: rect.x - 1, y: rect.y - 1, w: rect.w + 2, h: rect.h + 2 }); }
  rectClear(rect) {
    if (rect.x < 4 || rect.y < 4 || rect.x + rect.w > this.width - 4 || rect.y + rect.h > this.height - 4) return false;
    return !this.occupied.some(o => rect.x < o.x + o.w && rect.x + rect.w > o.x && rect.y < o.y + o.h && rect.y + rect.h > o.y);
  }
  corridorClear(rect, fromRoom) {
    if (rect.x < 3 || rect.y < 3 || rect.x + rect.w > this.width - 3 || rect.y + rect.h > this.height - 3) return false;
    for (let yy = rect.y; yy < rect.y + rect.h; yy++) {
      for (let xx = rect.x; xx < rect.x + rect.w; xx++) {
        const touchingFromRoom = xx >= fromRoom.x - 1 && xx <= fromRoom.x + fromRoom.w && yy >= fromRoom.y - 1 && yy <= fromRoom.y + fromRoom.h;
        if (!touchingFromRoom && this.tile(xx, yy) === TILE.FLOOR) return false;
      }
    }
    return true;
  }
  addRoom(room) {
    room.id = `room-${room.index}${room.branch ? '-branch' : ''}`;
    room.cx = room.x + room.w / 2;
    room.cy = room.y + room.h / 2;
    room.visited = room.index === 0;
    room.lightFault = this.rng.range(0.0, 0.35);
    this.rooms.push(room);
    this.carveRect(room.x, room.y, room.w, room.h);
    this.markOccupied(room);
  }
  buildCandidate(current, dir, index, w, h, len, lateral) {
    let room, corridor, door;
    if (dir.x === 1) {
      const cy = Utils.clamp(Math.floor(current.cy + lateral), current.y + 2, current.y + current.h - 3);
      room = { index, x: current.x + current.w + len, y: cy - Math.floor(h / 2), w, h };
      corridor = { x: current.x + current.w, y: cy - 1, w: len, h: 3 };
      door = { x: current.x + current.w, y: cy, dir: 0, index, roomIndex: index };
    } else if (dir.x === -1) {
      const cy = Utils.clamp(Math.floor(current.cy + lateral), current.y + 2, current.y + current.h - 3);
      room = { index, x: current.x - len - w, y: cy - Math.floor(h / 2), w, h };
      corridor = { x: room.x + room.w, y: cy - 1, w: len, h: 3 };
      door = { x: current.x - 1, y: cy, dir: Math.PI, index, roomIndex: index };
    } else if (dir.y === 1) {
      const cx = Utils.clamp(Math.floor(current.cx + lateral), current.x + 2, current.x + current.w - 3);
      room = { index, x: cx - Math.floor(w / 2), y: current.y + current.h + len, w, h };
      corridor = { x: cx - 1, y: current.y + current.h, w: 3, h: len };
      door = { x: cx, y: current.y + current.h, dir: Math.PI / 2, index, roomIndex: index };
    } else {
      const cx = Utils.clamp(Math.floor(current.cx + lateral), current.x + 2, current.x + current.w - 3);
      room = { index, x: cx - Math.floor(w / 2), y: current.y - len - h, w, h };
      corridor = { x: cx - 1, y: room.y + room.h, w: 3, h: len };
      door = { x: cx, y: current.y - 1, dir: -Math.PI / 2, index, roomIndex: index };
    }
    room.theme = ROOM_THEMES[(index + this.rng.int(0, ROOM_THEMES.length - 1)) % ROOM_THEMES.length];
    return { room, corridor, door, dir };
  }
  rectInWorld(rect) {
    return rect.x >= 4 && rect.y >= 4 && rect.x + rect.w <= this.width - 4 && rect.y + rect.h <= this.height - 4;
  }
  createNextRoom(current, lastDir, index) {
    const dirs = this.rng.shuffle([{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }, { x: -1, y: 0 }]);
    dirs.sort((a, b) => {
      const aw = (a.x === -lastDir.x && a.y === -lastDir.y) ? 1 : 0;
      const bw = (b.x === -lastDir.x && b.y === -lastDir.y) ? 1 : 0;
      return aw - bw;
    });
    let chosen = null;
    for (const dir of dirs) {
      for (let attempt = 0; attempt < 72 && !chosen; attempt++) {
        const w = this.rng.int(9, 16) + (index % 9 === 0 ? 4 : 0);
        const h = this.rng.int(8, 14) + (index % 11 === 0 ? 3 : 0);
        const len = this.rng.int(4, 8) + (this.rng.chance(0.18) ? this.rng.int(3, 6) : 0);
        const lateral = this.rng.int(-4, 4);
        let room, corridor, door;
        if (dir.x === 1) {
          const cy = Utils.clamp(Math.floor(current.cy + lateral), current.y + 2, current.y + current.h - 3);
          room = { index, x: current.x + current.w + len, y: cy - Math.floor(h / 2), w, h };
          corridor = { x: current.x + current.w, y: cy - 1, w: len, h: 3 };
          door = { x: current.x + current.w, y: cy, dir: 0, index, roomIndex: index };
        } else if (dir.x === -1) {
          const cy = Utils.clamp(Math.floor(current.cy + lateral), current.y + 2, current.y + current.h - 3);
          room = { index, x: current.x - len - w, y: cy - Math.floor(h / 2), w, h };
          corridor = { x: room.x + room.w, y: cy - 1, w: len, h: 3 };
          door = { x: current.x - 1, y: cy, dir: Math.PI, index, roomIndex: index };
        } else if (dir.y === 1) {
          const cx = Utils.clamp(Math.floor(current.cx + lateral), current.x + 2, current.x + current.w - 3);
          room = { index, x: cx - Math.floor(w / 2), y: current.y + current.h + len, w, h };
          corridor = { x: cx - 1, y: current.y + current.h, w: 3, h: len };
          door = { x: cx, y: current.y + current.h, dir: Math.PI / 2, index, roomIndex: index };
        } else {
          const cx = Utils.clamp(Math.floor(current.cx + lateral), current.x + 2, current.x + current.w - 3);
          room = { index, x: cx - Math.floor(w / 2), y: current.y - len - h, w, h };
          corridor = { x: cx - 1, y: room.y + room.h, w: 3, h: len };
          door = { x: cx, y: current.y - 1, dir: -Math.PI / 2, index, roomIndex: index };
        }
        room.theme = ROOM_THEMES[(index + this.rng.int(0, ROOM_THEMES.length - 1)) % ROOM_THEMES.length];
        if (this.rectClear(room) && this.corridorClear(corridor, current)) chosen = { room, corridor, door, dir };
      }
      if (chosen) break;
    }
    if (!chosen) {
      for (const dir of dirs) {
        const w = this.rng.int(9, 16) + (index % 9 === 0 ? 4 : 0);
        const h = this.rng.int(8, 14) + (index % 11 === 0 ? 3 : 0);
        const len = this.rng.int(4, 8);
        const forced = this.buildCandidate(current, dir, index, w, h, len, this.rng.int(-3, 3));
        if (this.rectInWorld(forced.room) && this.rectInWorld(forced.corridor)) { chosen = forced; break; }
      }
    }
    if (!chosen) throw new Error('Unable to generate a connected hotel layout for seed ' + this.seed + ' at room ' + index);
    this.carveRect(chosen.corridor.x, chosen.corridor.y, chosen.corridor.w, chosen.corridor.h);
    this.corridors.push(chosen.corridor);
    this.set(chosen.door.x, chosen.door.y, TILE.DOOR);
    chosen.door.id = `door-${index}`;
    chosen.door.number = index;
    chosen.door.open = false;
    chosen.door.locked = false;
    chosen.door.requiresKey = null;
    chosen.door.label = `Door ${Utils.formatDoor(index)}`;
    chosen.door.x += 0.5;
    chosen.door.y += 0.5;
    this.doors.push(chosen.door);
    this.addRoom(chosen.room);
    if (index > 2 && this.rng.chance(0.42)) this.tryAddBranch(chosen.room, chosen.dir, index);
    return chosen;
  }
  tryAddBranch(room, mainDir, index) {
    const candidates = this.rng.shuffle([{ x: mainDir.y, y: mainDir.x }, { x: -mainDir.y, y: -mainDir.x }, { x: -mainDir.x, y: -mainDir.y }]);
    for (const dir of candidates) {
      const w = this.rng.int(5, 9), h = this.rng.int(5, 8), len = this.rng.int(2, 4);
      let branch, hall;
      if (dir.x === 1) {
        const cy = Math.floor(room.cy + this.rng.int(-2, 2));
        branch = { index, branch: true, x: room.x + room.w + len, y: cy - Math.floor(h / 2), w, h, theme: room.theme };
        hall = { x: room.x + room.w, y: cy, w: len, h: 1 };
      } else if (dir.x === -1) {
        const cy = Math.floor(room.cy + this.rng.int(-2, 2));
        branch = { index, branch: true, x: room.x - len - w, y: cy - Math.floor(h / 2), w, h, theme: room.theme };
        hall = { x: branch.x + branch.w, y: cy, w: len, h: 1 };
      } else if (dir.y === 1) {
        const cx = Math.floor(room.cx + this.rng.int(-2, 2));
        branch = { index, branch: true, x: cx - Math.floor(w / 2), y: room.y + room.h + len, w, h, theme: room.theme };
        hall = { x: cx, y: room.y + room.h, w: 1, h: len };
      } else {
        const cx = Math.floor(room.cx + this.rng.int(-2, 2));
        branch = { index, branch: true, x: cx - Math.floor(w / 2), y: room.y - len - h, w, h, theme: room.theme };
        hall = { x: cx, y: branch.y + branch.h, w: 1, h: len };
      }
      if (this.rectClear(branch) && this.corridorClear(hall, room)) {
        this.carveRect(hall.x, hall.y, hall.w, hall.h);
        this.corridors.push(hall);
        this.addRoom(branch);
        return true;
      }
    }
    return false;
  }
  decorateRooms() {
    for (const room of this.rooms) {
      const counted = !room.branch;
      const lampCount = counted ? this.rng.int(1, 3) : 1;
      for (let i = 0; i < lampCount; i++) {
        this.lights.push({
          id: `light-${room.id}-${i}`,
          x: this.rng.range(room.x + 2, room.x + room.w - 2),
          y: this.rng.range(room.y + 2, room.y + room.h - 2),
          roomIndex: room.index,
          radius: this.rng.range(4.5, 8.5),
          base: this.rng.range(0.35, 0.86) * (room.branch ? 0.55 : 1),
          flicker: this.rng.range(0.4, 2.2),
          phase: this.rng.range(0, Math.PI * 2)
        });
      }
      const furnitureBudget = this.rng.int(counted ? 5 : 2, counted ? 11 : 5);
      if (counted || this.rng.chance(0.7)) this.placeFurniture(room, 'wardrobe');
      if (this.rng.chance(counted ? 0.58 : 0.3)) this.placeFurniture(room, 'bed');
      for (let i = 0; i < furnitureBudget; i++) {
        const type = this.rng.pick(['drawer', 'table', 'chair', 'painting', 'plant']);
        this.placeFurniture(room, type);
      }
      if (counted && room.index > 1 && this.rng.chance(0.34)) this.placeNote(room);
      if (counted && room.index % 8 === 4) this.placeObstacle(room);
    }
  }
  placeFurniture(room, type) {
    for (let tries = 0; tries < 30; tries++) {
      const nearWall = this.rng.pick(['north', 'south', 'east', 'west']);
      let x = this.rng.range(room.x + 1.4, room.x + room.w - 1.4);
      let y = this.rng.range(room.y + 1.4, room.y + room.h - 1.4);
      if (nearWall === 'north') y = room.y + 0.9;
      if (nearWall === 'south') y = room.y + room.h - 0.9;
      if (nearWall === 'west') x = room.x + 0.9;
      if (nearWall === 'east') x = room.x + room.w - 0.9;
      if (Utils.dist2(x, y, room.cx, room.cy) < 6.5) continue;
      if (this.interactables.some(o => Utils.dist2(o.x, o.y, x, y) < 1.25)) continue;
      const base = { id: `${type}-${this.interactables.length}`, type, x, y, roomIndex: room.index, searched: false, collected: false };
      if (type === 'wardrobe') Object.assign(base, { label: 'Wardrobe', action: 'Hide', radius: 0.58, solid: true, hide: true, sprite: 'wardrobe' });
      if (type === 'bed') Object.assign(base, { label: 'Bed', action: 'Hide under', radius: 0.72, solid: true, hide: true, sprite: 'bed' });
      if (type === 'drawer') Object.assign(base, { label: 'Drawer', action: 'Search', radius: 0.48, solid: true, sprite: 'drawer', loot: this.rollDrawerLoot(room) });
      if (type === 'table') Object.assign(base, { label: 'Table', action: 'Inspect', radius: 0.56, solid: true, sprite: 'table' });
      if (type === 'chair') Object.assign(base, { label: 'Chair', action: 'Inspect', radius: 0.35, solid: true, sprite: 'chair' });
      if (type === 'painting') Object.assign(base, { label: 'Crooked Painting', action: 'Inspect', radius: 0.35, solid: false, sprite: 'painting', text: this.rng.pick(['The portrait has no face.', 'The painted hallway continues behind the frame.', 'Something scratched tally marks into the varnish.']) });
      if (type === 'plant') Object.assign(base, { label: 'Dead Plant', action: 'Inspect', radius: 0.32, solid: true, sprite: 'plant' });
      this.interactables.push(base);
      return base;
    }
    return null;
  }
  rollDrawerLoot(room) {
    const roll = this.rng.next();
    if (roll < 0.28) return { type: 'battery', amount: 1 };
    if (roll < 0.44) return { type: 'bandage', amount: 1 };
    if (roll < 0.70) return { type: 'coin', amount: this.rng.int(1, 4) };
    if (room.branch && roll < 0.88) return { type: 'battery', amount: 1 };
    return null;
  }
  placeNote(room) {
    const note = this.placeFurniture(room, 'painting');
    if (note) {
      note.type = 'note';
      note.label = 'Folded Note';
      note.action = 'Read';
      note.solid = false;
      note.sprite = 'note';
      note.text = NOTE_LINES[(room.index + this.rng.int(0, NOTE_LINES.length - 1)) % NOTE_LINES.length];
    }
  }
  placeObstacle(room) {
    const obstacle = this.placeFurniture(room, 'table');
    if (obstacle) {
      obstacle.type = 'lowObstacle';
      obstacle.label = 'Fallen Luggage';
      obstacle.action = 'Crouch under';
      obstacle.radius = 0.82;
      obstacle.low = true;
      obstacle.sprite = 'luggage';
    }
  }
  placeKeysAndLocks() {
    for (const door of this.doors) {
      if (door.number < 4) continue;
      const forcedSafe = door.number === 12 || door.number === 13 || door.number === 14 || door.number === 27 || door.number === 28 || door.number === 29;
      if (!forcedSafe && this.rng.chance(0.18 + Math.min(door.number * 0.002, 0.08))) {
        door.locked = true;
        door.requiresKey = `key-${door.number}`;
        this.set(Math.floor(door.x), Math.floor(door.y), TILE.LOCKED_DOOR);
        const room = this.rooms.find(r => !r.branch && r.index === door.number - 1) || this.rooms[door.number - 1];
        if (!room) continue;
        let placed = false;
        const drawers = this.interactables.filter(o => o.roomIndex === room.index && o.type === 'drawer');
        if (drawers.length && this.rng.chance(0.75)) {
          const drawer = this.rng.pick(drawers);
          drawer.loot = { type: 'key', keyId: door.requiresKey, doorNumber: door.number, amount: 1 };
          placed = true;
        }
        if (!placed) {
          this.interactables.push({
            id: `key-${door.number}`, type: 'loot', lootType: 'key', keyId: door.requiresKey, doorNumber: door.number,
            label: `Key ${Utils.formatDoor(door.number)}`, action: 'Pick up', x: room.cx + this.rng.range(-2, 2), y: room.cy + this.rng.range(-2, 2),
            roomIndex: room.index, radius: 0.25, solid: false, collected: false, sprite: 'key'
          });
        }
      }
    }
  }
}
