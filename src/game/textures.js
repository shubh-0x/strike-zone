/**
 * STRIKE ZONE — Procedural Canvas Textures (Ground Concrete, Desert Sand, Base Decals, Sky)
 */
import * as THREE from 'three';

export function createArenaFloorTexture() {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // Sun-baked concrete compound base
  ctx.fillStyle = '#c5b89e';
  ctx.fillRect(0, 0, size, size);

  // Subtle tile grid slabs
  ctx.strokeStyle = 'rgba(72, 62, 48, 0.22)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Organic dusty grit speckle
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const a = 0.04 + Math.random() * 0.09;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,248,225,${a})` : `rgba(82,68,48,${a})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Center asphalt tactical lane strips
  ctx.fillStyle = 'rgba(92, 95, 98, 0.52)';
  ctx.fillRect(size * 0.36, 0, size * 0.28, size);

  // Dashed lane divider
  ctx.strokeStyle = 'rgba(245, 224, 152, 0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([22, 18]);
  ctx.beginPath();
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(size * 0.5, size);
  ctx.stroke();
  ctx.setLineDash([]);

  // Team Alpha (Blue) Base Zone (bottom / +Z)
  ctx.fillStyle = 'rgba(37, 132, 255, 0.18)';
  ctx.fillRect(size * 0.14, size * 0.80, size * 0.72, size * 0.18);
  ctx.strokeStyle = 'rgba(37, 132, 255, 0.72)';
  ctx.lineWidth = 8;
  ctx.strokeRect(size * 0.14, size * 0.80, size * 0.72, size * 0.18);

  // Team Bravo (Red) Base Zone (top / -Z)
  ctx.fillStyle = 'rgba(255, 59, 59, 0.18)';
  ctx.fillRect(size * 0.14, size * 0.02, size * 0.72, size * 0.18);
  ctx.strokeStyle = 'rgba(255, 59, 59, 0.72)';
  ctx.lineWidth = 8;
  ctx.strokeRect(size * 0.14, size * 0.02, size * 0.72, size * 0.18);

  // Midfield dividing line
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.5);
  ctx.lineTo(size, size * 0.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createDesertTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cfab7c';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,235,195,0.09)' : 'rgba(120,86,48,0.09)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 3, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

export function createNameTagSprite(name, team, hp = 100) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 68;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const draw = (curHp) => {
    ctx.clearRect(0, 0, c.width, c.height);
    // Pill backdrop
    ctx.fillStyle = 'rgba(12, 16, 22, 0.72)';
    ctx.beginPath();
    ctx.roundRect(18, 6, 220, 52, 10);
    ctx.fill();

    // Name
    ctx.font = '800 22px Barlow Condensed, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = team === 'blue' ? '#5cb0ff' : '#ff6b6b';
    ctx.fillText(name, 128, 30);

    // HP bar background
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(42, 40, 172, 10);
    // HP fill
    const ratio = Math.max(0, Math.min(1, curHp / 100));
    ctx.fillStyle = team === 'blue' ? '#2c8eff' : '#ff3f3f';
    ctx.fillRect(42, 40, 172 * ratio, 10);
    tex.needsUpdate = true;
  };
  draw(hp);

  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.55, 0.41, 1);
  sprite.userData.updateHp = draw;
  return sprite;
}
