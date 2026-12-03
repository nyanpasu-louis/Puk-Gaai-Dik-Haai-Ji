// 玩家车辆：档位、动力、转向、车身姿态、灯光与损伤
import * as THREE from '../../vendor/three.module.js';
import { VEHICLE } from '../config.js';
import { buildPlayerVehicle } from './VehicleFactory.js';

const clamp = THREE.MathUtils.clamp;

export class PlayerVehicle {
  constructor(scene, road, sceneConfig = null) {
    this.road = road;
    this.maxSpeed = sceneConfig?.road?.maxSpeed ?? VEHICLE.maxSpeed;
    this.model = buildPlayerVehicle(0x3a5378);
    this.scene = scene;
    scene.add(this.model.group);

    this.group = this.model.group;
    this.body = this.model.body;
    this.wheels = this.model.wheels;

    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.yawRate = 0;
    this.speed = 0;
    this.steer = 0;
    this.gear = 'D';

    this.throttleInput = 0;
    this.reverseInput = 0;
    this.handbrake = false;

    this.integrity = 100;
    this.distance = 0;
    this.roadIndex = 0;

    this.lights = { low: true, high: false, hazard: false };

    this.wheelSpin = 0;
    this.accelSmoothed = 0;
    this.impactCooldown = 0;
    this.hitPulse = 0;
    this.shake = 0;
    this.blinkTimer = 0;
    this.halfLength = this.model.halfLength;
    this.halfWidth = this.model.halfWidth;

    this._syncSample = this.road._makeSample();
    this.reset();
  }

  reset() {
    const sm = this.road.sampleAt(0, this._syncSample);
    this.pos.set(
      sm.pos.x + sm.right.x * this.road.laneLat(this.road.laneCount - 1),
      sm.pos.y,
      sm.pos.z + sm.right.z * this.road.laneLat(this.road.laneCount - 1),
    );
    this.yaw = sm.yaw;
    this.yawRate = 0;
    this.speed = 0;
    this.steer = 0;
    this.gear = 'D';
    this.throttleInput = 0;
    this.reverseInput = 0;
    this.handbrake = false;
    this.integrity = 100;
    this.distance = 0;
    this.roadIndex = 0;
    this.lights = { low: true, high: false, hazard: false };
    this.wheelSpin = 0;
    this.accelSmoothed = 0;
    this.impactCooldown = 0;
    this.hitPulse = 0;
    this.shake = 0;
    this.blinkTimer = 0;
    this._applyLightState();
    this.postUpdate(0);
  }

  setGear(gear) {
    if (!['P', 'R', 'N', 'D'].includes(gear) || gear === this.gear) return false;
    if (gear === 'P') this.speed = 0;
    this.gear = gear;
    return true;
  }

  toggleLight(name) {
    if (name === 'low') {
      this.lights.low = !this.lights.low;
      if (!this.lights.low) this.lights.high = false;
    } else if (name === 'high') {
      this.lights.high = !this.lights.high;
      if (this.lights.high) this.lights.low = true;
    } else if (name === 'hazard') {
      this.lights.hazard = !this.lights.hazard;
    }
    this._applyLightState();
    return this.lights[name];
  }

  _applyLightState() {
    const m = this.model;
    m.lowBeam.intensity = this.lights.low ? 14 : 0;
    m.highBeam.intensity = this.lights.high ? 26 : 0;
    m.mats.headlight.emissiveIntensity = (this.lights.low || this.lights.high) ? 1.5 : 0.25;
    if (!this.lights.hazard) m.mats.indicator.emissiveIntensity = 0.2;
  }

  applyDamage(amount) {
    if (this.impactCooldown > 0) return;
    this.impactCooldown = 0.45;
    this.integrity = Math.max(0, this.integrity - amount);
    this.hitPulse = 1;
  }

  get maxSpeedFactor() {
    return this.integrity <= 0 ? 0.35 : 1;
  }

  update(dt, controls) {
    this.throttleInput = controls.throttle;
    this.reverseInput = controls.reverse;
    this.handbrake = controls.handbrake;
    this.steerTarget = controls.steer;

    if (this.impactCooldown > 0) this.impactCooldown -= dt;
    if (this.hitPulse > 0) this.hitPulse = Math.max(0, this.hitPulse - dt * 2.4);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.2);

    const prevSpeed = this.speed;
    this._integrateSpeed(dt);
    this._integrateSteering(dt);
    this._integrateMotion(dt);

    this.distance += Math.abs(this.speed) * dt;

