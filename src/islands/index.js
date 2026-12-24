import { ISLANDS } from '../content.js';
import * as home from './home.js';
import * as ascension from './ascension.js';
import * as hand from './hand.js';
import * as duck from './duck.js';
import * as disc from './disc.js';
import * as skills from './skills.js';
import * as experience from './experience.js';
import * as projects from './projects.js';
import * as contact from './contact.js';

const all = { home, ascension, hand, duck, disc, skills, experience, projects, contact };

/** The islands in the order of ISLANDS in content.js, which is the order down the page. */
export const BUILDERS = ISLANDS.map((d) => all[d.id]);
