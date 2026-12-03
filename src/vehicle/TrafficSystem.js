// AI 交通系统：随机车型、保道跟车、超车变道、速度控制
import * as THREE from '../../vendor/three.module.js';
import { TRAFFIC_COUNT, TRAFFIC_COLORS, TRAFFIC_TYPES } from '../config.js';
import { buildVehicle } from './VehicleFactory.js';

const clamp = THREE.MathUtils.clamp;
const rand = (a, b) => a + Math.random() * (b - a);

function pickType(allowTrucks) {
  const types = TRAFFIC_TYPES.filter((entry) => allowTrucks || entry.type !== 'truck');
  const total = types.reduce((sum, t) => sum + t.weight, 0);
  let r = Math.random() * total;
  for (const t of types) {
    r -= t.weight;
    if (r <= 0) return t;
  }
  return types[0];
}

export class TrafficSystem {
  constructor(scene, road, sceneConfig = null) {
    this.scene = scene;
    this.road = road;
    this.sceneConfig = sceneConfig;
    this.cars = [];
    this._tmp = road._makeSample();
    this.spawnAll();
  }

  spawnAll() {
    const density = this.sceneConfig?.traffic?.density ?? 1;
    const n = Math.round((this.sceneConfig?.environment?.traffic ?? TRAFFIC_COUNT) * density);
    const allowTrucks = this.sceneConfig?.traffic?.trucks ?? true;
    const speedScale = this.sceneConfig?.traffic?.speedScale ?? 1;
    const usable = this.road.length - 220;
    for (let i = 0; i < n; i++) {
      const spec = pickType(allowTrucks);
      const model = buildVehicle(spec.type, TRAFFIC_COLORS[i % TRAFFIC_COLORS.length]);
      this.scene.add(model.group);

      const lane = i % this.road.laneCount;
      const cruiseRange = spec.cruise.map((speed) => speed * speedScale);
      const car = {
        model,
        group: model.group,
        type: spec.type,
        s: 150 + (i / n) * usable + rand(-18, 18),
        lane,
        lat: this.road.laneLat(lane),
        speed: rand(cruiseRange[0], cruiseRange[1]),
        cruiseSpeed: rand(cruiseRange[0], cruiseRange[1]),
        aggression: Math.random(),
        laneCooldown: rand(1.5, 6),
        halfLength: model.halfLength,
        halfWidth: model.halfWidth,
        x: 0,
        z: 0,
        yaw: 0,
        wheelSpin: Math.random() * 6,
      };
      this.cars.push(car);
      this._place(car);
    }
  }

  reset() {
    const n = this.cars.length;
    const usable = this.road.length - 220;
    this.cars.forEach((car, i) => {
      car.s = 150 + (i / n) * usable + rand(-10, 10);
      car.lane = Math.floor(Math.random() * this.road.laneCount);
      car.lat = this.road.laneLat(car.lane);
      car.speed = car.cruiseSpeed;
      car.laneCooldown = rand(1.5, 6);
      this._place(car);
    });
  }

  _place(car) {
    const sm = this.road.sampleAt(car.s, this._tmp);
    car.x = sm.pos.x + sm.right.x * car.lat;
    car.z = sm.pos.z + sm.right.z * car.lat;
    car.yaw = sm.yaw;
    car.group.position.set(car.x, sm.pos.y, car.z);
    car.group.rotation.y = car.yaw;
  }

  _laneFree(car, lane) {
    const L = this.road.length;
    for (const other of this.cars) {
      if (other === car || other.lane !== lane) continue;
      let ds = other.s - car.s;
      ds = ((ds % L) + L) % L;
      if (ds > L - 26) ds -= L;
      if (ds > -26 && ds < 48) return false;
    }
    return true;
  }

  update(dt, player) {
    if (dt <= 0) return;
    const L = this.road.length;
    const pp = this.road.project(player.pos, player.roadIndex);
    const playerS = pp.s;
    const playerLat = pp.lat;
    const playerSpeed = Math.abs(player.speed);

    for (const car of this.cars) {
      // 1. 前车探测（同车道 / 邻道过渡）
      let leaderGap = Infinity;
      let leaderSpeed = 0;

      for (const other of this.cars) {
        if (other === car) continue;
        let ds = other.s - car.s;
        ds = ((ds % L) + L) % L;
        if (ds > 0 && ds < 120 && Math.abs(other.lat - car.lat) < 2.3) {
          const gap = ds - other.halfLength - car.halfLength;
          if (gap < leaderGap) {
            leaderGap = gap;
            leaderSpeed = other.speed;
          }
        }
      }

      // 2. 玩家也是障碍
      let dsP = playerS - car.s;
      dsP = ((dsP % L) + L) % L;
      if (dsP > 0 && dsP < 120 && Math.abs(playerLat - car.lat) < 2.3) {
        const gap = dsP - car.halfLength - player.halfLength;
        if (gap < leaderGap) {
          leaderGap = gap;
          leaderSpeed = playerSpeed;
        }
      }

      // 3. 目标速度
      const aggressive = car.aggression > 0.72;
      let target = car.cruiseSpeed * (aggressive ? 1.12 : 1);
      const safeGap = 12 + car.speed * 1.15;
      if (leaderGap < safeGap) {
        target = Math.min(target, Math.max(0, leaderSpeed + (leaderGap - safeGap) * 0.9));
      }

      // 4. 变道超车（偏好向左）
      car.laneCooldown -= dt;
      if (leaderGap < 40 && car.laneCooldown <= 0) {
        const prefer = car.lane > 0 ? [car.lane - 1, car.lane + 1] : [car.lane + 1];
        for (const lane of prefer) {
          if (lane < 0 || lane >= this.road.laneCount) continue;
          if (this._laneFree(car, lane)) {
            car.lane = lane;
            car.laneCooldown = rand(3.5, 8);
            break;
          }
        }
      }

      // 5. 速度与位置
      const brakeRate = 8;
      const accelRate = aggressive ? 3.6 : 2.3;
      car.speed += clamp(target - car.speed, -brakeRate * dt, accelRate * dt);
      car.speed = Math.max(0, car.speed);
      car.s = ((car.s + car.speed * dt) % L + L) % L;

      const latTarget = this.road.laneLat(car.lane);
      car.lat += clamp(latTarget - car.lat, -2.5 * dt, 2.5 * dt);

      this._place(car);

      // 6. 车轮与刹车灯
      car.wheelSpin += (car.speed / 0.34) * dt;
      for (const w of car.model.wheels) w.spin.rotation.x = car.wheelSpin;
      const braking = target < car.speed - 0.15 || car.speed < 0.4;
      car.model.mats.brake.emissiveIntensity = braking ? 1.5 : 0.5;
    }
  }
}
