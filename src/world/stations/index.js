import * as THREE from 'three';
import { Station } from '../station.js';
import { Intake } from './intake.js';
import { Tooling } from './tooling.js';
import { Ascension } from './ascension.js';
import { Treehouse } from './treehouse.js';
import { Hand } from './hand.js';
import { SelfPlay } from './selfplay.js';
import { Shipping } from './shipping.js';

/** Stand-in used while a station is still being modelled. */
class Greybox extends Station {
  constructor(ctx, index) {
    super(ctx, index);
    this.buildDeck();
    const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), ctx.mats.white);
    m.position.set(0, 2, 0);
    m.castShadow = true;
    m.receiveShadow = true;
    this.subject.add(m);
    this.box = m;
  }
  update(t, dt, time) {
    this.box.rotation.y = t * 4 + time * 0.2;
  }
}

export const STATION_CLASSES = [Intake, Tooling, Ascension, Treehouse, Hand, SelfPlay, Shipping];
export { Greybox };
