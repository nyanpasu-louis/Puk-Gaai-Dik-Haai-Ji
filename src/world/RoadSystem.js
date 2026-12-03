// 道路系统：环形高速公路的中心线、路面、标线、护栏、路灯、标志与环境点缀
import * as THREE from '../../vendor/three.module.js';
import {
  ROAD_SAMPLE_STEP, ROAD_LOOP_RADIUS, COLORS,
} from '../config.js';
import {
  makeAsphaltTexture, makeGlowTexture, makeSpeedSignTexture,
} from './proceduralTextures.js';

export class RoadSystem {
  constructor(scene, sceneConfig = null) {
    this.sceneConfig = sceneConfig;
    const options = sceneConfig?.road || {};
    this.laneCount = options.laneCount ?? 3;
    this.laneWidth = options.laneWidth ?? 3.6;
    this.shoulder = options.shoulder ?? 1.15;
    this.halfRoad = (this.laneCount * this.laneWidth + this.shoulder * 2) / 2;
    this.guardOffset = this.halfRoad + 0.65;
    this.laneOffsets = Array.from(
      { length: this.laneCount },
      (_, lane) => (lane - (this.laneCount - 1) / 2) * this.laneWidth,
    );
    this.group = new THREE.Group();
    this.group.name = 'road-system';
    scene.add(this.group);

    this._tmpSample = this._makeSample();
    this._buildCurve();
    this._buildSamples();
    this._buildSurface();
    this._buildMarkings();
    this._buildGuardrails();
    this._buildLamps();
    this._buildElevatedSupports();
    this._buildDelineators();
    this._buildSigns();
    this._buildOverpasses();
  }

  _makeSample() {
    return {
      pos: new THREE.Vector3(),
      dirH: new THREE.Vector3(0, 0, 1),
      right: new THREE.Vector3(-1, 0, 0),
      yaw: 0,
    };
  }

