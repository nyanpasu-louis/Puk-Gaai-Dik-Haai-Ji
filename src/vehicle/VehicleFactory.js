// 程序化车辆建模：轿车 / SUV / 面包车 / 卡车 / 玩家轿车（含驾驶舱内饰）
import * as THREE from '../../vendor/three.module.js';
import { makeBlobShadowTexture } from '../world/proceduralTextures.js';

const materialCache = new Map();
const geometryCache = new Map();
const sharedResources = new WeakSet();

function paintMaterial(hex) {
  const key = `paint:${hex}`;
  if (!materialCache.has(key)) {
    const material = new THREE.MeshStandardMaterial({
      color: hex,
      metalness: 0.18,
      roughness: 0.42,
    });
    materialCache.set(key, material);
    sharedResources.add(material);
  }
  return materialCache.get(key);
}

const MAT = {
  glass: new THREE.MeshStandardMaterial({ color: 0x101821, metalness: 0.85, roughness: 0.12 }),
  trim: new THREE.MeshStandardMaterial({ color: 0x14171c, metalness: 0.3, roughness: 0.65 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xa6aeb8, metalness: 0.95, roughness: 0.22 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.9 }),
  hub: new THREE.MeshStandardMaterial({ color: 0xaab1ba, metalness: 0.85, roughness: 0.35 }),
  plate: new THREE.MeshStandardMaterial({ color: 0xd6dce3, roughness: 0.65 }),
  cabinDark: new THREE.MeshStandardMaterial({ color: 0x07080b, roughness: 0.94, metalness: 0.03 }),
  cabinSoft: new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.96, metalness: 0.02 }),
  glassPlate: new THREE.MeshStandardMaterial({
    color: 0x0a1017, metalness: 0.8, roughness: 0.15, transparent: true, opacity: 0.55,
  }),
};
for (const material of Object.values(MAT)) sharedResources.add(material);

/** 上窄下宽的梯形盒：车身座舱、保险杠倒角等低多边形造型基础 */
function taperedBox(widthBottom, widthTop, depthBottom, depthTop, height) {
  const key = `taper:${widthBottom}:${widthTop}:${depthBottom}:${depthTop}:${height}`;
  if (geometryCache.has(key)) return geometryCache.get(key);
  const wb = widthBottom / 2;
  const wt = widthTop / 2;
  const db = depthBottom / 2;
  const dt = depthTop / 2;
  const hy = height / 2;
  const v = [
    -wb, -hy, -db, wb, -hy, -db, wb, -hy, db, -wb, -hy, db,
    -wt, hy, -dt, wt, hy, -dt, wt, hy, dt, -wt, hy, dt,
  ];
  const idx = [
    0, 1, 2, 0, 2, 3,     // bottom
    4, 6, 5, 4, 7, 6,     // top
    0, 5, 1, 0, 4, 5,     // back (-z)
    2, 7, 3, 2, 6, 7,     // front (+z)
    3, 4, 0, 3, 7, 4,     // left
    1, 6, 2, 1, 5, 6,     // right
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.setIndex(idx);
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  geometryCache.set(key, flat);
  sharedResources.add(flat);
  return flat;
}

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const key = `box:${w}:${h}:${d}`;
  let geo = geometryCache.get(key);
  if (!geo) {
    geo = new THREE.BoxGeometry(w, h, d);
    geometryCache.set(key, geo);
    sharedResources.add(geo);
  }
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function createWheel(radius, width) {
  const pivot = new THREE.Group();
  const spin = new THREE.Group();
  pivot.add(spin);

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 16, 1);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, MAT.tire);
  tire.castShadow = true;

  const hubGeo = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width * 1.04, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, MAT.hub);

  const spokeGeo = new THREE.BoxGeometry(width * 1.06, radius * 1.55, 0.055);
  const spokeA = new THREE.Mesh(spokeGeo, MAT.hub);
  spokeA.rotation.x = Math.PI / 4;
  const spokeB = spokeA.clone();
  spokeB.rotation.x = -Math.PI / 4;

  spin.add(tire, hub, spokeA, spokeB);
  return { pivot, spin };
}

