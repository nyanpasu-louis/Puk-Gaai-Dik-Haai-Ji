// 游戏主循环：状态机、固定步长物理、渲染与系统编排
import { SceneManager } from './SceneManager.js';
import { InputManager } from './InputManager.js';
import { HUDManager } from '../ui/HUDManager.js';
import { GameUI } from '../ui/GameUI.js';
import { AudioManager } from '../audio/AudioManager.js';
import { VEHICLE } from '../config.js';

const FIXED_STEP = 1 / 120;
const MAX_STEPS = 8;

export class GameEngine {
  constructor(root) {
    this.root = root;
    this.scene = new SceneManager(root.querySelector('#game-canvas'));
    this.input = new InputManager(window);
    this.audio = new AudioManager();
    this.hud = new HUDManager(root, this.input);
    this.ui = new GameUI(root);

    this.state = 'menu';
    this.lastTime = 0;
    this.accumulator = 0;
    this.fps = 0;
    this._fpsAccum = 0;
    this._fpsFrames = 0;

    this._bind();
    this.hud.setCameraMode('first');
    this.hud.setSceneName(this.scene.currentScene.name);
  }

  _bind() {
    this.input.addEventListener('action', (e) => {
      this._onAction(e.detail.type, e.detail.gear);
    });

    this.hud.onAction = (type, arg) => this._onAction(type, arg);
    this.hud.onGear = (gear) => this._setGear(gear);

    this.ui.onStart = () => this.startDriving();
    this.ui.onResume = () => { if (this.state === 'paused') this.togglePause(); };
    this.ui.onRestart = () => this.restart();
    this.ui.onSceneSelect = (sceneId) => {
      if (this.state !== 'menu') return;
      const config = this.scene.switchScene(sceneId);
      this.hud.setSceneName(config.name);
      this.hud.toast(`${config.name} · ${config.weather}`);
    };

    window.addEventListener('resize', () => {
      this.scene.resize();
      this.hud.dashboard.resize();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'driving') this.togglePause();
    });