  // ---------------------------------------------------------------- 中心线
  _buildCurve() {
    const points = [];
    const options = this.sceneConfig?.road || {};
    const n = options.curveFrequency >= 4 ? 40 : 30;
    const radius = options.radius ?? ROAD_LOOP_RADIUS;
    const variation = options.radialVariation ?? 46;
    const frequency = options.curveFrequency ?? 2;
    const elevation = options.elevationAmplitude ?? 0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = radius
        + variation * Math.sin(a * frequency + 0.6)
        + variation * 0.48 * Math.sin(a * (frequency + 1) + 2.1)
        + variation * 0.22 * Math.cos(a * (frequency + 3));
      const y = elevation * (Math.sin(a * 2 + 0.4) * 0.55 + Math.sin(a * 5 + 1.2) * 0.2);
      points.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    this.curve = new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.5);
    this.length = this.curve.getLength();
  }

  _buildSamples() {
    this.count = Math.max(64, Math.round(this.length / ROAD_SAMPLE_STEP));
    this.spacing = this.length / this.count;
    const pts = this.curve.getSpacedPoints(this.count);
    this.samples = [];
    for (let i = 0; i < this.count; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % this.count];
      const dirH = new THREE.Vector3(q.x - p.x, 0, q.z - p.z);
      if (dirH.lengthSq() < 1e-8) dirH.set(0, 0, 1);
      dirH.normalize();
      this.samples.push({
        pos: p.clone(),
        dirH,
        right: new THREE.Vector3(-dirH.z, 0, dirH.x),
        yaw: Math.atan2(dirH.x, dirH.z),
        s: i * this.spacing,
      });
    }
  }

  /** 按弧长取样：返回可复用的 sample 对象 */
  sampleAt(s, out) {
    const res = out || this._makeSample();
    const n = this.count;
    const L = this.length;
    const wrapped = ((s % L) + L) % L;
    const f = wrapped / this.spacing;
    const i0 = Math.floor(f) % n;
    const t = f - Math.floor(f);
    const a = this.samples[i0];
    const b = this.samples[(i0 + 1) % n];
    res.pos.lerpVectors(a.pos, b.pos, t);
    res.dirH.lerpVectors(a.dirH, b.dirH, t).normalize();
    res.right.set(-res.dirH.z, 0, res.dirH.x);
    res.yaw = Math.atan2(res.dirH.x, res.dirH.z);
    return res;
  }

  /**
   * 将世界坐标投影到道路：返回车道横向偏移 lat（沿 right 向量）与弧长 s。
   * hint 用于局部搜索，避免每帧全量扫描。
   */
  project(point, hint = -1) {
    const n = this.count;
    let bestIndex = -1;
    let bestDist = Infinity;

    const scan = (from, to) => {
      for (let k = from; k <= to; k++) {
        const i = ((k % n) + n) % n;
        const sm = this.samples[i];
        const dx = point.x - sm.pos.x;
        const dz = point.z - sm.pos.z;
        const d = dx * dx + dz * dz;
        if (d < bestDist) {
          bestDist = d;
          bestIndex = i;
        }
      }
    };

    if (hint >= 0) {
      scan(hint - 40, hint + 40);
      if (bestDist > (this.spacing * 50) ** 2) {
        bestIndex = -1;
        bestDist = Infinity;
      }
    }
    if (bestIndex < 0) scan(0, n - 1);

    const sm = this.samples[bestIndex];
    const dx = point.x - sm.pos.x;
    const dz = point.z - sm.pos.z;
    const lat = dx * sm.right.x + dz * sm.right.z;
    const along = dx * sm.dirH.x + dz * sm.dirH.z;
    let s = sm.s + along;
    if (s < 0) s += this.length;
    else if (s >= this.length) s -= this.length;

    return { index: bestIndex, lat, along, s, sample: sm, dist: Math.sqrt(bestDist) };
  }

  // ---------------------------------------------------------------- 路面
  _buildSurface() {
    const rows = this.count + 1;
    const pos = [];
    const uvs = [];
    const idx = [];

    for (let i = 0; i < rows; i++) {
      const sm = this.samples[i % this.count];
      for (const side of [-1, 1]) {
        pos.push(
          sm.pos.x + sm.right.x * side * this.halfRoad,
          sm.pos.y,
          sm.pos.z + sm.right.z * side * this.halfRoad,
        );
        uvs.push(side < 0 ? 0 : 1, sm.s / 9);
      }
    }
    for (let i = 0; i < this.count; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      idx.push(a, b, c, b, d, c);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();

    const tex = makeAsphaltTexture();
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.02,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // 路肩外的草坡
    const grassMat = new THREE.MeshStandardMaterial({
      color: COLORS.grass,
      roughness: 1,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    for (const side of [-1, 1]) {
      const gPos = [];
      const gIdx = [];
      for (let i = 0; i < rows; i++) {
        const sm = this.samples[i % this.count];
        gPos.push(
          sm.pos.x + sm.right.x * side * this.halfRoad, sm.pos.y - 0.02,
          sm.pos.z + sm.right.z * side * this.halfRoad,
        );
        gPos.push(
          sm.pos.x + sm.right.x * side * (this.halfRoad + 14), sm.pos.y - 0.35,
          sm.pos.z + sm.right.z * side * (this.halfRoad + 14),
        );
      }
      for (let i = 0; i < this.count; i++) {
        const a = i * 2;
        if (side > 0) gIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        else gIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const gGeo = new THREE.BufferGeometry();
      gGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
      gGeo.setIndex(gIdx);
      gGeo.computeVertexNormals();
      const gMesh = new THREE.Mesh(gGeo, grassMat);
      gMesh.receiveShadow = true;
      this.group.add(gMesh);
    }
  }

  // ---------------------------------------------------------------- 标线
  _buildMarkings() {
    const pos = [];
    const idx = [];
    let vc = 0;

    const lineAt = (lat, width, s0, s1, y = 0.012) => {
      const a = this.sampleAt(s0, this._makeSample());
      const b = this.sampleAt(s1, this._makeSample());
      const hw = width / 2;
      const ay = a.pos.y + y;
      const by = b.pos.y + y;
      pos.push(
        a.pos.x + a.right.x * (lat - hw), ay, a.pos.z + a.right.z * (lat - hw),
        a.pos.x + a.right.x * (lat + hw), ay, a.pos.z + a.right.z * (lat + hw),
        b.pos.x + b.right.x * (lat - hw), by, b.pos.z + b.right.z * (lat - hw),
        b.pos.x + b.right.x * (lat + hw), by, b.pos.z + b.right.z * (lat + hw),
      );
      idx.push(vc, vc + 1, vc + 2, vc + 1, vc + 3, vc + 2);
      vc += 4;
    };

    // 实线：两侧路缘线
    const edgeLat = this.halfRoad - 0.42;
    const segLen = this.spacing;
    for (let s = 0; s < this.length; s += segLen) {
      lineAt(-edgeLat, 0.2, s, Math.min(s + segLen, this.length));
      lineAt(edgeLat, 0.2, s, Math.min(s + segLen, this.length));
    }

    // 虚线：车道分隔线
    const dashCycle = 12;
    const dashLen = 5;
    const separators = Array.from(
      { length: this.laneCount - 1 },
      (_, lane) => (this.laneLat(lane) + this.laneLat(lane + 1)) / 2,
    );
    for (let s = 0; s < this.length; s += dashCycle) {
      for (const lat of separators) {
        lineAt(lat, 0.18, s, Math.min(s + dashLen, this.length));
      }
    }

    if (this.sceneConfig?.road?.crosswalks) {
      const halfWidth = this.laneCount * this.laneWidth / 2 - 0.35;
      for (let s = 90; s < this.length; s += 340) {
        for (let stripe = -5; stripe <= 5; stripe++) {
          const a = this.sampleAt(s + stripe * 0.62, this._makeSample());
          const b = this.sampleAt(s + stripe * 0.62 + 0.36, this._makeSample());
          const ay = a.pos.y + 0.025;
          const by = b.pos.y + 0.025;
          pos.push(
            a.pos.x - a.right.x * halfWidth, ay, a.pos.z - a.right.z * halfWidth,
            a.pos.x + a.right.x * halfWidth, ay, a.pos.z + a.right.z * halfWidth,
            b.pos.x - b.right.x * halfWidth, by, b.pos.z - b.right.z * halfWidth,
            b.pos.x + b.right.x * halfWidth, by, b.pos.z + b.right.z * halfWidth,
          );
          idx.push(vc, vc + 1, vc + 2, vc + 1, vc + 3, vc + 2);
          vc += 4;
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: COLORS.marking,
      roughness: 0.5,
      metalness: 0.0,
      emissive: 0x4a505a,
      emissiveIntensity: 1.15,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.group.add(new THREE.Mesh(geo, mat));
  }

  // ---------------------------------------------------------------- 护栏
  _buildGuardrails() {
    const railMat = new THREE.MeshStandardMaterial({
      color: COLORS.guard,
      roughness: 0.45,
      metalness: 0.65,
      side: THREE.DoubleSide,
    });

    const buildRail = (side, yBottom, yTop) => {
      const pos = [];
      const idx = [];
      const rows = this.count + 1;
      for (let i = 0; i < rows; i++) {
        const sm = this.samples[i % this.count];
        const x = sm.pos.x + sm.right.x * side * this.guardOffset;
        const z = sm.pos.z + sm.right.z * side * this.guardOffset;
        pos.push(x, sm.pos.y + yBottom, z, x, sm.pos.y + yTop, z);
      }
      for (let i = 0; i < this.count; i++) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, railMat);
      this.group.add(mesh);
    };

    for (const side of [-1, 1]) {
      buildRail(side, 0.42, 0.72);
      buildRail(side, 0.16, 0.24);
    }

    // 立柱
    const postGeo = new THREE.BoxGeometry(0.11, 0.95, 0.11);
    postGeo.translate(0, 0.475, 0);
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x4d545d,
      roughness: 0.6,
      metalness: 0.5,
    });
    const stepEvery = 2; // 每 2 个采样点（约 8 米）
    const perSide = Math.floor(this.count / stepEvery);
    const posts = new THREE.InstancedMesh(postGeo, postMat, perSide * 2);
    posts.castShadow = true;
    const dummy = new THREE.Object3D();
    let k = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < this.count; i += stepEvery) {
        const sm = this.samples[i];
        dummy.position.set(
          sm.pos.x + sm.right.x * side * this.guardOffset,
          sm.pos.y,
          sm.pos.z + sm.right.z * side * this.guardOffset,
        );
        dummy.rotation.set(0, sm.yaw, 0);
        dummy.updateMatrix();
        posts.setMatrixAt(k++, dummy.matrix);
      }
    }
    posts.count = k;
    this.group.add(posts);
  }

  // ---------------------------------------------------------------- 路灯
  _buildLamps() {
    if (this.sceneConfig?.environment?.streetLights === false) return;
    const defs = [];
    const step = 48;
    for (let s = 0; s < this.length - step * 0.5; s += step) {
      defs.push({ s, side: 1 });
      defs.push({ s: s + step * 0.5, side: -1 });
    }

    const n = defs.length;
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x3c424b, roughness: 0.55, metalness: 0.6,
    });
    const headMat = new THREE.MeshStandardMaterial({
      color: 0x1a1c20,
      emissive: 0xffd9a0,
      emissiveIntensity: 3.2,
      roughness: 0.4,
    });

    const postGeo = new THREE.CylinderGeometry(0.12, 0.2, 9.6, 6);
    postGeo.translate(0, 4.8, 0);
    const armGeo = new THREE.BoxGeometry(3.3, 0.13, 0.13);
    armGeo.translate(-1.65, 9.55, 0);
    const headGeo = new THREE.BoxGeometry(1.15, 0.16, 0.42);
    headGeo.translate(-3.2, 9.47, 0);

    const posts = new THREE.InstancedMesh(postGeo, poleMat, n);
    const arms = new THREE.InstancedMesh(armGeo, poleMat, n);
    const heads = new THREE.InstancedMesh(headGeo, headMat, n);
    posts.castShadow = true;

    const headPositions = new Float32Array(n * 3);
    const poolPositions = [];
    const dummy = new THREE.Object3D();
    const tmp = this._makeSample();

    defs.forEach((def, i) => {
      const sm = this.sampleAt(def.s, tmp);
      const px = sm.pos.x + sm.right.x * def.side * (this.guardOffset + 1.5);
      const pz = sm.pos.z + sm.right.z * def.side * (this.guardOffset + 1.5);
      dummy.position.set(px, sm.pos.y, pz);
      dummy.rotation.set(0, sm.yaw + (def.side === 1 ? 0 : Math.PI), 0);
      dummy.updateMatrix();
      posts.setMatrixAt(i, dummy.matrix);
      arms.setMatrixAt(i, dummy.matrix);
      heads.setMatrixAt(i, dummy.matrix);

      const hx = px - sm.right.x * def.side * 3.2;
      const hz = pz - sm.right.z * def.side * 3.2;
      headPositions[i * 3] = hx;
      headPositions[i * 3 + 1] = sm.pos.y + 9.47;
      headPositions[i * 3 + 2] = hz;
      poolPositions.push({ x: hx, y: sm.pos.y, z: hz });
    });

    this.group.add(posts, arms, heads);

    // 灯头光晕
    const glowTex = makeGlowTexture();
    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute('position', new THREE.BufferAttribute(headPositions, 3));
    const glowMat = new THREE.PointsMaterial({
      size: 4.6,
      map: glowTex,
      color: 0xffd9a0,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.group.add(new THREE.Points(glowGeo, glowMat));

    // 地面光斑
    const poolGeo = new THREE.PlaneGeometry(1, 1);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xffc07a,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pools = new THREE.InstancedMesh(poolGeo, poolMat, poolPositions.length);
    const pd = new THREE.Object3D();
    poolPositions.forEach((p, i) => {
      pd.position.set(p.x, p.y + 0.03, p.z);
      pd.scale.set(17, 1, 17);
      pd.rotation.set(0, 0, 0);
      pd.updateMatrix();
      pools.setMatrixAt(i, pd.matrix);
    });
    pools.renderOrder = 2;
    this.group.add(pools);
  }

  _buildElevatedSupports() {
    if (!this.sceneConfig?.road?.elevated) return;
    const material = new THREE.MeshStandardMaterial({
      color: 0x5d6570, roughness: 0.82, metalness: 0.12,
    });
    const geometry = new THREE.BoxGeometry(1.05, 1, 1.25);
    const supports = new THREE.InstancedMesh(geometry, material, this.count * 2);
    const dummy = new THREE.Object3D();
    let index = 0;
    for (let i = 0; i < this.count; i += 9) {
      const sample = this.samples[i];
      const height = Math.max(0, sample.pos.y + 0.25);
      if (height < 1.5) continue;
      for (const side of [-1, 1]) {
        dummy.position.set(
          sample.pos.x + sample.right.x * side * (this.halfRoad + 0.75),
          height / 2 - 0.25,
          sample.pos.z + sample.right.z * side * (this.halfRoad + 0.75),
        );
        dummy.scale.set(1, height, 1);
        dummy.rotation.set(0, sample.yaw, 0);
        dummy.updateMatrix();
        supports.setMatrixAt(index++, dummy.matrix);
      }
    }
    supports.count = index;
    supports.castShadow = true;
    this.group.add(supports);
  }

  // ---------------------------------------------------------------- 轮廓标
  _buildDelineators() {
    const spacing = 22;
    const perSide = Math.floor(this.length / spacing);
    const bodyGeo = new THREE.CylinderGeometry(0.045, 0.06, 0.82, 5);
    bodyGeo.translate(0, 0.41, 0);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.8 });
    const reflectorGeo = new THREE.BoxGeometry(0.09, 0.14, 0.05);
    reflectorGeo.translate(0, 0.74, 0);
    const reflectorMat = new THREE.MeshStandardMaterial({
      color: 0xfff0c8, emissive: 0xffe6b0, emissiveIntensity: 1.4, roughness: 0.3,
    });

    const total = perSide * 2;
    const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, total);
    const reflectors = new THREE.InstancedMesh(reflectorGeo, reflectorMat, total);
    const dummy = new THREE.Object3D();
    const tmp = this._makeSample();
    let k = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < perSide; i++) {
        const sm = this.sampleAt(i * spacing + (side > 0 ? 0 : spacing * 0.5), tmp);
        dummy.position.set(
          sm.pos.x + sm.right.x * side * (this.guardOffset + 0.35),
          sm.pos.y,
          sm.pos.z + sm.right.z * side * (this.guardOffset + 0.35),
        );
        dummy.rotation.set(0, sm.yaw, 0);
        dummy.updateMatrix();
        bodies.setMatrixAt(k, dummy.matrix);
        reflectors.setMatrixAt(k, dummy.matrix);
        k++;
      }
    }
    bodies.count = k;
    reflectors.count = k;
    this.group.add(bodies, reflectors);
  }

  // ---------------------------------------------------------------- 限速牌
  _buildSigns() {
    const tex = makeSpeedSignTexture(String(this.sceneConfig?.road?.speedLimit ?? 100));
    const signMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x6d747e, roughness: 0.5, metalness: 0.6 });
    const poleGeo = new THREE.CylinderGeometry(0.07, 0.09, 3.4, 6);
    poleGeo.translate(0, 1.7, 0);
    const plateGeo = new THREE.PlaneGeometry(1.3, 1.3);

    const count = 6;
    const tmp = this._makeSample();
    for (let i = 0; i < count; i++) {
      const s = (i + 0.35) * (this.length / count);
      const sm = this.sampleAt(s, tmp);
      const side = 1;
      const baseX = sm.pos.x + sm.right.x * side * (this.guardOffset + 1.9);
      const baseZ = sm.pos.z + sm.right.z * side * (this.guardOffset + 1.9);

      const g = new THREE.Group();
      g.position.set(baseX, sm.pos.y, baseZ);
      g.rotation.y = sm.yaw + Math.PI;
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.castShadow = true;
      const plate = new THREE.Mesh(plateGeo, signMat);
      plate.position.set(0, 3.35, 0.05);
      g.add(pole, plate);
      this.group.add(g);
    }
  }

  // ---------------------------------------------------------------- 跨线桥
  _buildOverpasses() {
    if (!this.sceneConfig?.road?.elevated) return;
    const concrete = new THREE.MeshStandardMaterial({
      color: 0x2b313a, roughness: 0.85, metalness: 0.05,
    });
    const lightMat = new THREE.MeshStandardMaterial({
      color: 0x2a2a26, emissive: 0xffd6a0, emissiveIntensity: 2.4, roughness: 0.5,
    });

    const fractions = [0.18, 0.47, 0.76];
    const tmp = this._makeSample();

    for (const f of fractions) {
      const sm = this.sampleAt(this.length * f, tmp);
      const g = new THREE.Group();
      g.position.copy(sm.pos);
      g.rotation.y = sm.yaw;

      const deck = new THREE.Mesh(new THREE.BoxGeometry(44, 1.15, 8.4), concrete);
      deck.position.set(0, 8.2, 0);
      deck.castShadow = true;
      deck.receiveShadow = true;

      const parapetA = new THREE.Mesh(new THREE.BoxGeometry(44, 1.0, 0.35), concrete);
      parapetA.position.set(0, 9.2, 4.15);
      const parapetB = parapetA.clone();
      parapetB.position.z = -4.15;

      const pierGeo = new THREE.BoxGeometry(1.5, 7.6, 1.9);
      for (const x of [-13.5, 13.5]) {
        const pier = new THREE.Mesh(pierGeo, concrete);
        pier.position.set(x, 3.8, 0);
        pier.castShadow = true;
        g.add(pier);
      }

      for (const z of [4.3, -4.3]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(40, 0.1, 0.14), lightMat);
        strip.position.set(0, 8.72, z);
        g.add(strip);
      }

      g.add(deck, parapetA, parapetB);
      this.group.add(g);
    }
  }

  // ---------------------------------------------------------------- 工具
  /** 生成沿道路方向的横向位置向量 */
  offsetPoint(s, lat, target = new THREE.Vector3(), sampleOut = this._makeSample()) {
    const sm = this.sampleAt(s, sampleOut);
    target.set(
      sm.pos.x + sm.right.x * lat,
      sm.pos.y,
      sm.pos.z + sm.right.z * lat,
    );
    return target;
  }

  laneLat(lane) {
    return this.laneOffsets[lane] ?? 0;
  }
}