let blobTexture = null;

/** 车底软阴影，避免夜间车辆"漂浮"在路面上 */
function addBlobShadow(group, width, length) {
  if (!blobTexture) {
    blobTexture = makeBlobShadowTexture();
    sharedResources.add(blobTexture);
  }
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: blobTexture,
    color: 0x000000,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(width * 1.6, 1, length * 1.16);
  mesh.position.y = 0.025;
  mesh.renderOrder = 1;
  group.add(mesh);
}

function addWheels(body, config) {  const wheels = [];
  const { radius, width, track, wheelBase } = config;
  const positions = [
    { x: -track / 2, z: wheelBase / 2, front: true },
    { x: track / 2, z: wheelBase / 2, front: true },
    { x: -track / 2, z: -wheelBase / 2, front: false },
    { x: track / 2, z: -wheelBase / 2, front: false },
  ];
  for (const p of positions) {
    const w = createWheel(radius, width);
    w.pivot.position.set(p.x, radius, p.z);
    w.front = p.front;
    body.add(w.pivot);
    wheels.push(w);
  }
  return wheels;
}

function addLights(body, mats, config) {
  const { width, length, frontY, rearY } = config;
  const hx = width / 2 - 0.28;
  const halfL = length / 2;
  for (const sx of [-1, 1]) {
    const head = box(0.34, 0.12, 0.06, mats.headlight, sx * hx, frontY, halfL + 0.005);
    head.castShadow = false;
    body.add(head);

    const tail = box(0.38, 0.13, 0.06, mats.brake, sx * hx, rearY, -halfL - 0.005);
    tail.castShadow = false;
    body.add(tail);

    const ind = box(0.1, 0.12, 0.05, mats.indicator, sx * (hx + 0.28), frontY, halfL + 0.01);
    ind.castShadow = false;
    body.add(ind);
    const indR = box(0.12, 0.12, 0.05, mats.indicator, sx * (hx + 0.26), rearY, -halfL - 0.01);
    indR.castShadow = false;
    body.add(indR);

    const rev = box(0.12, 0.09, 0.05, mats.reverse, sx * (hx - 0.24), rearY - 0.12, -halfL - 0.01);
    rev.castShadow = false;
    body.add(rev);
  }
}

function createDynamicMats() {
  return {
    headlight: new THREE.MeshStandardMaterial({
      color: 0x2b2a24, emissive: 0xfff0c8, emissiveIntensity: 2.2, roughness: 0.35, toneMapped: false,
    }),
    brake: new THREE.MeshStandardMaterial({
      color: 0x3a0b0b, emissive: 0xff1a12, emissiveIntensity: 1.2, roughness: 0.4, toneMapped: false,
    }),
    indicator: new THREE.MeshStandardMaterial({
      color: 0x3a2a0a, emissive: 0xff9a2e, emissiveIntensity: 0.25, roughness: 0.4, toneMapped: false,
    }),
    reverse: new THREE.MeshStandardMaterial({
      color: 0x2c2f33, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.4, toneMapped: false,
    }),
  };
}

