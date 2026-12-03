// 驾驶舱：SVG 方向盘、Canvas 速度表、档位、踏板
import * as THREE from '../../vendor/three.module.js';

const clamp = THREE.MathUtils.clamp;

const MAX_GAUGE_KMH = 240;
const START_ANGLE = Math.PI * 0.75;
const SWEEP = Math.PI * 1.5;

export class Dashboard {
  constructor(root, input) {
    this.input = input;
    this.canvas = root.querySelector('#speedo');
    this.ctx = this.canvas.getContext('2d');
    this.wheelEl = root.querySelector('#steering-wheel');
    this.gearButtons = Array.from(root.querySelectorAll('#gear-strip button'));
    this.reverseEl = root.querySelector('#pedal-reverse');
    this.throttleEl = root.querySelector('#pedal-throttle');
    this.handbrakeEl = root.querySelector('#handbrake');
    this.onGear = null;
    this.size = 220;
    this.dpr = 1;

    this._dragging = false;
    this._dragStartX = 0;
    this._dragStartSteer = 0;

    this._bindPedal(this.reverseEl, 'reverse');
    this._bindPedal(this.throttleEl, 'throttle');
    this._bindHandbrake();
    this._bindGear();
    this._bindWheelDrag();
    this.resize();
  }

  _bindPedal(el, name) {
    if (!el) return;
    const down = (e) => {
      e.preventDefault();
      this.input.setPedal(name, 1);
      el.classList.add('pressed');
      if (el.setPointerCapture) {
        try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
    };
    const up = () => {
      this.input.setPedal(name, 0);
      el.classList.remove('pressed');
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _bindHandbrake() {
    if (!this.handbrakeEl) return;
    const down = (e) => {
      e.preventDefault();
      this.input.setHandbrake(true);
      this.handbrakeEl.classList.add('active');
      if (this.handbrakeEl.setPointerCapture) {
        try { this.handbrakeEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
    };
    const up = () => {
      this.input.setHandbrake(false);
      this.handbrakeEl.classList.remove('active');
    };
    this.handbrakeEl.addEventListener('pointerdown', down);
    this.handbrakeEl.addEventListener('pointerup', up);
    this.handbrakeEl.addEventListener('pointercancel', up);
    this.handbrakeEl.addEventListener('lostpointercapture', up);
  }

  _bindGear() {
    for (const btn of this.gearButtons) {
      btn.addEventListener('click', () => {
        const gear = btn.dataset.gear;
        if (this.onGear) this.onGear(gear);
      });
    }
  }

  _bindWheelDrag() {
    const el = this.wheelEl ? this.wheelEl.parentElement : null;
    if (!el) return;
    const down = (e) => {
      e.preventDefault();
      this._dragging = true;
      this._dragStartX = e.clientX;
      this._dragStartSteer = this._currentSteer || 0;
      if (el.setPointerCapture) {
        try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
    };
    const move = (e) => {
      if (!this._dragging) return;
      const dx = e.clientX - this._dragStartX;
      this.input.setTouchSteer(clamp(this._dragStartSteer + dx / 150, -1, 1));
    };
    const up = () => {
      if (!this._dragging) return;
      this._dragging = false;
      this.input.setTouchSteer(null);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const cssSize = rect.width > 40 ? rect.width : 220;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.size = cssSize;
    this.dpr = dpr;
    this.canvas.width = Math.round(cssSize * dpr);
    this.canvas.height = Math.round(cssSize * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  update(state) {
    this._currentSteer = state.steer;
    if (this.wheelEl) {
      this.wheelEl.style.setProperty('--wheel-angle', `${(state.steer * 255).toFixed(1)}deg`);
    }
    if (this.reverseEl) this.reverseEl.classList.toggle('pressed', state.reverse > 0.08);
    if (this.throttleEl) this.throttleEl.classList.toggle('pressed', state.throttle > 0.08);
    if (this.handbrakeEl) this.handbrakeEl.classList.toggle('active', !!state.handbrake);

    const displayedGear = state.gear === 'P' ? 'P'
      : state.speed > 0.15 ? 'D'
        : state.speed < -0.15 ? 'R'
          : state.gear;
    for (const btn of this.gearButtons) {
      btn.classList.toggle('active', btn.dataset.gear === displayedGear);
    }

    this._drawSpeedo(state.speedKmh);
  }

  _drawSpeedo(speedKmh) {
    const ctx = this.ctx;
    const s = this.size;
    const c = s / 2;
    const R = s * 0.405;

    ctx.clearRect(0, 0, s, s);

    // 表盘底
    const bg = ctx.createRadialGradient(c, c * 0.9, R * 0.1, c, c, R * 1.28);
    bg.addColorStop(0, 'rgba(24,30,40,0.92)');
    bg.addColorStop(0.72, 'rgba(12,16,23,0.88)');
    bg.addColorStop(1, 'rgba(6,9,14,0.55)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(c, c, R * 1.26, 0, Math.PI * 2);
    ctx.fill();

    // 外圈
    ctx.strokeStyle = 'rgba(150,175,210,0.18)';
    ctx.lineWidth = Math.max(1, s * 0.006);
    ctx.beginPath();
    ctx.arc(c, c, R * 1.18, 0, Math.PI * 2);
    ctx.stroke();

    // 刻度
    for (let v = 0; v <= MAX_GAUGE_KMH; v += 10) {
      const t = v / MAX_GAUGE_KMH;
      const ang = START_ANGLE + SWEEP * t;
      const major = v % 40 === 0;
      const inner = R * (major ? 0.79 : 0.86);
      const outer = R * 0.96;
      ctx.strokeStyle = major ? 'rgba(216,228,244,0.85)' : 'rgba(150,168,190,0.38)';
      ctx.lineWidth = major ? Math.max(1.4, s * 0.008) : Math.max(1, s * 0.004);
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(ang) * inner, c + Math.sin(ang) * inner);
      ctx.lineTo(c + Math.cos(ang) * outer, c + Math.sin(ang) * outer);
      ctx.stroke();

      if (v % 60 === 0) {
        ctx.fillStyle = 'rgba(198,214,232,0.82)';
        ctx.font = `600 ${Math.round(s * 0.06)}px Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const lr = R * 0.7;
        ctx.fillText(String(v), c + Math.cos(ang) * lr, c + Math.sin(ang) * lr);
      }
    }

    // 高速红区
    ctx.strokeStyle = 'rgba(255,96,70,0.4)';
    ctx.lineWidth = Math.max(2, s * 0.014);
    ctx.beginPath();
    ctx.arc(c, c, R * 0.9, START_ANGLE + SWEEP * (200 / MAX_GAUGE_KMH), START_ANGLE + SWEEP);
    ctx.stroke();

    // 速度进度弧
    const clamped = clamp(speedKmh, 0, MAX_GAUGE_KMH);
    const arcEnd = START_ANGLE + SWEEP * (clamped / MAX_GAUGE_KMH);
    const arcColor = clamped > 180 ? '#ff8a4d' : clamped > 120 ? '#ffc46b' : '#63d9ff';
    ctx.save();
    ctx.strokeStyle = arcColor;
    ctx.lineWidth = Math.max(2, s * 0.02);
    ctx.lineCap = 'round';
    ctx.shadowColor = arcColor;
    ctx.shadowBlur = s * 0.08;
    ctx.beginPath();
    ctx.arc(c, c, R * 0.89, START_ANGLE, arcEnd);
    ctx.stroke();
    ctx.restore();

    // 指针（悬空式，让中心数字保持清晰）
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(arcEnd);
    ctx.fillStyle = '#ffe0a8';
    ctx.shadowColor = 'rgba(255,196,107,0.8)';
    ctx.shadowBlur = s * 0.05;
    ctx.beginPath();
    ctx.moveTo(R * 0.34, -s * 0.011);
    ctx.lineTo(R * 0.86, -s * 0.005);
    ctx.lineTo(R * 0.86, s * 0.005);
    ctx.lineTo(R * 0.34, s * 0.011);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 数字速度
    const speedText = Math.round(clamped).toString();
    ctx.fillStyle = '#f4f8ff';
    ctx.font = `700 ${Math.round(s * 0.225)}px Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(speedText, c, c + s * 0.06);

    ctx.fillStyle = 'rgba(150,170,195,0.8)';
    ctx.font = `600 ${Math.round(s * 0.056)}px "Segoe UI", sans-serif`;
    ctx.fillText('km / h', c, c + s * 0.215);
  }
}
