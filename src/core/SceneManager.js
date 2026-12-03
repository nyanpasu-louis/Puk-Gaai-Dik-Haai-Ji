// 场景管理：渲染器、场景、道路、环境、车辆、交通与摄像机
import * as THREE from '../../vendor/three.module.js';
import { RoadSystem } from '../world/RoadSystem.js';
import { Environment } from '../world/Environment.js';
import { PlayerVehicle } from '../vehicle/PlayerVehicle.js';
import { TrafficSystem } from '../vehicle/TrafficSystem.js';
import { PhysicsSystem } from '../physics/PhysicsSystem.js';
import { CameraController } from './CameraController.js';
import { DEFAULT_SCENE_ID, getSceneConfig } from '../world/SceneCatalog.js';
import { isSharedVehicleResource } from '../vehicle/VehicleFactory.js';

export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x0a0f18, 1);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.08, 4200);
    this.rearCamera = new THREE.PerspectiveCamera(58, 16 / 9, 0.08, 1400);

    this.cameras = new CameraController(this.camera, this.rearCamera);
    this.cameras.mode = 'third';
    this.switchScene(DEFAULT_SCENE_ID);

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.resize();
    this.cameras.update(1 / 60, this.player);
  }

  switchScene(sceneId) {
    const config = getSceneConfig(sceneId);
    if (this.currentScene) this._clearScene();
    this.currentScene = config;

    this.road = new RoadSystem(this.scene, config);
    this.environment = new Environment(this.scene, this.road, config);
    this.player = new PlayerVehicle(this.scene, this.road, config);
    this.traffic = new TrafficSystem(this.scene, this.road, config);
    this.physics = new PhysicsSystem(this.road);
    this.cameras.initialized = false;
    this.cameras.update(1 / 60, this.player);
    return config;
  }

  _clearScene() {
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    const disposeTextureProperties = [
      'map', 'alphaMap', 'aoMap', 'bumpMap', 'displacementMap', 'emissiveMap',
      'envMap', 'lightMap', 'metalnessMap', 'normalMap', 'roughnessMap',
    ];

    for (const child of [...this.scene.children]) {
      child.traverse((object) => {
        if (object.geometry && !isSharedVehicleResource(object.geometry)) {
          geometries.add(object.geometry);
        }
        const objectMaterials = Array.isArray(object.material)
          ? object.material
          : object.material ? [object.material] : [];
        for (const material of objectMaterials) {
          if (isSharedVehicleResource(material)) continue;
          materials.add(material);
          for (const property of disposeTextureProperties) {
            const texture = material[property];
            if (texture && !isSharedVehicleResource(texture)) textures.add(texture);
          }
        }
      });
      this.scene.remove(child);
    }

    for (const texture of textures) texture.dispose();
    for (const material of materials) material.dispose();
    for (const geometry of geometries) geometry.dispose();
    this.scene.fog = null;
    this.scene.background = null;
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  render(mirrorRect) {
    const renderer = this.renderer;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, this.width, this.height);
    renderer.render(this.scene, this.camera);

    if (mirrorRect && mirrorRect.width > 4 && mirrorRect.height > 4) {
      const y = window.innerHeight - mirrorRect.y - mirrorRect.height;
      this.rearCamera.aspect = mirrorRect.width / mirrorRect.height;
      this.rearCamera.updateProjectionMatrix();
      renderer.setScissorTest(true);
      renderer.setScissor(
        Math.round(mirrorRect.x),
        Math.round(y),
        Math.round(mirrorRect.width),
        Math.round(mirrorRect.height),
      );
      renderer.setViewport(
        Math.round(mirrorRect.x),
        Math.round(y),
        Math.round(mirrorRect.width),
        Math.round(mirrorRect.height),
      );
      renderer.render(this.scene, this.rearCamera);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, this.width, this.height);
    }
  }

  reset() {
    this.player.reset();
    this.traffic.reset();
    this.cameras.initialized = false;
    this.cameras.update(1 / 60, this.player);
  }
}
