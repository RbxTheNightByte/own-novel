class Renderer {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.settings = settings;
    this.offscreen = document.createElement('canvas');
    this.off = this.offscreen.getContext('2d', { alpha: false });
    this.width = 1;
    this.height = 1;
    this.depth = [];
    this.fov = Math.PI / 3.05;
    this.maxDistance = 22;
    this.noise = document.createElement('canvas');
    this.noise.width = 180;
    this.noise.height = 180;
    this.noiseCtx = this.noise.getContext('2d');
    this.makeNoise();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }
  setSettings(settings) {
    this.settings = settings;
    this.resize();
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.canvas.style.width = window.innerWidth + 'px';
    this.canvas.style.height = window.innerHeight + 'px';
    this.width = Math.max(240, Math.floor(this.canvas.width * this.settings.renderScale));
    this.height = Math.max(160, Math.floor(this.canvas.height * this.settings.renderScale));
    this.offscreen.width = this.width;
    this.offscreen.height = this.height;
    this.depth = new Float32Array(this.width);
  }
  makeNoise() {
    const image = this.noiseCtx.createImageData(this.noise.width, this.noise.height);
    for (let i = 0; i < image.data.length; i += 4) {
      const v = Math.random() * 255;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
      image.data[i + 3] = Math.random() * 34;
    }
    this.noiseCtx.putImageData(image, 0, 0);
  }
  render(game) {
    const player = game.player;
    const world = game.world;
    if (!world || !player) {
      this.ctx.fillStyle = '#020203';
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      return;
    }
    const shake = game.settings.motion ? game.cameraShake : 0;
    const shakeX = (Math.random() * 2 - 1) * shake * 16;
    const shakeY = (Math.random() * 2 - 1) * shake * 10;
    this.drawScene(world, player, game, shakeX, shakeY);
    this.ctx.save();
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.drawImage(this.offscreen, 0, 0, this.canvas.width, this.canvas.height);
    this.drawPost(game);
    this.ctx.restore();
  }
  drawScene(world, player, game, shakeX, shakeY) {
    const ctx = this.off;
    const w = this.width, h = this.height;
    const room = world.roomAt(player.x, player.y);
    const theme = room ? room.theme : ROOM_THEMES[0];
    const pitchOffset = player.pitch * h * 0.36;
    const bob = game.settings.motion && !player.hidden ? Math.sin(player.bob) * Math.min(8, player.speed * 1.8) : 0;
    const horizon = h / 2 + pitchOffset + bob + shakeY;
    const light = world.getRoomLightAt(player.x, player.y);
    const ceiling = `rgb(${Math.floor(theme.fog[0] * 1.4)},${Math.floor(theme.fog[1] * 1.35)},${Math.floor(theme.fog[2] * 1.5)})`;
    ctx.fillStyle = ceiling;
    ctx.fillRect(0, 0, w, Math.max(0, horizon));
    const floorGradient = ctx.createLinearGradient(0, horizon, 0, h);
    floorGradient.addColorStop(0, `rgb(${theme.floor[0]},${theme.floor[1]},${theme.floor[2]})`);
    floorGradient.addColorStop(1, '#020203');
    ctx.fillStyle = floorGradient;
    ctx.fillRect(0, horizon, w, h - horizon);

    const dirX = Math.cos(player.dir), dirY = Math.sin(player.dir);
    const planeLen = Math.tan(this.fov / 2);
    const planeX = -dirY * planeLen;
    const planeY = dirX * planeLen;
    for (let x = 0; x < w; x++) {
      const cameraX = 2 * x / w - 1;
      const rayDirX = dirX + planeX * cameraX;
      const rayDirY = dirY + planeY * cameraX;
      const hit = this.castRay(world, player.x, player.y, rayDirX, rayDirY);
      const dist = Math.max(0.001, hit.distance * Math.cos(Math.atan(cameraX * planeLen)));
      this.depth[x] = dist;
      const lineHeight = Math.floor(h / dist);
      let drawStart = Math.floor(-lineHeight / 2 + horizon);
      let drawEnd = Math.floor(lineHeight / 2 + horizon);
      const shade = this.wallShade(hit, dist, theme, light, player, world);
      ctx.fillStyle = shade;
      ctx.fillRect(x + shakeX, drawStart, 1.2, drawEnd - drawStart);
      const seam = (Math.floor(hit.wallX * 6) % 2) * 10 - 4;
      if (dist < 12 && hit.tile === TILE.WALL) {
        ctx.fillStyle = `rgba(0,0,0,${Utils.clamp(0.14 - dist * 0.01, 0, 0.12)})`;
        if ((Math.floor(hit.wallX * 12) % 7) === 0) ctx.fillRect(x + shakeX, drawStart, 1, drawEnd - drawStart);
        ctx.fillStyle = `rgba(255,220,160,${Utils.clamp((0.08 + seam / 100) / dist, 0, 0.05)})`;
        ctx.fillRect(x + shakeX, drawStart, 1, Math.max(1, lineHeight * 0.03));
      }
    }
    this.drawSprites(world, player, game, dirX, dirY, planeX, planeY, horizon, shakeX);
  }
  castRay(world, px, py, rayDirX, rayDirY) {
    let mapX = Math.floor(px), mapY = Math.floor(py);
    const deltaDistX = Math.abs(1 / (rayDirX || 0.000001));
    const deltaDistY = Math.abs(1 / (rayDirY || 0.000001));
    let stepX, stepY, sideDistX, sideDistY;
    if (rayDirX < 0) { stepX = -1; sideDistX = (px - mapX) * deltaDistX; }
    else { stepX = 1; sideDistX = (mapX + 1.0 - px) * deltaDistX; }
    if (rayDirY < 0) { stepY = -1; sideDistY = (py - mapY) * deltaDistY; }
    else { stepY = 1; sideDistY = (mapY + 1.0 - py) * deltaDistY; }
    let side = 0, tile = TILE.WALL, distance = this.maxDistance;
    for (let i = 0; i < 72; i++) {
      if (sideDistX < sideDistY) { sideDistX += deltaDistX; mapX += stepX; side = 0; }
      else { sideDistY += deltaDistY; mapY += stepY; side = 1; }
      tile = world.inBounds(mapX, mapY) ? world.tiles[world.index(mapX, mapY)] : TILE.WALL;
      if (world.isTileSolid(tile)) {
        distance = side === 0 ? (mapX - px + (1 - stepX) / 2) / rayDirX : (mapY - py + (1 - stepY) / 2) / rayDirY;
        break;
      }
    }
    if (!Number.isFinite(distance) || distance < 0) distance = this.maxDistance;
    let wallX = side === 0 ? py + distance * rayDirY : px + distance * rayDirX;
    wallX -= Math.floor(wallX);
    return { distance, tile, side, wallX, mapX, mapY };
  }
  wallShade(hit, dist, theme, light, player, world) {
    let rgb = theme.wall;
    if (hit.tile === TILE.DOOR || hit.tile === TILE.LOCKED_DOOR) rgb = hit.tile === TILE.LOCKED_DOOR ? [88, 54, 32] : [92, 62, 35];
    const flashlightCone = player.flashlightOn && player.flashlight > 0 ? Utils.clamp(1.25 - dist / 11, 0, 1) * (0.55 + player.flashlight / 220) : 0;
    const fog = Utils.clamp(dist / this.maxDistance, 0, 1);
    let brightness = (0.18 + light * 0.62 + flashlightCone * 0.75) * (hit.side ? 0.76 : 1);
    if (hit.tile === TILE.LOCKED_DOOR) brightness += 0.08 * Math.sin(world.time * 2.7);
    brightness *= 1 - fog * 0.72;
    const grain = ((Math.sin(hit.mapX * 13.13 + hit.mapY * 7.77 + hit.wallX * 8) + 1) * 0.045);
    brightness += grain;
    const r = Math.floor(Utils.clamp(rgb[0] * brightness, 0, 255));
    const g = Math.floor(Utils.clamp(rgb[1] * brightness, 0, 255));
    const b = Math.floor(Utils.clamp(rgb[2] * brightness, 0, 255));
    return `rgb(${r},${g},${b})`;
  }
  drawSprites(world, player, game, dirX, dirY, planeX, planeY, horizon, shakeX) {
    const maxSpriteDistance2 = (this.maxDistance + 2) * (this.maxDistance + 2);
    const sprites = world.activeSprites()
      .concat(game.entities ? game.entities.sprites() : [])
      .filter(sprite => Utils.dist2(player.x, player.y, sprite.x, sprite.y) <= maxSpriteDistance2);
    sprites.sort((a, b) => Utils.dist2(player.x, player.y, b.x, b.y) - Utils.dist2(player.x, player.y, a.x, a.y));
    const invDet = 1.0 / (planeX * dirY - dirX * planeY);
    for (const sprite of sprites) {
      const sx = sprite.x - player.x, sy = sprite.y - player.y;
      const transformX = invDet * (dirY * sx - dirX * sy);
      const transformY = invDet * (-planeY * sx + planeX * sy);
      if (transformY <= 0.05 || transformY > this.maxDistance) continue;
      const screenX = Math.floor((this.width / 2) * (1 + transformX / transformY));
      const baseSize = this.spriteBaseSize(sprite.type) * (sprite.radius || 0.45);
      const spriteHeight = Math.abs(Math.floor(this.height / transformY * baseSize));
      const spriteWidth = Math.abs(Math.floor(this.height / transformY * baseSize * this.spriteAspect(sprite.type)));
      const startY = Math.floor(horizon - spriteHeight * this.spriteYOffset(sprite.type));
      const endY = startY + spriteHeight;
      const startX = Math.floor(screenX - spriteWidth / 2 + shakeX);
      const endX = startX + spriteWidth;
      if (endX < 0 || startX >= this.width) continue;
      let visible = false;
      for (let stripe = Math.max(0, startX); stripe < Math.min(this.width, endX); stripe += Math.max(1, Math.floor(spriteWidth / 5))) {
        if (transformY < this.depth[stripe]) { visible = true; break; }
      }
      if (!visible) continue;
      this.drawSpriteShape(this.off, sprite, startX, startY, spriteWidth, spriteHeight, transformY, game);
    }
  }
  spriteBaseSize(type) {
    return ({ wardrobe: 2.3, bed: 1.5, drawer: 1.3, table: 1.0, chair: 1.0, lamp: 0.9, key: 0.75, note: 0.85, painting: 1.2, plant: 1.2, luggage: 1.1, breaker: 2.8, lurker: 2.45, gaze: 1.55, smile: 3.0 })[type] || 1.1;
  }
  spriteAspect(type) {
    return ({ wardrobe: 0.72, bed: 1.8, drawer: 1.1, lamp: 0.55, key: 0.52, note: 0.72, plant: 0.7, breaker: 1.2, lurker: 0.7, gaze: 1.25, smile: 1.15 })[type] || 1;
  }
  spriteYOffset(type) {
    return ({ lamp: 1.35, key: 0.38, note: 0.7, painting: 0.82, bed: 0.42, table: 0.48, chair: 0.52, luggage: 0.38, gaze: 0.75 })[type] || 0.82;
  }
  drawSpriteShape(ctx, sprite, x, y, w, h, dist, game) {
    const alpha = Utils.clamp(1 - dist / this.maxDistance, 0.08, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    const type = sprite.type;
    if (type === 'lamp') {
      const glow = ctx.createRadialGradient(x + w/2, y + h/2, 1, x + w/2, y + h/2, w * 1.7);
      glow.addColorStop(0, 'rgba(255,214,131,0.45)'); glow.addColorStop(1, 'rgba(255,214,131,0)');
      ctx.fillStyle = glow; ctx.fillRect(x - w, y - h, w * 3, h * 3);
      ctx.fillStyle = '#d0a45f'; ctx.fillRect(x + w*0.38, y + h*0.20, w*0.24, h*0.55);
      ctx.fillStyle = '#24170d'; ctx.fillRect(x + w*0.25, y + h*0.67, w*0.50, h*0.12);
    } else if (type === 'wardrobe') {
      ctx.fillStyle = '#2b1a12'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#4a2b18'; ctx.fillRect(x + w*0.07, y + h*0.04, w*0.38, h*0.90); ctx.fillRect(x + w*0.55, y + h*0.04, w*0.38, h*0.90);
      ctx.fillStyle = '#c29248'; ctx.fillRect(x + w*0.46, y + h*0.48, w*0.04, w*0.04); ctx.fillRect(x + w*0.52, y + h*0.48, w*0.04, w*0.04);
    } else if (type === 'bed') {
      ctx.fillStyle = '#211717'; ctx.fillRect(x, y + h*0.38, w, h*0.32);
      ctx.fillStyle = '#514038'; ctx.fillRect(x + w*0.05, y + h*0.26, w*0.9, h*0.24);
      ctx.fillStyle = '#76695d'; ctx.fillRect(x + w*0.08, y + h*0.20, w*0.28, h*0.18);
    } else if (type === 'drawer') {
      ctx.fillStyle = '#3a2518'; ctx.fillRect(x, y + h*0.12, w, h*0.78);
      ctx.fillStyle = '#5b3a22'; for (let i=0;i<3;i++) ctx.fillRect(x+w*0.1, y+h*(0.2+i*0.22), w*0.8, h*0.13);
      ctx.fillStyle = '#b08340'; ctx.fillRect(x+w*0.47, y+h*0.5, w*0.06, h*0.04);
    } else if (type === 'key') {
      ctx.fillStyle = '#e1bd64'; ctx.beginPath(); ctx.arc(x+w/2, y+h*0.45, w*0.18, 0, Math.PI*2); ctx.fill();
      ctx.fillRect(x+w*0.48, y+h*0.45, w*0.08, h*0.38); ctx.fillRect(x+w*0.55, y+h*0.73, w*0.2, h*0.05);
    } else if (type === 'note') {
      ctx.fillStyle = '#d6c7a8'; ctx.fillRect(x+w*0.1, y+h*0.1, w*0.8, h*0.72);
      ctx.fillStyle = 'rgba(52,34,24,0.5)'; for (let i=0;i<4;i++) ctx.fillRect(x+w*0.22, y+h*(0.24+i*0.12), w*0.55, 1);
    } else if (type === 'painting') {
      ctx.fillStyle = '#604324'; ctx.fillRect(x, y+h*0.05, w, h*0.65); ctx.fillStyle = '#101014'; ctx.fillRect(x+w*0.08, y+h*0.12, w*0.84, h*0.51);
      ctx.fillStyle = 'rgba(160,30,40,0.35)'; ctx.fillRect(x+w*0.42, y+h*0.18, w*0.16, h*0.38);
    } else if (type === 'plant') {
      ctx.fillStyle = '#36251d'; ctx.fillRect(x+w*0.3, y+h*0.55, w*0.4, h*0.33); ctx.fillStyle = '#2d4d35';
      for (let i=0;i<7;i++) { ctx.beginPath(); ctx.ellipse(x+w*(0.2+i*0.1), y+h*(0.45-Math.sin(i)*0.12), w*0.08, h*0.25, i, 0, Math.PI*2); ctx.fill(); }
    } else if (type === 'luggage' || type === 'table' || type === 'chair') {
      ctx.fillStyle = type === 'luggage' ? '#3f2926' : '#332117'; ctx.fillRect(x, y+h*0.36, w, h*0.32);
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x+w*0.1, y+h*0.65, w*0.8, h*0.1);
    } else if (type === 'breaker') {
      const pulse = 0.45 + Math.sin(game.time * 28) * 0.25;
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = `rgba(7,7,8,${0.8 + pulse*0.2})`; ctx.beginPath(); ctx.ellipse(x+w/2, y+h*0.5, w*0.45, h*0.44, 0, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,210,0.55)'; for (let i=0;i<5;i++) ctx.fillRect(x+w*(0.2+i*0.13), y+h*(0.36+Math.sin(i+game.time*18)*0.08), w*0.07, h*0.08);
    } else if (type === 'lurker') {
      ctx.fillStyle = 'rgba(0,0,0,0.92)'; ctx.beginPath(); ctx.ellipse(x+w/2, y+h*0.5, w*0.32, h*0.48, 0, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = 'rgba(190,220,255,0.8)'; ctx.fillRect(x+w*0.42, y+h*0.34, w*0.05, h*0.03); ctx.fillRect(x+w*0.54, y+h*0.34, w*0.05, h*0.03);
    } else if (type === 'gaze') {
      const glow = ctx.createRadialGradient(x+w/2, y+h/2, 1, x+w/2, y+h/2, w);
      glow.addColorStop(0, 'rgba(180,30,50,0.55)'); glow.addColorStop(1, 'rgba(180,30,50,0)'); ctx.fillStyle = glow; ctx.fillRect(x-w/2, y-h/2, w*2, h*2);
      for (let i=0;i<9;i++) { const ex=x+w*(0.2+(i%3)*0.28), ey=y+h*(0.2+Math.floor(i/3)*0.2); ctx.fillStyle='#f2d9b2'; ctx.beginPath(); ctx.ellipse(ex, ey, w*0.10, h*0.06, 0, 0, Math.PI*2); ctx.fill(); ctx.fillStyle='#111'; ctx.beginPath(); ctx.arc(ex, ey, Math.max(1,w*0.025),0,Math.PI*2); ctx.fill(); }
    } else if (type === 'smile') {
      ctx.fillStyle = 'rgba(2,2,2,0.94)'; ctx.beginPath(); ctx.ellipse(x+w/2, y+h*0.5, w*0.44, h*0.48, 0, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(2, w*0.025); ctx.beginPath(); ctx.arc(x+w/2, y+h*0.50, w*0.24, 0.08*Math.PI, 0.92*Math.PI); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fillRect(x+w*0.34, y+h*0.34, w*0.08, h*0.08); ctx.fillRect(x+w*0.58, y+h*0.34, w*0.08, h*0.08);
    }
    ctx.restore();
  }
  drawPost(game) {
    const ctx = this.ctx;
    const w = this.canvas.width, h = this.canvas.height;
    const player = game.player;
    const light = game.world ? game.world.getRoomLightAt(player.x, player.y) : 0.3;
    ctx.save();
    const darkness = Utils.clamp(0.74 - light * 0.28 + (player.flashlightOn ? 0.05 : 0.18), 0.42, 0.91);
    ctx.fillStyle = `rgba(0,0,0,${darkness})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-out';
    const beam = player.flashlightOn && player.flashlight > 0 ? 1 : 0;
    const r1 = beam ? Math.min(w, h) * 0.10 : Math.min(w, h) * 0.035;
    const r2 = beam ? Math.min(w, h) * (0.38 + player.flashlight / 500) : Math.min(w, h) * 0.18;
    const grad = ctx.createRadialGradient(w/2, h/2, r1, w/2, h/2, r2);
    grad.addColorStop(0, `rgba(0,0,0,${beam ? 0.95 : 0.35})`);
    grad.addColorStop(0.62, `rgba(0,0,0,${beam ? 0.55 : 0.16})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad; ctx.fillRect(0,0,w,h);
    ctx.globalCompositeOperation = 'source-over';
    const vignette = ctx.createRadialGradient(w/2, h/2, Math.min(w,h)*0.26, w/2, h/2, Math.max(w,h)*0.68);
    vignette.addColorStop(0, 'rgba(0,0,0,0)'); vignette.addColorStop(1, 'rgba(0,0,0,0.88)'); ctx.fillStyle = vignette; ctx.fillRect(0,0,w,h);
    if (player.damageFlash > 0) { ctx.fillStyle = `rgba(110,0,8,${player.damageFlash*0.30})`; ctx.fillRect(0,0,w,h); }
    if (game.entities && game.entities.dangerLevel > 0.65) {
      ctx.fillStyle = `rgba(120,0,20,${(game.entities.dangerLevel-0.65)*0.14})`; ctx.fillRect(0,0,w,h);
    }
    ctx.globalAlpha = 0.13;
    ctx.drawImage(this.noise, (Math.random()*-40)|0, (Math.random()*-40)|0, w+80, h+80);
    ctx.globalAlpha = 1;
    if (game.settings.motion && game.cameraShake > 0.12) {
      ctx.strokeStyle = `rgba(255,0,40,${game.cameraShake*0.16})`; ctx.lineWidth = 3; ctx.strokeRect(8, 8, w-16, h-16);
      ctx.strokeStyle = `rgba(50,120,255,${game.cameraShake*0.10})`; ctx.strokeRect(14, 10, w-28, h-20);
    }
    ctx.restore();
  }
}
