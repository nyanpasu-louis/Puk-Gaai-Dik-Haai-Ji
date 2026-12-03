import { DEFAULT_SCENE_ID, SceneCatalog } from '../world/SceneCatalog.js';

// 菜单界面：开始 / 暂停 / 重新开始
export class GameUI {
  constructor(root, scenes = SceneCatalog) {
    this.startScreen = root.querySelector('#start-screen');
    this.pauseScreen = root.querySelector('#pause-screen');
    this.startBtn = root.querySelector('#btn-start');
    this.resumeBtn = root.querySelector('#btn-resume');
    this.restartBtn = root.querySelector('#btn-restart');
    this.sceneList = root.querySelector('#scene-options');
    this.sceneDetails = root.querySelector('#scene-details');

    this.onStart = null;
    this.onResume = null;
    this.onRestart = null;
    this.onSceneSelect = null;

    if (this.startBtn) this.startBtn.addEventListener('click', () => this.onStart && this.onStart());
    if (this.resumeBtn) this.resumeBtn.addEventListener('click', () => this.onResume && this.onResume());
    if (this.restartBtn) this.restartBtn.addEventListener('click', () => this.onRestart && this.onRestart());

    this.selectedSceneId = DEFAULT_SCENE_ID;
    if (this.sceneList) {
      for (const scene of scenes) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'scene-option';
        button.dataset.sceneId = scene.id;
        button.textContent = scene.name;
        button.setAttribute('aria-pressed', String(scene.id === this.selectedSceneId));
        button.addEventListener('click', () => {
          this.selectScene(scene.id);
          if (this.onSceneSelect) this.onSceneSelect(scene.id);
        });
        this.sceneList.appendChild(button);
      }
    }
    this.selectScene(this.selectedSceneId, scenes);
  }

  selectScene(sceneId, scenes = SceneCatalog) {
    const scene = scenes.find((entry) => entry.id === sceneId);
    if (!scene) throw new RangeError(`Unknown scene: ${sceneId}`);
    this.selectedSceneId = sceneId;
    for (const button of this.sceneList?.querySelectorAll('[data-scene-id]') || []) {
      const selected = button.dataset.sceneId === sceneId;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
    if (this.sceneDetails) {
      const lanes = scene.road.laneCount;
      const density = Math.round(scene.traffic.density * 100);
      const roadTypes = {
        elevated: '高架公路',
        urban: '城市道路',
        lingnan: '岭南街道',
        mountain: '山区公路',
        highway: '高速公路',
      };
      this.sceneDetails.textContent = `${scene.description} · ${roadTypes[scene.type]} · ${lanes} 车道 · ${scene.weather} · 交通 ${density}%`;
    }
    return scene;
  }

  hideStart() {
    this.startScreen.classList.add('hidden');
  }

  showStart() {
    this.startScreen.classList.remove('hidden');
  }

  showPause() {
    this.pauseScreen.classList.remove('hidden');
  }

  hidePause() {
    this.pauseScreen.classList.add('hidden');
  }
}
