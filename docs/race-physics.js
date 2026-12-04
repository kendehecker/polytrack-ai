(function expose(root) {
  'use strict';
  const count = 384;
  const halfRoad = 5.8;
  const points = [];
  let length = 0;
  for (let i = 0; i <= count; i++) {
    const angle = i / count * 2 * Math.PI;
    const x = 66 * Math.sin(angle) + 12 * Math.sin(2 * angle);
    const z = 50 * (1 - Math.cos(angle)) + 9 * Math.sin(3 * angle);
    if (i) length += Math.hypot(x - points[i - 1].x, z - points[i - 1].z);
    points.push({x, z, s: length});
  }
  const wrap = s => ((s % length) + length) % length;
  function section(s) {
    const target = wrap(s);
    let lo = 0, hi = count;
    while (hi - lo > 1) {
      const mid = (hi + lo) >> 1;
      if (points[mid].s <= target) lo = mid;
      else hi = mid;
    }
    const a = points[lo], b = points[hi];
    const u = (target - a.s) / (b.s - a.s);
    const angle = Math.atan2(b.x - a.x, b.z - a.z);
    return {x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, angle};
  }
  const turn = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const fresh = () => ({s:0, offset:0, heading:0, speed:0});
  function advance(car, steer, throttle, brake, dt) {
    const onRoad = Math.abs(car.offset) < halfRoad;
    const resistance = (onRoad ? .14 : .58) * car.speed;
    car.speed = clamp(car.speed + (throttle * 15 - brake * 24 - resistance) * dt, 0, 44);
    const before = section(car.s).angle;
    const move = Math.max(0, Math.cos(car.heading)) * car.speed * dt;
    car.s += move;
    car.offset = clamp(car.offset + Math.sin(car.heading) * car.speed * dt, -17, 17);
    const curvature = turn(section(car.s).angle - before);
    car.heading = clamp(car.heading + steer * car.speed * .097 * dt - curvature, -1.28, 1.28);
  }
  function pilot(car, weights) {
    const current = section(car.s).angle;
    const future = section(car.s + 4 + car.speed * .34).angle;
    const target = clamp(weights.speed - weights.corner * Math.abs(turn(future - current)), 12, 44);
    const bend = turn(section(car.s + 3).angle - current);
    return {
      steer: clamp(weights.feed * bend - weights.heading * car.heading - weights.center * car.offset, -1, 1),
      throttle: clamp((target - car.speed) * .8, 0, 1),
      brake: clamp((car.speed - target) * .32, 0, 1)
    };
  }
  function position(car) {
    const point = section(car.s);
    return {x: point.x + car.offset * Math.cos(point.angle), z: point.z - car.offset * Math.sin(point.angle),
      angle: point.angle + car.heading};
  }
  root.RacePhysics = {length, halfRoad, points, section, fresh, advance, pilot, position};
  if (typeof module !== 'undefined') module.exports = root.RacePhysics;
})(globalThis);