// ------------------------------------------------------------------ 车型
function buildSedan(paintHex, opts = {}) {
  const paint = paintMaterial(paintHex);
  const mats = createDynamicMats();
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const width = opts.width ?? 1.86;
  const length = opts.length ?? 4.5;
  const wheelRadius = opts.wheelRadius ?? 0.33;
  const track = width - 0.18;

  const lower = new THREE.Mesh(taperedBox(width * 0.96, width * 0.99, length, length * 0.95, 0.46), paint);
  lower.position.y = 0.71;
  body.add(lower);

  // 轮拱间的暗色底板（窄一些，让车轮可见）
  const under = box(width * 0.56, 0.12, length * 0.86, MAT.trim, 0, 0.52, 0);
  under.castShadow = false;
  body.add(under);

  const hood = box(width * 0.9, 0.1, 1.15, paint, 0, 0.9, length * 0.33);
  hood.castShadow = false;
  body.add(hood);
  const trunk = box(width * 0.9, 0.1, 0.85, paint, 0, 0.9, -length * 0.36);
  trunk.castShadow = false;
  body.add(trunk);

  const cabin = new THREE.Mesh(taperedBox(1.7, 1.4, 2.4, 1.35, 0.55), MAT.glass);
  cabin.position.set(0, 1.21, -0.2);
  body.add(cabin);

  const roof = box(1.42, 0.06, 1.4, paint, 0, 1.475, -0.22);
  body.add(roof);

  // C 柱与腰线，打破座舱的“黑盒子”观感
  for (const sx of [-1, 1]) {
    const cPillar = box(0.1, 0.5, 0.34, paint, sx * 0.74, 1.22, -1.06);
    cPillar.rotation.x = -0.42;
    body.add(cPillar);
    body.add(box(0.03, 0.035, 3.1, MAT.chrome, sx * (width / 2 - 0.01), 0.95, -0.15));
  }

  // 前后保险杠 / 格栅 / 车镜
  body.add(box(width, 0.2, 0.24, MAT.trim, 0, 0.52, length / 2 - 0.08));
  body.add(box(width, 0.2, 0.24, MAT.trim, 0, 0.52, -length / 2 + 0.08));
  body.add(box(1.1, 0.16, 0.06, MAT.trim, 0, 0.74, length / 2 + 0.02));
  body.add(box(0.42, 0.14, 0.05, MAT.plate, 0, 0.62, -length / 2 - 0.03));
  body.add(box(0.1, 0.08, 0.24, paint, -width / 2 - 0.04, 1.05, 0.55));
  body.add(box(0.1, 0.08, 0.24, paint, width / 2 + 0.04, 1.05, 0.55));

  addLights(body, mats, { width, length, frontY: 0.78, rearY: 0.82 });
  const wheels = addWheels(body, { radius: wheelRadius, width: 0.24, track, wheelBase: 2.72 });
  addBlobShadow(group, width, length);

  return {
    group, body, wheels, mats, interior: null,
    halfLength: length / 2, halfWidth: width / 2, eyeHeight: 1.15,
  };
}

function buildSUV(paintHex) {
  const paint = paintMaterial(paintHex);
  const mats = createDynamicMats();
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const width = 1.95;
  const length = 4.72;
  const wheelRadius = 0.37;
  const track = width - 0.1;

  const lower = new THREE.Mesh(taperedBox(width, width * 0.98, length, length * 0.96, 0.78), paint);
  lower.position.y = 0.82;
  body.add(lower);

  const cabin = new THREE.Mesh(taperedBox(1.82, 1.58, 3.15, 2.05, 0.66), MAT.glass);
  cabin.position.set(0, 1.54, -0.15);
  body.add(cabin);

  const roof = box(1.6, 0.08, 2.05, paint, 0, 1.87, -0.18);
  body.add(roof);
  // 行李架
  body.add(box(0.06, 0.05, 1.7, MAT.trim, -0.6, 1.94, -0.2));
  body.add(box(0.06, 0.05, 1.7, MAT.trim, 0.6, 1.94, -0.2));

  body.add(box(width, 0.22, 0.26, MAT.trim, 0, 0.62, length / 2 - 0.06));
  body.add(box(width, 0.22, 0.26, MAT.trim, 0, 0.62, -length / 2 + 0.06));
  body.add(box(1.15, 0.2, 0.06, MAT.trim, 0, 0.95, length / 2 + 0.02));
  body.add(box(0.42, 0.14, 0.05, MAT.plate, 0, 0.7, -length / 2 - 0.03));
  body.add(box(0.12, 0.09, 0.26, paint, -width / 2 - 0.05, 1.4, 0.7));
  body.add(box(0.12, 0.09, 0.26, paint, width / 2 + 0.05, 1.4, 0.7));

  addLights(body, mats, { width, length, frontY: 0.98, rearY: 1.05 });
  const wheels = addWheels(body, { radius: wheelRadius, width: 0.27, track, wheelBase: 2.85 });
  addBlobShadow(group, width, length);

  return {
    group, body, wheels, mats, interior: null,
    halfLength: length / 2, halfWidth: width / 2, eyeHeight: 1.3,
  };
}