    this.scene.renderer.domElement.addEventListener('wheel', (e) => {
      e.preventDefault();
      const d = this.scene.cameras.zoom(Math.sign(e.deltaY) * 0.9);
      if (this.scene.cameras.mode === 'third') {
        this.hud.toast(`跟随距离 ${d.toFixed(1)} m`, 900);
      }
    }, { passive: false });
  }

  boot() {
    this._loop = this._loop.bind(this);
    this.lastTime = performance.now();
    requestAnimationFrame(this._loop);
  }

  startDriving() {
    this.audio.unlock();
    if (this.scene.cameras.mode !== 'first') {
      this.scene.cameras.mode = 'first';
      this.scene.cameras.initialized = false;
      this.scene.cameras.update(1 / 60, this.scene.player);
    }
    this.state = 'driving';
    this.ui.hideStart();
    this.hud.show();
    this.hud.setCameraMode(this.scene.cameras.mode);
    this.audio.setPaused(false);
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.hud.toast('W 前进 · S 后退 · P 档驻车 · C 切换视角', 4200);
  }

  restart() {
    this.scene.reset();
    this.hud.reset();
    this.state = 'driving';
    this.ui.hideStart();
    this.ui.hidePause();
    this.hud.show();
    this.audio.setPaused(false);
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.hud.toast('已重新出发');
  }

  togglePause() {
    if (this.state === 'menu') return;
    if (this.state === 'driving') {
      this.state = 'paused';
      this.ui.showPause();
      this.audio.setPaused(true);
      this.input.keys.clear();
      this.hud.toast('已暂停 · Esc 继续');
    } else if (this.state === 'paused') {
      this.state = 'driving';
      this.ui.hidePause();
      this.audio.setPaused(false);
      this.hud.toast('继续驾驶');
    }
    this.lastTime = performance.now();
  }

  toggleCamera() {
    const mode = this.scene.cameras.toggleMode();
    this.hud.setCameraMode(mode);
    this.hud.toast(mode === 'first' ? '第一人称视角' : '第三人称视角（滚轮调整距离）', 1600);
  }

  _setGear(gear) {
    if (this.state !== 'driving') return;
    const player = this.scene.player;
    if (player.gear === gear) return;
    if (player.setGear(gear)) {
      this.audio.shiftClick();
      this.hud.toast(`档位 ${gear}`, 900);
    } else {
      this.hud.toast('速度过高，请先减速再换档', 1500);
    }
  }

  _onAction(type, arg) {
    const driving = this.state === 'driving';

    switch (type) {
      case 'pause':
        this.togglePause();
        break;
      case 'hidehelp':
        this.hud.toggleHelp();
        break;
      case 'camera':
        this.toggleCamera();
        break;
      case 'mute': {
        const muted = this.audio.toggleMute();
        this.hud.setMuted(muted);
        this.hud.toast(muted ? '已静音' : '声音已开启', 1200);
        break;
      }
      case 'gear':
        this._setGear(arg);
        break;
      case 'low':
      case 'high':
      case 'hazard': {
        if (!driving) break;
        const on = this.scene.player.toggleLight(type);
        const names = { low: '近光灯', high: '远光灯', hazard: '双闪灯' };
        this.hud.toast(`${names[type]} ${on ? '开' : '关'}`, 900);
        break;
      }
      case 'horn':
        if (!driving) break;
        this.audio.horn();
        this.hud.flashHorn();
        break;
      case 'emote':
        if (!driving) break;
        this.hud.showEmote(arg);
        if (arg === 'horn') this.audio.horn();
        break;
      default:
        break;
    }
  }

  _buildState(dt) {
    const p = this.scene.player;
    return {
      speedKmh: p.speedKmh,
      gear: p.gear,
      steer: p.steer / VEHICLE.maxSteer,
      steerRaw: p.steer,
      throttle: p.throttleInput,
      reverse: p.reverseInput,
      speed: p.speed,
      handbrake: p.handbrake,
      integrity: p.integrity,
      distanceKm: p.distance / 1000,
      hitPulse: p.hitPulse,
      lights: p.lights,
      cameraMode: this.scene.cameras.mode,
      fps: this.fps,
      paused: this.state !== 'driving',
      dt,
    };
  }

  _loop(now) {
    requestAnimationFrame(this._loop);

    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, 0.05);

    this._fpsAccum += dt;
    this._fpsFrames += 1;
    if (this._fpsAccum >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsAccum = 0;
      this._fpsFrames = 0;
    }

    const driving = this.state === 'driving';

    if (driving) {
      const controls = this.input.getControls(dt);
      this.accumulator += dt;

      let steps = 0;
      while (this.accumulator >= FIXED_STEP && steps < MAX_STEPS) {
        this.scene.player.update(FIXED_STEP, controls);
        this.scene.traffic.update(FIXED_STEP, this.scene.player);
        const events = this.scene.physics.resolve(this.scene.player, this.scene.traffic.cars, FIXED_STEP);
        for (const ev of events) {
          if (ev.type === 'vehicle') {
            this.audio.crash(0.4 + Math.min(1.6, ev.impact * 0.09));
            this.hud.toast(`发生碰撞 · 完好度 ${Math.max(0, Math.round(this.scene.player.integrity))}%`, 1400);
          } else {
            this.audio.crash(0.35);
          }
        }
        this.accumulator -= FIXED_STEP;
        steps += 1;
      }
      if (steps >= MAX_STEPS) this.accumulator = 0;

      this.scene.player.postUpdate(dt);
      this.scene.cameras.update(dt, this.scene.player);
    } else {
      this.input.getControls(dt);
      if (this.state === 'menu') {
        this.scene.cameras.update(dt, this.scene.player);
      }
    }

    this.scene.environment.update(dt, this.scene.player);

    const state = this._buildState(dt);
    this.hud.update(state);
    this.audio.update(state, dt);

    this.scene.render(this.hud.getMirrorRect());
  }
}
