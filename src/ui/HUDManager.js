// HUD：顶部状态、后视镜区域、左右控制面板、提示与表情
import { Dashboard } from './Dashboard.js';

export class HUDManager {
  constructor(root, input) {
    this.root = root;
    this.hud = root.querySelector('#hud');
    this.el = {
      scene: root.querySelector('#stat-scene'),
      distance: root.querySelector('#stat-distance'),
      integrity: root.querySelector('#stat-integrity'),
      integrityFill: root.querySelector('#integrity-fill'),
      cameraLabel: root.querySelector('#camera-mode-label'),
      rearView: root.querySelector('#rear-view'),
      rearWindow: root.querySelector('#rear-view-window'),
      left: root.querySelector('#left-controls'),
      toast: root.querySelector('#toast'),
      emoteLayer: root.querySelector('#emote-layer'),
      vignette: root.querySelector('#damage-vignette'),
      muteBtn: root.querySelector('.mini-btn[data-action="mute"]'),
    };
    this.dashboard = new Dashboard(root, input);
    this.onAction = null;
    this.onGear = null;
    this.dashboard.onGear = (gear) => { if (this.onGear) this.onGear(gear); };

    this.helpHidden = false;
    this._toastTimer = null;
    this._cache = {};
    this._hornTimer = null;
    this._bindActions();
  }

  _bindActions() {
    for (const btn of this.root.querySelectorAll('[data-action]')) {
      if (btn.dataset.action === 'handbrake') continue; // 由 Dashboard 处理按下 / 松开
      btn.addEventListener('click', () => {
        if (this.onAction) this.onAction(btn.dataset.action);
      });
    }
    for (const btn of this.root.querySelectorAll('[data-emote]')) {
      btn.addEventListener('click', () => {
        if (this.onAction) this.onAction('emote', btn.dataset.emote);
      });
    }
  }

  show() {
    this.hud.classList.remove('hidden');
    requestAnimationFrame(() => this.dashboard.resize());
  }

  hide() {
    this.hud.classList.add('hidden');
  }

  reset() {
    this._cache = {};
    this.dashboard.resize();
    this.setHelpHidden(false);
  }

  setSceneName(name) {
    if (this.el.scene) this.el.scene.textContent = name;
  }

  setCameraMode(mode) {
    const label = mode === 'first' ? '第一人称' : '第三人称';
    if (this.el.cameraLabel) this.el.cameraLabel.textContent = label;
  }

  toggleHelp() {
    this.setHelpHidden(!this.helpHidden);
    this.toast(this.helpHidden ? '按键提示已隐藏 · Alt+K 恢复' : '按键提示已显示');
  }

  setHelpHidden(hidden) {
    this.helpHidden = hidden;
    if (this.el.left) this.el.left.classList.toggle('help-hidden', hidden);
  }

  toast(message, duration = 2200) {
    const el = this.el.toast;
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), duration);
  }

  showEmote(kind) {
    const texts = {
      wave: '👋 你好，一路顺风',
      like: '👍 这波操作漂亮',
      taunt: '😤 来追我呀',
      horn: '📣 嘀嘀！',
    };
    const el = document.createElement('div');
    el.className = 'emote-bubble';
    el.textContent = texts[kind] || '🚗';
    this.el.emoteLayer.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
  }

  flashHorn() {
    const row = this.root.querySelector('[data-action="horn"]');
    if (!row) return;
    row.classList.add('active');
    clearTimeout(this._hornTimer);
    this._hornTimer = setTimeout(() => row.classList.remove('active'), 420);
  }

  setMuted(muted) {
    if (this.el.muteBtn) {
      this.el.muteBtn.firstChild.textContent = muted ? '取消静音' : '静音';
    }
  }

  update(state) {
    const c = this._cache;

    const distance = `${state.distanceKm.toFixed(2)} km`;
    if (c.distance !== distance) {
      this.el.distance.textContent = distance;
      c.distance = distance;
    }

    const integrity = `${Math.round(state.integrity)}%`;
    if (c.integrity !== integrity) {
      this.el.integrity.textContent = integrity;
      this.el.integrity.classList.toggle('low', state.integrity < 35);
      this.el.integrityFill.style.width = `${Math.max(0, state.integrity)}%`;
      c.integrity = integrity;
    }

    const lights = state.lights;
    this._setRow('low', lights.low);
    this._setRow('hazard', lights.hazard);
    this._setRow('high', lights.high);

    if (this.el.vignette) {
      const extra = state.integrity < 25 ? 0.12 : 0;
      const opacity = Math.min(1, state.hitPulse * 0.85 + extra);
      this.el.vignette.style.opacity = opacity.toFixed(3);
    }

    this.dashboard.update(state);
  }

  _setRow(action, active) {
    const key = `row:${action}`;
    if (this._cache[key] === active) return;
    this._cache[key] = active;
    const row = this.root.querySelector(`[data-action="${action}"]`);
    if (row) row.classList.toggle('active', active);
  }

  /** 后视镜的 DOM 视口矩形（CSS 像素） */
  getMirrorRect() {
    if (!this.el.rearWindow || this.hud.classList.contains('hidden')) return null;
    const r = this.el.rearWindow.getBoundingClientRect();
    if (r.width < 20 || r.height < 10) return null;
    const inset = 2;
    return {
      x: r.left + inset,
      y: r.top + inset,
      width: r.width - inset * 2,
      height: r.height - inset * 2,
    };
  }
}