function buildVan(paintHex) {
  const paint = paintMaterial(paintHex);
  const mats = createDynamicMats();
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const width = 1.98;
  const length = 5.0;
  const wheelRadius = 0.34;
  const track = width - 0.14;

  const lower = new THREE.Mesh(taperedBox(width, width, length, length * 0.97, 1.85), paint);
  lower.position.y = 1.13;
  body.add(lower);

  // 前风挡 + 侧窗
  const windshield = box(width * 0.9, 0.62, 0.06, MAT.glass, 0, 1.62, length / 2 + 0.005);
  body.add(windshield);
  const sideGlassA = box(0.05, 0.5, 1.5, MAT.glass, -width / 2, 1.65, 1.15);
  const sideGlassB = box(0.05, 0.5, 1.5, MAT.glass, width / 2, 1.65, 1.15);
  body.add(sideGlassA, sideGlassB);

  body.add(box(width, 0.24, 0.26, MAT.trim, 0, 0.6, length / 2 - 0.06));
  body.add(box(width, 0.24, 0.26, MAT.trim, 0, 0.6, -length / 2 + 0.06));
  body.add(box(0.42, 0.14, 0.05, MAT.plate, 0, 0.68, -length / 2 - 0.03));

  addLights(body, mats, { width, length, frontY: 0.95, rearY: 1.0 });
  const wheels = addWheels(body, { radius: wheelRadius, width: 0.26, track, wheelBase: 3.1 });
  addBlobShadow(group, width, length);

  return {
    group, body, wheels, mats, interior: null,
    halfLength: length / 2, halfWidth: width / 2, eyeHeight: 1.5,
  };
}

function buildTruck(paintHex) {
  const paint = paintMaterial(paintHex);
  const mats = createDynamicMats();
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const cabWidth = 2.32;
  const trailerMat = new THREE.MeshStandardMaterial({
    color: 0x8d939c, metalness: 0.25, roughness: 0.7,
  });
  const trailerDark = new THREE.MeshStandardMaterial({
    color: 0x3b4048, metalness: 0.25, roughness: 0.8,
  });

  // 驾驶室
  const cab = box(cabWidth, 2.3, 2.1, paint, 0, 1.62, 2.9);
  body.add(cab);
  const windshield = box(cabWidth * 0.9, 0.8, 0.06, MAT.glass, 0, 2.2, 3.97);
  body.add(windshield);
  const sideWin = box(0.05, 0.65, 0.9, MAT.glass, -cabWidth / 2, 2.15, 3.3);
  const sideWinR = box(0.05, 0.65, 0.9, MAT.glass, cabWidth / 2, 2.15, 3.3);
  body.add(sideWin, sideWinR);
  body.add(box(cabWidth, 0.3, 0.3, MAT.trim, 0, 0.62, 3.95));
  body.add(box(cabWidth * 0.6, 0.24, 0.08, MAT.trim, 0, 1.55, 3.97));

  // 挂车
  const trailer = box(2.46, 2.8, 7.6, trailerMat, 0, 1.95, -1.4);
  body.add(trailer);
  body.add(box(2.48, 0.5, 7.62, trailerDark, 0, 0.62, -1.4));
  body.add(box(2.48, 0.12, 7.62, trailerDark, 0, 3.32, -1.4));
  // 尾部标识板
  body.add(box(1.9, 0.42, 0.06, MAT.plate, 0, 1.25, -5.23));

  // 后部防撞栏
  body.add(box(2.2, 0.16, 0.14, MAT.trim, 0, 0.55, -5.2));

  const lightConfig = { width: cabWidth, length: 10.2, frontY: 1.05, rearY: 0.95 };
  addLights(body, mats, lightConfig);

  // 卡车尾部灯位再往两侧一点
  const wheels = [];
  const track = 1.85;
  const front = [-track / 2, track / 2];
  for (const x of front) {
    const w = createWheel(0.46, 0.3);
    w.pivot.position.set(x, 0.46, 3.0);
    w.front = true;
    body.add(w.pivot);
    wheels.push(w);
  }
  for (const z of [-3.4, -4.6]) {
    for (const x of front) {
      const w = createWheel(0.46, 0.3);
      w.pivot.position.set(x, 0.46, z);
      w.front = false;
      body.add(w.pivot);
      wheels.push(w);
    }
  }

  addBlobShadow(group, 2.46, 10.2);

  return {
    group, body, wheels, mats, interior: null,
    halfLength: 5.3, halfWidth: 1.26, eyeHeight: 2.4,
  };
}
// ------------------------------------------------------------------ 玩家内饰
function buildInterior() {
  const g = new THREE.Group();
  const dashMat = MAT.cabinDark;
  const trimMat = MAT.cabinSoft;

  // 仪表台（压低高度，避免遮挡前方视野）
  const dash = box(1.7, 0.3, 0.5, dashMat, 0, 0.84, 1.02);
  g.add(dash);
  const dashTop = box(1.74, 0.05, 0.5, trimMat, 0, 1.0, 0.98);
  g.add(dashTop);
  // 仪表罩
  g.add(box(0.5, 0.14, 0.22, trimMat, -0.36, 1.02, 1.1));
  // 中控台
  g.add(box(0.34, 0.36, 0.95, trimMat, 0, 0.7, 0.7));
  g.add(box(0.22, 0.09, 0.15, MAT.chrome, 0, 0.92, 0.84));
  // 出风口
  g.add(box(0.3, 0.09, 0.06, MAT.trim, 0.42, 1.0, 1.2));

  // A 柱
  for (const s of [-1, 1]) {
    const pillar = box(0.09, 0.6, 0.09, dashMat, s * 0.73, 1.3, 0.65);
    pillar.rotation.z = -s * 0.3;
    pillar.rotation.x = 0.2;
    g.add(pillar);
    // 门板
    g.add(box(0.06, 0.46, 1.7, dashMat, s * 0.87, 0.95, -0.05));
  }

  // 顶棚与风挡上沿
  g.add(box(1.46, 0.07, 0.16, dashMat, 0, 1.52, 0.6));
  const headliner = box(1.5, 0.03, 2.2, trimMat, 0, 1.56, -0.45);
  g.add(headliner);
  // 后隔板
  g.add(box(1.46, 0.05, 0.45, trimMat, 0, 1.03, -1.7));

  // 车内微弱照明
  const light = new THREE.PointLight(0x9fb8dd, 0.32, 4.2, 1.4);
  light.position.set(0, 1.4, -0.25);
  g.add(light);

  return g;
}

