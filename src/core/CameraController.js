// 摄像机：第一人称驾驶位 / 第三人称跟随 + 后视镜摄像机
import * as THREE from '../../vendor/three.module.js';

const clamp = THREE.MathUtils.clamp;

export class CameraController {
  constructor(camera, rearCamera) {
    this.camera = camera;
    this.rearCamera = rearCamera;
    this.mode = 'first';
    this.distance = 8.4;
    this.smoothPos = new THREE.Vector3();
    this.smoothLook = new THREE.Vector3();
    this.initialized = false;
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._seat = new THREE.Vector3();
    this._look = new THREE.Vector3();
    this._desired = new THREE.Vector3();
    this.time = 0;
  }

  toggleMode() {
    this.mode = this.mode === 'first' ? 'third' : 'first';
    this.initialized = false;
    return this.mode;
  }

  zoom(delta) {
    this.distance = clamp(this.distance + delta, 5.2, 18);
    return this.distance;
  }

  update(dt, player) {
    this.time += dt;
    const yaw = player.yaw;
    this._fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
    this._right.set(-Math.cos(yaw), 0, Math.sin(yaw));

    const shake = player.shake;
    const sx = shake > 0 ? (Math.sin(this.time * 61) * 0.5 + Math.sin(this.time * 37) * 0.5) * shake * 0.12 : 0;
    const sy = shake > 0 ? Math.sin(this.time * 47) * shake * 0.09 : 0;

    if (this.mode === 'first') {
      this._updateFirstPerson(player, sx, sy);
    } else {
      this._updateThirdPerson(dt, player, sx, sy);
    }

    // 后视镜摄像机：位于车内后方，朝后观察
    this.rearCamera.position.set(
      player.pos.x + this._right.x * -0.32 - this._fwd.x * 0.62,
      player.pos.y + 1.32,
      player.pos.z + this._right.z * -0.32 - this._fwd.z * 0.62,
    );
    this.rearCamera.lookAt(
      player.pos.x - this._fwd.x * 40,
      player.pos.y + 0.78,
      player.pos.z - this._fwd.z * 40,
    );
  }

  _updateFirstPerson(player, sx, sy) {
    const speedNorm = clamp(Math.abs(player.speed) / 55, 0, 1);
    const bob = Math.sin(this.time * (6 + speedNorm * 10)) * 0.006 * speedNorm;

    this._seat.set(
      player.pos.x + this._right.x * -0.36 + this._fwd.x * -0.02,
      player.pos.y + 1.24 + bob,
      player.pos.z + this._right.z * -0.36 + this._fwd.z * -0.02,
    );
    this.camera.position.copy(this._seat);
    this.camera.position.x += sx;
    this.camera.position.y += sy;

    const lookYaw = player.yaw - player.steer * 0.16 + (player.yawRate || 0) * 0.06;
    this._look.set(
      this._seat.x + Math.sin(lookYaw) * 30,
      player.pos.y + 1.12,
      this._seat.z + Math.cos(lookYaw) * 30,
    );
    this.camera.lookAt(this._look);

    // 车身侧倾带来的轻微视角反馈
    this.camera.rotateZ(player.body.rotation.z * 0.45);

    const targetFov = 72 + speedNorm * 7;
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov += (targetFov - this.camera.fov) * 0.08;
      this.camera.updateProjectionMatrix();
    }
  }

  _updateThirdPerson(dt, player, sx, sy) {
    this._desired.set(
      player.pos.x - this._fwd.x * this.distance,
      player.pos.y + 1.55 + this.distance * 0.19,
      player.pos.z - this._fwd.z * this.distance,
    );

    const lookAhead = 1.2;
    const lookTarget = this._look.set(
      player.pos.x + this._fwd.x * lookAhead,
      player.pos.y + 1.0,
      player.pos.z + this._fwd.z * lookAhead,
    );

    if (!this.initialized) {
      this.smoothPos.copy(this._desired);
      this.smoothLook.copy(lookTarget);
      this.initialized = true;
    }

    this.smoothPos.lerp(this._desired, 1 - Math.exp(-5.5 * dt));
    this.smoothLook.lerp(lookTarget, 1 - Math.exp(-9 * dt));
    if (this.smoothPos.y < player.pos.y + 1.05) this.smoothPos.y = player.pos.y + 1.05;

    this.camera.position.copy(this.smoothPos);
    this.camera.position.x += sx * 0.5;
    this.camera.position.y += sy * 0.5;
    this.camera.lookAt(this.smoothLook);

    const targetFov = 62 + clamp(Math.abs(player.speed) / 58, 0, 1) * 6;
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov += (targetFov - this.camera.fov) * 0.08;
      this.camera.updateProjectionMatrix();
    }
  }
}
