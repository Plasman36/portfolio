import * as THREE from 'three';
import { clamp, win, noise1 } from '../core/utils.js';
import { LINE } from './hall.js';

/**
 * A fixed pool of lights (so shaders never recompile) that travels with the
 * camera: two shadow-casting key spots that alternate between stations, two
 * strip-light stand-ins, a cool rim, and a spark light for welding.
 */
export class Lights {
  constructor(scene, stations, tier) {
    this.stations = stations;

    this.hemi = new THREE.HemisphereLight(0x33445a, 0x0b0c0e, 0.55);
    scene.add(this.hemi);

    this.rim = new THREE.DirectionalLight(0x9fbcff, 0.55);
    scene.add(this.rim, this.rim.target);

    this.follow = [-1, 1].map((sx) => {
      const p = new THREE.PointLight(0xdfe9ff, 0, 38, 1.5);
      p.userData.sx = sx;
      scene.add(p);
      return p;
    });

    this.keys = [0, 1].map(() => {
      const s = new THREE.SpotLight(0xfff1e0, 0, 40, 0.6, 0.75, 1.5);
      s.castShadow = true;
      s.shadow.mapSize.set(tier.shadow, tier.shadow);
      s.shadow.bias = -0.0005;
      s.shadow.normalBias = 0.03;
      s.shadow.camera.near = 2;
      s.shadow.camera.far = 32;
      s.shadow.radius = 4;
      scene.add(s, s.target);
      return s;
    });

    this.spark = new THREE.PointLight(0xff8a3a, 0, 14, 1.8);
    scene.add(this.spark);
    this.sparkLevel = 0;
    this.rigs = stations.map((s) => s.light());
    this.power = 0;
  }

  /** Flash the weld light at a world position. level 0..1. */
  setSpark(pos, level) {
    if (pos) this.spark.position.copy(pos);
    this.sparkLevel = level;
  }

  update(u, camZ, powerZ, time, dt) {
    const n = this.stations.length;
    // key spots: station k uses spot k % 2 while the camera is anywhere near it
    for (let j = 0; j < 2; j++) {
      let best = -1;
      let bestW = 0;
      for (let k = j; k < n; k += 2) {
        const w = win(u - k, -0.42, 1.06, 0.14);
        if (w > bestW) {
          bestW = w;
          best = k;
        }
      }
      const spot = this.keys[j];
      if (best < 0) {
        spot.intensity = 0;
        spot.castShadow = false;
        continue;
      }
      const rig = this.rigs[best];
      const o = this.stations[best].origin;
      spot.position.set(rig.pos[0] + o.x, rig.pos[1] + o.y, rig.pos[2] + o.z);
      spot.target.position.set(rig.target[0] + o.x, rig.target[1] + o.y, rig.target[2] + o.z);
      spot.color.set(rig.color);
      spot.angle = rig.angle;
      const lit = this.stations[best].lit ?? 1;
      spot.intensity = rig.intensity * bestW * lit;
      spot.castShadow = true;
    }

    // stand-ins for the overhead strips, only where the bank is powered
    const powered = camZ - 10 > powerZ ? 1 : 0;
    this.power += (powered - this.power) * Math.min(1, dt * 3);
    for (const p of this.follow) {
      p.position.set(p.userData.sx * LINE.stripX, LINE.stripY - 0.6, camZ - 7);
      p.intensity = 130 * this.power;
    }
    this.hemi.intensity = 0.22 + 0.4 * this.power;

    this.rim.position.set(-9, 8, camZ - 26);
    this.rim.target.position.set(0, 1.5, camZ - 6);
    this.rim.intensity = 0.15 + 0.5 * this.power;

    const flick = 0.55 + 0.45 * noise1(time * 47) * noise1(time * 13 + 3);
    this.spark.intensity = this.sparkLevel * (60 + 160 * clamp(flick));
    this.sparkLevel *= Math.exp(-dt * 9);
  }
}