// ------------------------------------------------------------------ 对外接口
const BUILDERS = {
  sedan: (hex) => buildSedan(hex),
  suv: (hex) => buildSUV(hex),
  van: (hex) => buildVan(hex),
  truck: (hex) => buildTruck(hex),
};

export function buildVehicle(type, colorHex) {
  const builder = BUILDERS[type] || BUILDERS.sedan;
  const model = builder(colorHex);
  model.type = type;
  return model;
}

export function buildPlayerVehicle(colorHex = 0x2c3f58) {
  const model = buildSedan(colorHex, { width: 1.88, length: 4.56 });
  const interior = buildInterior();
  model.body.add(interior);
  model.interior = interior;

  // 玩家车灯：近光 / 远光两个聚光灯 + 灯罩材质
  const lowBeam = new THREE.SpotLight(0xfff0cc, 14, 150, 0.56, 0.55, 0);
  lowBeam.position.set(0, 0.86, 2.1);
  lowBeam.target.position.set(0, -0.75, 44);
  model.group.add(lowBeam, lowBeam.target);

  const highBeam = new THREE.SpotLight(0xfff8e6, 0.0, 210, 0.36, 0.42, 0);
  highBeam.position.set(0, 0.9, 2.15);
  highBeam.target.position.set(0, -0.55, 80);
  model.group.add(highBeam, highBeam.target);

  model.lowBeam = lowBeam;
  model.highBeam = highBeam;
  model.eyeHeight = 1.24;
  model.halfLength = 2.28;
  model.halfWidth = 0.94;
  return model;
}

export function isSharedVehicleResource(resource) {
  return sharedResources.has(resource);
}

export { MAT as VEHICLE_MATERIALS };
