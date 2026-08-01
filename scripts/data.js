const TILE = Object.freeze({ FLOOR: 0, WALL: 1, DOOR: 2, LOCKED_DOOR: 3 });
const GAME_STATE = Object.freeze({ BOOT: 'boot', MENU: 'menu', PLAYING: 'playing', PAUSED: 'paused', DEAD: 'dead', SETTINGS: 'settings' });

const DEFAULT_SETTINGS = Object.freeze({
  volume: 0.74,
  sensitivity: 0.0027,
  renderScale: 0.82,
  motion: true,
  reducedFlicker: false,
  subtitles: true,
  fps: false
});

const ROOM_THEMES = Object.freeze([
  { id: 'lobby', wall: [52, 42, 34], floor: [30, 25, 22], trim: [105, 75, 42], fog: [8, 7, 9] },
  { id: 'library', wall: [45, 30, 26], floor: [24, 18, 17], trim: [84, 55, 35], fog: [7, 6, 8] },
  { id: 'suite', wall: [39, 42, 47], floor: [20, 22, 26], trim: [75, 74, 79], fog: [6, 8, 11] },
  { id: 'service', wall: [34, 37, 34], floor: [18, 20, 18], trim: [64, 72, 58], fog: [7, 9, 7] },
  { id: 'gallery', wall: [49, 36, 43], floor: [26, 21, 24], trim: [96, 66, 76], fog: [10, 7, 9] }
]);

const NOTE_LINES = Object.freeze([
  'The numbers change when nobody is watching. Count anyway.',
  'If the lamps stutter together, leave the room and hide. Fast.',
  'The thing with too many eyes only hurts you when you answer its stare.',
  'Some doors remember keys. Some keys remember hands.',
  'Crouch under the fallen furniture. Running makes the floor listen.',
  'The wardrobes are not safe. They are simply safer than the hall.',
  'When the music wakes, do not conserve your breath.'
]);

const ENTITY_TIPS = Object.freeze({
  breaker: 'The Breaker announces itself with violent flickering and a rushing roar. Hide in wardrobes or under beds before it arrives.',
  lurker: 'The Lurker retreats from a steady flashlight beam. Keep the light on it until the whisper stops.',
  gaze: 'The Gaze punishes curiosity. Look away and move around it.',
  smile: 'During a chase, sprint through numbered doors and crouch under obstacles. Do not stop to loot.',
  darkness: 'Your flashlight battery is limited. Search drawers and side rooms for batteries.'
});

const LOOT_LABELS = Object.freeze({
  battery: 'Battery',
  bandage: 'Bandage',
  key: 'Key',
  coin: 'Old Coin'
});
