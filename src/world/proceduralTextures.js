// 运行时生成的程序化贴图，避免依赖外部图片资源
import * as THREE from '../../vendor/three.module.js';

function canvasOf(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

/** 柔光圆点：路灯、尾灯光晕、灯光地面投影共用 */
export function makeGlowTexture(size = 128) {
  const c = canvasOf(size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,240,210,0.85)');
  g.addColorStop(0.45, 'rgba(255,220,170,0.28)');
  g.addColorStop(0.75, 'rgba(255,210,150,0.06)');
  g.addColorStop(1.0, 'rgba(255,200,140,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 柏油路面：深灰底 + 细碎噪点 */
export function makeAsphaltTexture(size = 512) {
  const c = canvasOf(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#30343a';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 26000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 28 + Math.random() * 52;
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},${0.25 + Math.random() * 0.5})`;
    ctx.fillRect(x, y, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6);
  }
  // 轻微的车辙 / 补丁感
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 30 + Math.random() * 140;
    const h = 4 + Math.random() * 14;
    ctx.fillStyle = `rgba(${14 + Math.random() * 14},${16 + Math.random() * 14},${19 + Math.random() * 14},0.25)`;
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** 限速标志（白底红圈黑字） */
export function makeSpeedSignTexture(text = '100', size = 256) {
  const c = canvasOf(size);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#f4f6f8';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.47, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d13a32';
  ctx.lineWidth = size * 0.095;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.405, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#15181d';
  ctx.font = `700 ${size * 0.44}px "Segoe UI", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, size / 2, size / 2 + size * 0.015);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 车辆底部接触阴影（软椭圆），避免车辆看起来漂浮 */
export function makeBlobShadowTexture(size = 128) {
  const c = canvasOf(size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.85)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.78, 'rgba(0,0,0,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 云 / 薄雾贴图（远景补光，可选） */
export function makeFogSpriteTexture(size = 256) {
  const c = canvasOf(size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(120,140,175,0.35)');
  g.addColorStop(0.55, 'rgba(90,110,145,0.12)');
  g.addColorStop(1, 'rgba(60,80,110,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