    const accel = (this.speed - prevSpeed) / Math.max(dt, 1e-4);
    this.accelSmoothed += (accel - this.accelSmoothed) * Math.min(1, dt * 7);
  }

  _integrateSpeed(dt) {
    const maxSpeed = this.maxSpeed * this.maxSpeedFactor;
    const maxReverse = VEHICLE.maxReverse;
    const throttle = this.throttleInput;
    const reverse = this.reverseInput;
    const v = this.speed;
    let accel = 0;

    if (this.gear === 'P') {
      this.speed = 0;
      return;
    }

    const forwardFactor = clamp(v / maxSpeed, 0, 1);
    const reverseFactor = clamp(-v / maxReverse, 0, 1);
    accel += VEHICLE.engineAccel * (1 - forwardFactor * 0.88) * throttle;
    accel -= VEHICLE.reverseAccel * (1 - reverseFactor * 0.7) * reverse;

    // 滚阻 + 风阻
    if (Math.abs(v) > 0.03) accel -= Math.sign(v) * (0.42 + 0.0021 * v * v);
    if (this.handbrake && Math.abs(v) > 0.05) accel -= Math.sign(v) * 11;

    let next = v + accel * dt;
    if (this.handbrake && Math.abs(next) < 0.25) next = 0;
    this.speed = clamp(next, -maxReverse, maxSpeed);
  }

  _integrateSteering(dt) {
    const speedAbs = Math.abs(this.speed);
    const speedFactor = clamp(speedAbs / 44, 0, 1);
    const maxSteer = THREE.MathUtils.lerp(VEHICLE.maxSteer, VEHICLE.minSteer, speedFactor);
    const target = clampSteer(this.steerTarget) * maxSteer;
    const rate = Math.abs(target) > 0.001 ? 1.8 : 2.9;
    const diff = target - this.steer;
    this.steer += clamp(diff, -rate * dt, rate * dt);
    this.steer = clamp(this.steer, -VEHICLE.maxSteer, VEHICLE.maxSteer);

    let yawRate = 0;
    if (speedAbs > 0.12) {
      yawRate = -(this.speed / VEHICLE.wheelBase) * Math.tan(this.steer);
      const latLimit = this.handbrake ? 3.4 : VEHICLE.maxLatAccel;
      const limit = latLimit / Math.max(speedAbs, 3.2);
      yawRate = clamp(yawRate, -limit * 1.15, limit * 1.15);
    }
    this.yawRate = yawRate;
  }

  _integrateMotion(dt) {
    this.yaw += this.yawRate * dt;
    this.pos.x += Math.sin(this.yaw) * this.speed * dt;
    this.pos.z += Math.cos(this.yaw) * this.speed * dt;
  }

  /** 每帧渲染前同步模型、轮子与灯光 */
  postUpdate(dt) {
    const projection = this.road.project(this.pos, this.roadIndex);
    this.roadIndex = projection.index;
    this.pos.y = projection.sample.pos.y;
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.group.rotation.y = this.yaw;

    const rollTarget = clamp(this.speed * this.yawRate * 0.011, -0.085, 0.085);
    const pitchTarget = clamp(-this.accelSmoothed * 0.0065, -0.06, 0.06);
    const k = Math.min(1, dt * 7);
    this.body.rotation.z += (rollTarget - this.body.rotation.z) * k;
    this.body.rotation.x += (pitchTarget - this.body.rotation.x) * k;

    this.wheelSpin += (this.speed / VEHICLE.wheelRadius) * dt;
    for (const w of this.wheels) {
      if (w.front) w.pivot.rotation.y = -this.steer;
      w.spin.rotation.x = this.wheelSpin;
    }

    // 刹车灯 / 倒车灯 / 双闪
    const braking = (this.speed > 0.2 && this.reverseInput > 0.05)
      || (this.speed < -0.2 && this.throttleInput > 0.05)
      || this.gear === 'P'
      || (this.handbrake && Math.abs(this.speed) > 0.2);
    this.model.mats.brake.emissiveIntensity = braking ? 1.7 : 0.55;
    this.model.mats.reverse.emissiveIntensity = this.speed < -0.2 ? 1.1 : 0.05;

    if (this.lights.hazard) {
      this.blinkTimer = (this.blinkTimer + dt) % 1;
      this.model.mats.indicator.emissiveIntensity = this.blinkTimer < 0.5 ? 1.6 : 0.08;
    } else {
      this.model.mats.indicator.emissiveIntensity = 0.15;
    }
  }

  setSteerTarget(value) {
    this.steerTarget = clampSteer(value);
  }

  get speedKmh() {
    return Math.abs(this.speed) * 3.6;
  }
}

function clampSteer(v) {
  return THREE.MathUtils.clamp(v ?? 0, -1, 1);
}
