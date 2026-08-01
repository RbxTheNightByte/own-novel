class RNG {
  constructor(seed) {
    this.seed = (seed >>> 0) || 0x6d2b79f5;
  }
  next() {
    let t = this.seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  range(min, max) { return min + (max - min) * this.next(); }
  int(min, max) { return Math.floor(this.range(min, max + 1)); }
  chance(probability) { return this.next() < probability; }
  pick(array) { return array[Math.floor(this.next() * array.length)]; }
  shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }
}

const Utils = {
  clamp(value, min, max) { return Math.max(min, Math.min(max, value)); },
  lerp(a, b, t) { return a + (b - a) * t; },
  smoothstep(edge0, edge1, x) {
    const t = Utils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  },
  distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); },
  dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; },
  angleWrap(angle) {
    while (angle <= -Math.PI) angle += Math.PI * 2;
    while (angle > Math.PI) angle -= Math.PI * 2;
    return angle;
  },
  angleDiff(a, b) { return Math.abs(Utils.angleWrap(a - b)); },
  formatDoor(index) { return String(index).padStart(3, '0'); },
  now() { return performance.now() / 1000; },
  lineCircleDistance(px, py, dx, dy, cx, cy) {
    const vx = cx - px, vy = cy - py;
    const t = Math.max(0, vx * dx + vy * dy);
    const qx = px + dx * t, qy = py + dy * t;
    return Math.hypot(cx - qx, cy - qy);
  },
  hashString(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
};

class ObjectPool {
  constructor(create, reset, initial = 0) {
    this.create = create;
    this.reset = reset;
    this.free = [];
    for (let i = 0; i < initial; i++) this.free.push(create());
  }
  acquire(data) {
    const object = this.free.pop() || this.create();
    this.reset(object, data);
    return object;
  }
  release(object) { this.free.push(object); }
}
