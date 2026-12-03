// 环境系统：夜空、星星、月亮、远山、植被、雾与全局光照
import * as THREE from '../../vendor/three.module.js';
import { COLORS } from '../config.js';
import { makeGlowTexture } from './proceduralTextures.js';

function mulberry32(seed) {
  let a = seed;
  return function rand() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Environment {
  constructor(scene, road, sceneConfig = null) {
    this.scene = scene;
    this.road = road;
    this.sceneConfig = sceneConfig;
    this.options = sceneConfig?.environment || {};
    this.lightOptions = this.options.light || {};

    const fogColor = this.options.fog ?? COLORS.fogNight;
    scene.fog = new THREE.FogExp2(fogColor, this.options.fogDensity ?? 0.00135);
    scene.background = new THREE.Color(fogColor);

    this._buildSky();
    this._buildStars();
    this._buildMoon();
    this._buildLights();
    this._buildGround();
    this._buildMountains();
    this._buildTrees();
    if (this.options.buildings === 'mountains') this._buildMountainTerrain();
    this._buildDistantLights();
    this._buildSceneFeatures();
  }

  // ---------------------------------------------------------------- 天空
  _buildSky() {
    const geo = new THREE.SphereGeometry(3400, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(this.options.sky?.top ?? COLORS.skyTop) },
        uHorizon: { value: new THREE.Color(this.options.sky?.horizon ?? COLORS.skyHorizon) },
        uBottom: { value: new THREE.Color(this.options.sky?.bottom ?? 0x04060a) },
      },
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uBottom;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.55, h));
          col = mix(uBottom, col, smoothstep(-0.22, 0.02, h));
          // 地平线暖色城市辉光
          float glow = pow(max(0.0, 1.0 - abs(h) * 6.0), 3.0);
          col += vec3(0.055, 0.042, 0.022) * glow;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(geo, mat);
    sky.frustumCulled = false;
    sky.renderOrder = -100;
    this.scene.add(sky);
  }

  _buildStars() {
    const rand = mulberry32(20240711);
    const count = 1100;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const theta = rand() * Math.PI * 2;
      const y = 0.06 + rand() * 0.94;
      const r = Math.sqrt(1 - y * y);
      const radius = 3000;
      positions[i * 3] = Math.cos(theta) * r * radius;
      positions[i * 3 + 1] = y * radius;
      positions[i * 3 + 2] = Math.sin(theta) * r * radius;
      const warm = rand();
      color.setHSL(0.58 - warm * 0.12, 0.35, 0.7 + rand() * 0.3);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 2.2,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: this.options.style === 'night' ? 0.85 : 0.08,
      depthWrite: false,
      fog: false,
    });
    const stars = new THREE.Points(geo, mat);
    stars.frustumCulled = false;
    this.scene.add(stars);
  }

  _buildMoon() {
    const moonGeo = new THREE.SphereGeometry(34, 16, 12);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xf6efd8, fog: false });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(-760, 700, -1750);
    moon.visible = this.options.style === 'night';
    this.scene.add(moon);

    const spriteMat = new THREE.SpriteMaterial({
      map: makeGlowTexture(),
      color: 0xdfe6ff,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const halo = new THREE.Sprite(spriteMat);
    halo.position.copy(moon.position);
    halo.scale.setScalar(560);
    halo.visible = moon.visible;
    this.scene.add(halo);
  }

  // ---------------------------------------------------------------- 光照
  _buildLights() {
    const hemi = new THREE.HemisphereLight(
      this.lightOptions.sky ?? 0x4b6491,
      this.lightOptions.ground ?? 0x0a0d12,
      this.lightOptions.intensity ?? 1.65,
    );
    this.scene.add(hemi);
    this.hemi = hemi;

    const moonLight = new THREE.DirectionalLight(
      this.lightOptions.sun ?? 0xa8bde8,
      this.lightOptions.sunIntensity ?? 1.0,
    );
    moonLight.position.set(-40, 70, -30);
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(1024, 1024);
    moonLight.shadow.camera.left = -46;
    moonLight.shadow.camera.right = 46;
    moonLight.shadow.camera.top = 46;
    moonLight.shadow.camera.bottom = -46;
    moonLight.shadow.camera.near = 1;
    moonLight.shadow.camera.far = 200;
    moonLight.shadow.bias = -0.0012;
    moonLight.shadow.normalBias = 0.03;
    this.scene.add(moonLight);
    this.scene.add(moonLight.target);
    this.moonLight = moonLight;

    const fill = new THREE.AmbientLight(
      this.lightOptions.ground ?? 0x2b3d59,
      this.options.style === 'night' ? 0.6 : 0.35,
    );
    this.scene.add(fill);
  }

  // ---------------------------------------------------------------- 地面
  _buildGround() {
    const geo = new THREE.PlaneGeometry(8000, 8000);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: this.options.ground ?? 0x090e0b,
      roughness: 1,
      metalness: 0,
    });
    const ground = new THREE.Mesh(geo, mat);
    ground.position.y = -0.32;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  // ---------------------------------------------------------------- 远山
  _buildMountains() {
    if (this.options.buildings === 'city' || this.options.buildings === 'arcade') return;
    const rand = mulberry32(99123);
    const count = 70;
    const geo = new THREE.ConeGeometry(1, 1, 5, 1);
    const mountainColor = this.options.style === 'day' ? 0x788276
      : this.options.style === 'morning' ? 0x526653 : 0x0d141d;
    const mat = new THREE.MeshStandardMaterial({
      color: mountainColor,
      roughness: 1,
      metalness: 0,
      flatShading: true,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + rand() * 0.07;
      const radius = 1000 + rand() * 620;
      const w = 70 + rand() * 130;
      const h = 60 + rand() * 210;
      dummy.position.set(Math.cos(ang) * radius, h / 2 - 12, Math.sin(ang) * radius);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(w, h, w * (0.7 + rand() * 0.5));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    this.scene.add(mesh);
  }

  // ---------------------------------------------------------------- 植被
  _buildTrees() {
    const rand = mulberry32(4711);
    const count = this.options.trees === false ? 0 : this.options.buildings === 'mountains' ? 560 : 320;
    if (!count) return;
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 2.4, 5);
    trunkGeo.translate(0, 1.2, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 1 });
    const leafGeo = new THREE.ConeGeometry(1.7, 5.4, 6);
    leafGeo.translate(0, 4.1, 0);
    const leafMat = new THREE.MeshStandardMaterial({
      color: this.options.style === 'day' ? 0x3f6740 : 0x0c1a13,
      roughness: 1, flatShading: true,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, count);
    trunks.castShadow = true;
    leaves.castShadow = true;

    const dummy = new THREE.Object3D();
    const tmp = this.road._makeSample();
    for (let i = 0; i < count; i++) {
      const s = rand() * this.road.length;
      const side = rand() < 0.5 ? -1 : 1;
      const dist = this.options.buildings === 'mountains'
        ? 26 + rand() * 105
        : 19 + rand() * 62;
      const sm = this.road.sampleAt(s, tmp);
      dummy.position.set(
        sm.pos.x + sm.right.x * side * dist,
        this.options.buildings === 'mountains'
          ? sm.pos.y + (-14 - sm.pos.y) * Math.min(1, dist / 450) - 0.4
          : -0.4,
        sm.pos.z + sm.right.z * side * dist,
      );
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      const sc = 0.65 + rand() * 1.15;
      dummy.scale.set(sc, sc * (0.85 + rand() * 0.5), sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      leaves.setMatrixAt(i, dummy.matrix);
    }
    this.scene.add(trunks, leaves);
  }

  _buildMountainTerrain() {
    const bands = [this.road.halfRoad + 14, 72, 180, 360, 620];
    const verticesPerSide = (this.road.count + 1) * bands.length;
    const positions = new Float32Array(verticesPerSide * 2 * 3);
    const indices = [];
    let vertex = 0;

    for (const side of [-1, 1]) {
      const start = vertex;
      for (let i = 0; i <= this.road.count; i++) {
        const sm = this.road.samples[i % this.road.count];
        for (const distance of bands) {
          const blend = Math.min(1, (distance - (this.road.halfRoad + 14)) / 500);
          const surfaceY = sm.pos.y + (-18 - sm.pos.y) * blend
            + Math.sin(i * 0.19 + distance * 0.014) * Math.sin(distance * 0.009) * 2.4;
          positions[vertex * 3] = sm.pos.x + sm.right.x * side * distance;
          positions[vertex * 3 + 1] = surfaceY;
          positions[vertex * 3 + 2] = sm.pos.z + sm.right.z * side * distance;
          vertex++;
        }
      }

      for (let i = 0; i < this.road.count; i++) {
        for (let band = 0; band < bands.length - 1; band++) {
          const a = start + i * bands.length + band;
          const b = a + bands.length;
          if (side > 0) indices.push(a, a + 1, b, a + 1, b + 1, b);
          else indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      color: 0x4a6246, roughness: 1, flatShading: true, side: THREE.DoubleSide,
    });
    const terrain = new THREE.Mesh(geometry, material);
    terrain.receiveShadow = true;
    this.scene.add(terrain);
  }

  // ---------------------------------------------------------------- 远处城镇灯光
  _buildDistantLights() {
    const rand = mulberry32(8123);
    const count = 420;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = 760 + rand() * 700;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = 1 + rand() * 16;
      positions[i * 3 + 2] = Math.sin(a) * r;
      c.setHSL(0.09 + rand() * 0.06, 0.75, 0.55 + rand() * 0.3);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 2.6,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: ['day', 'morning', 'afternoon'].includes(this.options.style) ? 0.08 : 0.6,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    this.scene.add(new THREE.Points(geo, mat));
  }

  _buildSceneFeatures() {
    const style = this.options.buildings;
    if (style === 'city') this._buildCityBlocks();
    if (style === 'arcade') this._buildArcades();
    if (style === 'skyline' || style === 'distant-city') this._buildSkyline();
    if (this.sceneConfig?.road?.tunnel) this._buildTunnels();
    if (this.sceneConfig?.type === 'highway') this._buildHighwayFeatures();
  }

  _buildCityBlocks() {
    const rand = mulberry32(41823);
    const bodyGeometry = new THREE.BoxGeometry(1, 1, 1);
    const windowGeometry = new THREE.BoxGeometry(1, 1, 0.08);
    const buildingMaterials = [0x707b83, 0x9a8d7b, 0x657879, 0xb19a7a]
      .map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, flatShading: true }));
    const windowMaterial = new THREE.MeshStandardMaterial({
      color: 0x8db3ba, emissive: 0x243b42, emissiveIntensity: 0.25, roughness: 0.5,
    });
    const roadFacing = new THREE.MeshStandardMaterial({ color: 0xd7bf91, roughness: 0.82 });
    const sample = this.road._makeSample();

    for (let i = 0; i < 36; i++) {
      const s = i * this.road.length / 36 + 32;
      const side = i % 2 ? 1 : -1;
      const sm = this.road.sampleAt(s, sample);
      const width = 12 + rand() * 9;
      const depth = 14 + rand() * 11;
      const height = 15 + rand() * 34;
      const x = sm.pos.x + sm.right.x * side * (this.road.guardOffset + 11 + rand() * 12);
      const z = sm.pos.z + sm.right.z * side * (this.road.guardOffset + 11 + rand() * 12);
      const building = new THREE.Group();
      building.position.set(x, sm.pos.y, z);
      building.rotation.y = sm.yaw;
      const body = new THREE.Mesh(bodyGeometry, buildingMaterials[i % buildingMaterials.length]);
      body.position.y = height / 2;
      body.scale.set(width, height, depth);
      body.castShadow = true;
      body.receiveShadow = true;
      building.add(body);

      const frontX = -side * (width / 2 + 0.05);
      for (let floor = 1; floor < Math.floor(height / 4); floor++) {
        for (const along of [-0.32, 0, 0.32]) {
          const window = new THREE.Mesh(windowGeometry, windowMaterial);
          window.position.set(frontX, floor * 3.2, along * width);
          window.scale.set(1.6, 1.15, 1);
          building.add(window);
        }
      }
      const storefront = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.72, 2.2, 0.16),
        roadFacing,
      );
      storefront.position.set(frontX, 1.35, 0);
      building.add(storefront);
      this.scene.add(building);
    }

    this._buildIntersections();
    this._buildTrafficSignals();
    this._buildBusStop();
  }

  _buildIntersections() {
    const asphalt = new THREE.MeshStandardMaterial({ color: 0x34383b, roughness: 0.94 });
    const marking = new THREE.MeshStandardMaterial({ color: 0xd7d8d0, roughness: 0.7 });
    const roadWidth = 7.2;
    const sample = this.road._makeSample();

    for (let i = 0; i < 6; i++) {
      const sm = this.road.sampleAt(i * this.road.length / 6 + 100, sample);
      const intersection = new THREE.Group();
      intersection.position.copy(sm.pos);
      intersection.rotation.y = sm.yaw;
      const crossStreet = new THREE.Mesh(
        new THREE.BoxGeometry(86, 0.035, roadWidth),
        asphalt,
      );
      crossStreet.position.y = 0.018;
      intersection.add(crossStreet);
      for (const z of [-roadWidth / 2 + 0.24, roadWidth / 2 - 0.24]) {
        const edge = new THREE.Mesh(
          new THREE.BoxGeometry(86, 0.025, 0.12),
          marking,
        );
        edge.position.set(0, 0.045, z);
        intersection.add(edge);
      }
      this.scene.add(intersection);
    }
  }

  _buildTrafficSignals() {
    const poleMaterial = new THREE.MeshStandardMaterial({ color: 0x454c50, metalness: 0.38, roughness: 0.62 });
    const housingMaterial = new THREE.MeshStandardMaterial({ color: 0x202426, roughness: 0.75 });
    const lightMaterials = [
      new THREE.MeshBasicMaterial({ color: 0xf04436 }),
      new THREE.MeshBasicMaterial({ color: 0xf2bb43 }),
      new THREE.MeshBasicMaterial({ color: 0x4ab66b }),
    ];
    const poleGeometry = new THREE.CylinderGeometry(0.09, 0.12, 5.8, 6);
    const housingGeometry = new THREE.BoxGeometry(0.42, 1.15, 0.42);
    const bulbGeometry = new THREE.SphereGeometry(0.13, 6, 5);
    const sample = this.road._makeSample();

    for (let i = 0; i < 6; i++) {
      const sm = this.road.sampleAt(i * this.road.length / 6 + 100, sample);
      const side = i % 2 ? 1 : -1;
      const signal = new THREE.Group();
      signal.position.set(
        sm.pos.x + sm.right.x * side * (this.road.guardOffset + 4.5),
        sm.pos.y,
        sm.pos.z + sm.right.z * side * (this.road.guardOffset + 4.5),
      );
      const pole = new THREE.Mesh(poleGeometry, poleMaterial);
      pole.position.y = 2.9;
      signal.add(pole);
      const housing = new THREE.Mesh(housingGeometry, housingMaterial);
      housing.position.set(-side * 0.35, 5.15, 0);
      signal.add(housing);
      lightMaterials.forEach((material, index) => {
        const bulb = new THREE.Mesh(bulbGeometry, material);
        bulb.position.set(-side * 0.58, 5.55 - index * 0.4, 0.03);
        signal.add(bulb);
      });
      signal.rotation.y = sm.yaw;
      this.scene.add(signal);
    }
  }

  _buildBusStop() {
    const sample = this.road.sampleAt(this.road.length * 0.33, this.road._makeSample());
    const side = 1;
    const shelter = new THREE.Group();
    shelter.position.set(
      sample.pos.x + sample.right.x * side * (this.road.guardOffset + 7),
      sample.pos.y,
      sample.pos.z + sample.right.z * side * (this.road.guardOffset + 7),
    );
    shelter.rotation.y = sample.yaw;
    const frame = new THREE.MeshStandardMaterial({ color: 0x47535a, metalness: 0.5, roughness: 0.65 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x82999a, transparent: true, opacity: 0.4, roughness: 0.25 });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.18, 2.2), frame);
    roof.position.y = 2.75;
    shelter.add(roof);
    for (const z of [-0.9, 0.9]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.3, 0.78), glass);
      panel.position.set(-2.3, 1.35, z);
      shelter.add(panel);
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 0.5), frame);
    bench.position.set(-2.1, 0.68, 0);
    shelter.add(bench);
    this.scene.add(shelter);
  }

  _buildArcades() {
    const rand = mulberry32(7712);
    const wallGeometry = new THREE.BoxGeometry(1, 1, 1);
    const wallMaterials = [0xc1a77e, 0xd1bb93, 0x9c9b7e, 0xb78669]
      .map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, flatShading: true }));
    const columnMaterial = new THREE.MeshStandardMaterial({ color: 0xe0d0aa, roughness: 0.8 });
    const shopMaterials = [0x8e4637, 0x3e6970, 0x9a7138]
      .map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.72 }));
    const sample = this.road._makeSample();

    for (let i = 0; i < 24; i++) {
      const sm = this.road.sampleAt(i * this.road.length / 24 + 24, sample);
      const side = i % 2 ? 1 : -1;
      const width = 15 + rand() * 3;
      const building = new THREE.Group();
      building.position.set(
        sm.pos.x + sm.right.x * side * (this.road.guardOffset + 8.5),
        sm.pos.y,
        sm.pos.z + sm.right.z * side * (this.road.guardOffset + 8.5),
      );
      building.rotation.y = sm.yaw;

      const body = new THREE.Mesh(wallGeometry, wallMaterials[i % wallMaterials.length]);
      body.scale.set(width, 8.2, 13);
      body.position.set(-side * 2.6, 4.1, 0);
      body.castShadow = true;
      building.add(body);

      const arcadeRoof = new THREE.Mesh(new THREE.BoxGeometry(width + 1, 0.48, 3.6), wallMaterials[i % wallMaterials.length]);
      arcadeRoof.position.set(side * 1.15, 3.15, 0);
      building.add(arcadeRoof);
      for (const along of [-5.1, 0, 5.1]) {
        const column = new THREE.Mesh(new THREE.BoxGeometry(0.52, 3.2, 0.52), columnMaterial);
        column.position.set(side * 1.2, 1.6, along);
        building.add(column);
      }
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 5.5), shopMaterials[i % shopMaterials.length]);
      sign.position.set(-side * 2.05, 2.25, 0);
      building.add(sign);
      this.scene.add(building);
    }
  }

  _buildSkyline() {
    const rand = mulberry32(51891);
    const count = this.options.buildings === 'skyline' ? 100 : 74;
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshStandardMaterial({
      color: this.options.buildings === 'skyline' ? 0x4d5269 : 0x596568,
      roughness: 0.95,
      flatShading: true,
    });
    const buildings = new THREE.InstancedMesh(geometry, material, count);
    const colors = [0x54576b, 0x575d69, 0x6a6068, 0x4b5967].map((c) => new THREE.Color(c));
    const dummy = new THREE.Object3D();

    for (let i = 0; i < count; i++) {
      const angle = rand() * Math.PI * 2;
      const radius = 760 + rand() * 820;
      const width = 16 + rand() * 42;
      const height = 22 + rand() * (this.options.buildings === 'skyline' ? 100 : 54);
      const depth = 15 + rand() * 38;
      dummy.position.set(Math.cos(angle) * radius, height / 2 - 5, Math.sin(angle) * radius);
      dummy.rotation.y = rand() * Math.PI;
      dummy.scale.set(width, height, depth);
      dummy.updateMatrix();
      buildings.setMatrixAt(i, dummy.matrix);
      buildings.setColorAt(i, colors[i % colors.length]);
    }
    this.scene.add(buildings);
  }

  _buildTunnels() {
    const concrete = new THREE.MeshStandardMaterial({ color: 0x616d68, roughness: 0.95, flatShading: true });
    const inner = new THREE.MeshStandardMaterial({ color: 0x323d3a, roughness: 0.96, side: THREE.BackSide });
    const sample = this.road._makeSample();
    const radius = this.road.halfRoad + 2.5;

    for (const fraction of [0.24, 0.72]) {
      const sm = this.road.sampleAt(this.road.length * fraction, sample);
      const tunnel = new THREE.Group();
      tunnel.position.copy(sm.pos);
      tunnel.rotation.y = sm.yaw;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 1.25, 7, 20), concrete);
      ring.position.y = radius;
      ring.castShadow = true;
      const barrelGeometry = new THREE.CylinderGeometry(radius, radius, 22, 20, 1, true, 0, Math.PI);
      barrelGeometry.rotateX(Math.PI / 2);
      const barrel = new THREE.Mesh(barrelGeometry, inner);
      barrel.position.set(0, radius, 0);
      tunnel.add(ring, barrel);
      const portal = new THREE.Mesh(new THREE.BoxGeometry(radius * 2 + 2.5, 0.8, 1.2), concrete);
      portal.position.set(0, radius * 2, 0);
      tunnel.add(portal);
      this.scene.add(tunnel);
    }
  }

  _buildHighwayFeatures() {
    const sample = this.road.sampleAt(this.road.length * 0.42, this.road._makeSample());
    const side = 1;
    const sign = new THREE.Group();
    sign.position.set(
      sample.pos.x + sample.right.x * side * (this.road.guardOffset + 7),
      sample.pos.y,
      sample.pos.z + sample.right.z * side * (this.road.guardOffset + 7),
    );
    sign.rotation.y = sample.yaw;
    const steel = new THREE.MeshStandardMaterial({ color: 0x48525c, metalness: 0.45, roughness: 0.65 });
    const board = new THREE.MeshStandardMaterial({ color: 0x315e4b, roughness: 0.76 });
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 7.4, 0.32), steel);
    post.position.y = 3.7;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.4, 10.5), board);
    panel.position.set(0, 6.3, 0);
    sign.add(post, panel);
    for (const z of [-3.1, 0, 3.1]) {
      const arrow = new THREE.Mesh(
        new THREE.ConeGeometry(0.38, 0.9, 3),
        new THREE.MeshBasicMaterial({ color: 0xf0e7c9 }),
      );
      arrow.rotation.z = Math.PI;
      arrow.position.set(-0.2, 6.45, z);
      sign.add(arrow);
    }
    this.scene.add(sign);

    const rampStart = this.road.length * 0.52;
    const rampPoints = [
      this.road.offsetPoint(rampStart - 80, this.road.halfRoad - 0.8),
      this.road.offsetPoint(rampStart - 28, this.road.guardOffset + 17),
      this.road.offsetPoint(rampStart + 18, this.road.guardOffset + 48),
      this.road.offsetPoint(rampStart + 82, this.road.guardOffset + 84),
      this.road.offsetPoint(rampStart + 148, this.road.guardOffset + 104),
    ];
    const rampCurve = new THREE.CatmullRomCurve3(rampPoints, false, 'catmullrom', 0.42);
    const rampSamples = rampCurve.getSpacedPoints(72);
    const rampPositions = [];
    const rampIndices = [];
    const rampWidth = 5.2;
    for (let i = 0; i < rampSamples.length; i++) {
      const point = rampSamples[i];
      const tangent = rampCurve.getTangentAt(i / (rampSamples.length - 1));
      const rightX = -tangent.z;
      const rightZ = tangent.x;
      rampPositions.push(
        point.x + rightX * rampWidth / 2, point.y + 0.06, point.z + rightZ * rampWidth / 2,
        point.x - rightX * rampWidth / 2, point.y + 0.06, point.z - rightZ * rampWidth / 2,
      );
      if (i < rampSamples.length - 1) {
        const a = i * 2;
        rampIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const rampGeometry = new THREE.BufferGeometry();
    rampGeometry.setAttribute('position', new THREE.Float32BufferAttribute(rampPositions, 3));
    rampGeometry.setIndex(rampIndices);
    rampGeometry.computeVertexNormals();
    const ramp = new THREE.Mesh(
      rampGeometry,
      new THREE.MeshStandardMaterial({ color: 0x34383b, roughness: 0.94, side: THREE.DoubleSide }),
    );
    this.scene.add(ramp);

    const service = new THREE.Group();
    const serviceSample = this.road.sampleAt(rampStart + 148, this.road._makeSample());
    service.position.set(
      serviceSample.pos.x + serviceSample.right.x * (this.road.guardOffset + 132),
      serviceSample.pos.y,
      serviceSample.pos.z + serviceSample.right.z * (this.road.guardOffset + 132),
    );
    service.rotation.y = serviceSample.yaw;
    const building = new THREE.Mesh(
      new THREE.BoxGeometry(22, 7, 13),
      new THREE.MeshStandardMaterial({ color: 0x817e70, roughness: 0.9 }),
    );
    building.position.y = 3.5;
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(18, 0.65, 9),
      new THREE.MeshStandardMaterial({ color: 0x9c744b, roughness: 0.75 }),
    );
    canopy.position.set(-9, 4.2, -1);
    service.add(building, canopy);
    this.scene.add(service);
  }

  // ---------------------------------------------------------------- 更新
  update(dt, player) {
    if (!player) return;
    const p = player.pos;
    this.moonLight.position.set(p.x - 45, p.y + 72, p.z - 32);
    this.moonLight.target.position.set(p.x, p.y, p.z);
    this.moonLight.target.updateMatrixWorld();
  }
}
