// 物理与碰撞：2D OBB 分离轴检测、护栏约束、车辆撞击响应
import * as THREE from '../../vendor/three.module.js';

function axesOf(yaw) {
  return [
    { x: Math.cos(yaw), z: -Math.sin(yaw) }, // 车辆局部 X（右）
    { x: Math.sin(yaw), z: Math.cos(yaw) },  // 车辆局部 Z（前）
  ];
}

function projectBox(box, axis) {
  const right = { x: Math.cos(box.yaw), z: -Math.sin(box.yaw) };
  const fwd = { x: Math.sin(box.yaw), z: Math.cos(box.yaw) };
  const c = box.x * axis.x + box.z * axis.z;
  const r = Math.abs(right.x * axis.x + right.z * axis.z) * box.halfWidth
          + Math.abs(fwd.x * axis.x + fwd.z * axis.z) * box.halfLength;
  return { min: c - r, max: c + r };
}

/** 两个 2D OBB 的重叠检测，返回最小平移向量（从 b 指向 a） */
export function obbResolve(a, b) {
  const axes = [...axesOf(a.yaw), ...axesOf(b.yaw)];
  let minOverlap = Infinity;
  let mtvAxis = null;

  for (const axis of axes) {
    const pa = projectBox(a, axis);
    const pb = projectBox(b, axis);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      mtvAxis = axis;
    }
  }

  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const sign = (dx * mtvAxis.x + dz * mtvAxis.z) >= 0 ? 1 : -1;
  return { overlap: minOverlap, nx: mtvAxis.x * sign, nz: mtvAxis.z * sign };
}

/** 护栏约束：把车辆推回路内，返回是否发生接触 */
export function resolveGuardrail(player, road) {
  const proj = road.project(player.pos, player.roadIndex);
  player.roadIndex = proj.index;

  const limit = road.guardOffset - 0.2 - player.halfWidth;
  const lat = proj.lat;
  if (Math.abs(lat) <= limit) return null;

  const side = Math.sign(lat) || 1;
  const correction = lat - side * limit;
  const sm = proj.sample;
  player.pos.x -= sm.right.x * correction;
  player.pos.z -= sm.right.z * correction;

  return {
    side,
    lat,
    yaw: sm.yaw,
    depth: Math.abs(correction),
  };
}

/** 玩家与 AI 车辆的碰撞 */
export function resolveTrafficCollisions(player, cars) {
  let result = null;

  for (const car of cars) {
    const dx = car.group.position.x - player.pos.x;
    const dz = car.group.position.z - player.pos.z;
    if (dx * dx + dz * dz > 64) continue;

    const mtv = obbResolve(
      {
        x: player.pos.x, z: player.pos.z, yaw: player.yaw,
        halfLength: player.halfLength, halfWidth: player.halfWidth,
      },
      {
        x: car.group.position.x, z: car.group.position.z, yaw: car.yaw,
        halfLength: car.halfLength, halfWidth: car.halfWidth,
      },
    );
    if (!mtv) continue;

    player.pos.x += mtv.nx * (mtv.overlap + 0.02);
    player.pos.z += mtv.nz * (mtv.overlap + 0.02);

    const relSpeed = player.speed - car.speed;
    if (!result || Math.abs(relSpeed) > Math.abs(result.relSpeed)) {
      result = { car, relSpeed, overlap: mtv.overlap };
    }
  }

  return result;
}

export class PhysicsSystem {
  constructor(road) {
    this.road = road;
  }

  /** 执行一帧碰撞解算，返回撞击事件数组 */
  resolve(player, trafficCars, dt = 1 / 60) {
    const events = [];

    const vehicleHit = resolveTrafficCollisions(player, trafficCars);
    if (vehicleHit) {
      const impact = Math.abs(vehicleHit.relSpeed);
      const fresh = player.impactCooldown <= 0;
      if (fresh && impact > 2.2) {
        const damage = Math.min(34, 4 + impact * 0.95);
        player.applyDamage(damage);
        player.speed *= 0.5;
        vehicleHit.car.speed = Math.max(3, vehicleHit.car.speed * 0.8);
        player.shake = Math.max(player.shake, 0.85 + Math.min(0.5, impact * 0.012));
        events.push({ type: 'vehicle', damage, impact });
      } else if (fresh && impact > 0.4) {
        player.speed *= 0.85;
      }
    }

    const rail = resolveGuardrail(player, this.road);
    if (rail) {
      const angle = Math.abs(Math.sin(player.yaw - rail.yaw));
      const impact = angle * Math.abs(player.speed);
      const fresh = player.impactCooldown <= 0 && impact > 2.2;
      if (fresh) {
        const damage = Math.min(12, 1.4 + impact * 0.5);
        player.applyDamage(damage);
        events.push({ type: 'guardrail', damage, impact });
      }
      // 护栏摩擦：持续减速，而不是每步按比例衰减
      const decel = 11 * dt;
      if (Math.abs(player.speed) <= decel) player.speed = 0;
      else player.speed -= Math.sign(player.speed) * decel;
      player.shake = Math.max(player.shake, Math.min(0.6, impact * 0.05));
    }

    return events;
  }
}

export { THREE };
