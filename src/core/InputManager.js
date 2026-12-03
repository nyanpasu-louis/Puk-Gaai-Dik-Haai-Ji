// 输入管理：键盘、鼠标滚轮、触屏（踏板 / 方向盘拖动）
import * as THREE from '../../vendor/three.module.js';

const clamp = THREE.MathUtils.clamp;

const PREVENT_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

const GEAR_KEYS = {
  Digit1: 'P', Digit2: 'R', Digit3: 'N', Digit4: 'D',
  Numpad1: 'P', Numpad2: 'R', Numpad3: 'N', Numpad4: 'D',
  KeyP: 'P', KeyR: 'R', KeyN: 'N',
};

const EMOTE_KEYS = {
  Digit5: 'wave', Digit6: 'like', Digit7: 'taunt', Digit8: 'horn',
  Numpad5: 'wave', Numpad6: 'like', Numpad7: 'taunt', Numpad8: 'horn',
};

export class InputManager extends EventTarget {
  constructor(target = window) {
    super();
    this.target = target;
    this.keys = new Set();
    this.steerValue = 0;
    this.touch = { throttle: null, reverse: null, steer: null, handbrake: null };
    this.controls = { throttle: 0, reverse: 0, steer: 0, handbrake: false };
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onBlur = this._onBlur.bind(this);
    this._bind();
  }

  _bind() {
    this.target.addEventListener('keydown', this._onKeyDown);
    this.target.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  dispose() {
    this.target.removeEventListener('keydown', this._onKeyDown);
    this.target.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
  }

  _emit(type, gear) {
    this.dispatchEvent(new CustomEvent('action', { detail: { type, gear } }));
  }

  _onKeyDown(e) {
    if (e.altKey && e.code === 'KeyK') {
      e.preventDefault();
      if (!e.repeat) this._emit('hidehelp');
      return;
    }
    if (e.ctrlKey || e.metaKey) return;

    if (PREVENT_KEYS.has(e.code)) e.preventDefault();
    this.keys.add(e.code);
    if (e.repeat) return;

    if (e.code === 'Escape') { this._emit('pause'); return; }
    if (e.code === 'KeyC') { this._emit('camera'); return; }
    if (e.code === 'KeyL') { this._emit('low'); return; }
    if (e.code === 'KeyK') { this._emit('high'); return; }
    if (e.code === 'KeyJ') { this._emit('hazard'); return; }
    if (e.code === 'KeyH') { this._emit('horn'); return; }
    if (e.code === 'KeyM') { this._emit('mute'); return; }
    if (GEAR_KEYS[e.code]) { this._emit('gear', GEAR_KEYS[e.code]); return; }
    if (EMOTE_KEYS[e.code]) { this._emit('emote', EMOTE_KEYS[e.code]); return; }
  }

  _onKeyUp(e) {
    this.keys.delete(e.code);
  }

  _onBlur() {
    this.keys.clear();
    this.touch.handbrake = null;
    this.touch.throttle = null;
    this.touch.reverse = null;
  }

  _down(code) {
    return this.keys.has(code);
  }

  /** 触屏 / 鼠标踏板 */
  setPedal(name, value) {
    if (name === 'throttle' || name === 'reverse') this.touch[name] = value;
  }

  /** 触屏方向盘拖动，value 为 -1..1，null 表示松手回正 */
  setTouchSteer(value) {
    this.touch.steer = value === null ? null : clamp(value, -1, 1);
  }

  setHandbrake(value) {
    this.touch.handbrake = value ? true : null;
  }

  toggleHandbrake() {
    this.touch.handbrake = this.touch.handbrake ? null : true;
    return !!this.touch.handbrake;
  }

  /** 每帧读取一次，内部按 dt 平滑数字转向 */
  getControls(dt) {
    let target = 0;
    if (this._down('KeyA') || this._down('ArrowLeft')) target -= 1;
    if (this._down('KeyD') || this._down('ArrowRight')) target += 1;
    if (this.touch.steer !== null && this.touch.steer !== undefined) {
      target = this.touch.steer;
    }

    const rate = this.touch.steer !== null ? 12 : 3.2;
    this.steerValue += clamp(target - this.steerValue, -rate * dt, rate * dt);
    this.steerValue = clamp(this.steerValue, -1, 1);

    const throttle = Math.max(
      this._down('KeyW') || this._down('ArrowUp') ? 1 : 0,
      this.touch.throttle ?? 0,
    );
    const reverse = Math.max(
      this._down('KeyS') || this._down('ArrowDown') ? 1 : 0,
      this.touch.reverse ?? 0,
    );
    const handbrake = this._down('Space') || !!this.touch.handbrake;

    this.controls.throttle = throttle;
    this.controls.reverse = reverse;
    this.controls.steer = this.steerValue;
    this.controls.handbrake = handbrake;
    return this.controls;
  }
}
