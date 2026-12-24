// Every word on the site lives here. Edit this file to change copy, links, skills or photos.

export const SITE = {
  name: 'Joshua Cai',
  role: ['Mechatronics', 'Engineering Student'],
  school: 'Simon Fraser University',
  degree: 'Mechatronics Systems Engineering, undergraduate',
  dates: '2025 to present',
  gpa: '3.64 GPA',
  email: 'joshuacai2007@gmail.com',
  github: 'https://github.com/Plasman36',
  // Set this to a file in /public (for example './resume.pdf') to make "View resume" open
  // that file instead of the page built from the text below.
  resumeFile: '',
};

/**
 * Photos in the carousel on the first island. They are pictures of the site's own models for now.
 * To use a real photo, put it in /public/gallery and point src at it. It is cropped to 4:3.
 */
export const GALLERY = [
  { src: './gallery/drone.webp', caption: 'Gunner drone' },
  { src: './gallery/hand.webp', caption: 'Bionic hand' },
  { src: './gallery/arena.webp', caption: 'Duck Game AI' },
  { src: './gallery/printer.webp', caption: '5-axis printer' },
  { src: './gallery/jig.webp', caption: 'Jig' },
];

/**
 * Skill rows on the farm. level is how many of the 10 plots have grown.
 * These are starting guesses: set them to whatever feels right.
 */
export const SKILLS = [
  {
    label: 'Design',
    items: [
      { name: 'CAD', level: 9 },
      { name: 'Rapid prototyping', level: 9 },
      { name: 'CAM', level: 6 },
      { name: 'Data analysis', level: 6 },
      { name: 'Programming', level: 8 },
    ],
  },
  {
    label: 'Software',
    items: [
      { name: 'SolidWorks', level: 9 },
      { name: 'Fusion 360', level: 8 },
      { name: 'AutoCAD', level: 6 },
      { name: 'KiCad', level: 6 },
      { name: 'Unity', level: 7 },
    ],
  },
  {
    label: 'Code',
    items: [
      { name: 'C++', level: 8 },
      { name: 'C', level: 7 },
      { name: 'C#', level: 7 },
      { name: 'Python', level: 7 },
      { name: 'Arduino', level: 8 },
    ],
  },
  {
    label: 'Fabrication',
    items: [
      { name: 'FDM printing', level: 9 },
      { name: 'Shop tools', level: 8 },
      { name: 'Waterjetting', level: 6 },
      { name: 'Basic CNC', level: 5 },
    ],
  },
];

/**
 * One entry per island, in scroll order. Move an entry to move its island.
 *  title  the 3D sign (each string is a line)
 *  parts  the tabs in the text panel (on Experience: the cards, each with a `fact`); each one is
 *         linked to a model on the island
 */
export const ISLANDS = [
  {
    id: 'home',
    nav: 'Home',
    creature: 'Crab',
    heading: 'About me',
    body: 'I am a Mechatronics Systems Engineering student at Simon Fraser University. I design, build and program electromechanical systems.',
  },
  {
    id: 'disc',
    nav: 'DISC Alloys',
    creature: 'Ember',
    title: ['DISC Alloys'],
    heading: 'Hardware for a UBC startup',
    meta: 'Part-time position',
    parts: [
      { tab: 'Cooling', body: "Worked on the cooling systems of the company's 5-axis printer." },
      { tab: 'Table', body: 'Built a load-bearing table from waterjet-cut parts to hold multiple air compressors.' },
      { tab: 'Jig', body: 'Made a jig that holds together at high temperatures and is easy to operate in welding gloves.' },
      { tab: 'Tester', body: 'Working on a 3-point tensile tester, currently in development.' },
    ],
  },
  {
    id: 'hand',
    nav: 'Bionic Hand',
    creature: 'Hopping hand',
    title: ['Bionic', 'Hand'],
    heading: '22-DOF robotic hand',
    meta: 'Personal project, 2025 to present',
    parts: [
      {
        tab: 'Tendons',
        stat: '22',
        unit: 'degrees of freedom',
        body: 'Designed tendon-driven fingers that replicate the movement of a human hand.',
      },
      {
        tab: 'Joints',
        body: 'Prototyped phalanges, joints and a compliant universal knuckle in a variety of materials using additive manufacturing.',
      },
      {
        tab: 'Firmware',
        body: 'Wrote C++ firmware for a Teensy 4.1 microcontroller, tuned through hardware-in-the-loop testing with direct proportional control.',
      },
      {
        tab: 'VR',
        body: 'Next planned stage: a virtual reality system for intuitive, real-time control of the hand.',
      },
    ],
  },
  {
    id: 'duck',
    nav: 'Duck Game AI',
    creature: 'Duck',
    title: ['Duck', 'Game AI'],
    heading: 'Self-taught game AI',
    meta: 'Personal project, 2024 to 2025',
    parts: [
      {
        tab: 'Remake',
        body: 'Recreated the core movement and shooting of Duck Game in Unity, closely matching the original physics and gameplay systems.',
      },
      {
        tab: 'Training',
        body: 'Trained an agent through reinforcement learning and self-play. It learned movement, combat and decision-making on its own.',
      },
      {
        tab: 'Result',
        body: 'The final agent competes with, and beats, players who had played the game almost every day for four years.',
      },
    ],
  },
  {
    id: 'ascension',
    nav: 'Ascension Robotics',
    creature: 'Mini drone',
    title: ['Ascension', 'Robotics'],
    heading: 'Drone Ammunition Lead',
    meta: 'SFU Ascension Robotics, 2025 to present',
    parts: [
      {
        tab: 'Hopper',
        stat: '>60%',
        unit: 'lighter',
        body: 'Developed six hopper designs to store and feed the ammunition of a gunner drone, cutting weight by over 60% with the same payload.',
      },
      {
        tab: 'Indexer',
        stat: '120',
        unit: 'balls per minute',
        body: 'Took ownership of the indexer in the final weeks before competition. It feeds consistently, and anti-jam software detects and clears faults automatically.',
      },
      {
        tab: 'Netting',
        stat: '42 mm',
        unit: 'projectiles',
        body: 'Designed and installed a tensioned net that protects the drone from projectiles fired at over 80 km/h, from any angle.',
      },
      {
        tab: 'Assembly',
        stat: '2 m',
        unit: 'square drone',
        body: 'Oversaw the mechanical and electrical integration of multiple subsystems, and supported repeated full teardowns and rebuilds of the drone.',
      },
    ],
  },
  {
    id: 'experience',
    nav: 'Experience',
    creature: 'Frog',
    title: ['Experience'],
    heading: 'Experience',
    parts: [
      {
        tab: 'Rexall',
        fact: '90 hours in retail',
        body: 'Completed 90 hours of retail floor work, including stocking shelves and facing products.',
      },
      {
        tab: 'Taekwondo',
        fact: 'Silver and bronze in poomsae',
        body: 'Learned and taught World Taekwondo approved poomsae techniques. Won silver and bronze over two years of competing.',
      },
      {
        tab: 'Treehouse Toys',
        fact: 'Solo shifts of up to 6 hours',
        body: 'Ran the shop without supervision, handling customer service, restocking, security and cleaning.',
      },
      {
        tab: 'Design team',
        fact: 'SFU Ascension Robotics, since 2025',
        body: 'Drone Ammunition Lead, responsible for the hopper, indexer, protective netting and system integration.',
        go: 'ascension',
      },
    ],
  },
  {
    // Every part is a raft in the harbour. To add a project, add an entry: the rafts make room.
    //  sign   the name on the raft, if the full one is too long for it
    //  scene  the model on the raft, one of those in islands/scenes.js (without one it is a crate)
    //  link   optional, a button that opens the project
    id: 'projects',
    nav: 'Projects',
    creature: 'Turtle',
    title: ['More', 'projects'],
    rafts: true,
    parts: [
      {
        tab: 'Magnetic Sword Holster',
        sign: 'Sword holster',
        meta: 'Hardware project',
        body: 'A holster that holds a sword in place with magnets.',
        scene: 'holster',
      },
      {
        tab: 'Grocery List Compiler',
        sign: 'Grocery list',
        meta: 'Hackathon project',
        body: 'Pulls items from websites and compiles them into one grocery list.',
        scene: 'grocery',
      },
      {
        tab: 'Lockinator',
        meta: 'Hackathon project',
        body: 'A focus device that uses TENS units. When your attention drifts, it shocks your arm into slapping you back to work.',
        scene: 'lockinator',
      },
      {
        tab: 'AI Calorie Tracker',
        sign: 'Calorie tracker',
        meta: 'Hackathon project',
        body: 'Tracks calories by looking at your food with AI vision.',
        scene: 'calories',
      },
      {
        tab: 'You, Again?',
        meta: 'GMTK Game Jam 2025, team of three',
        stat: 'Top 15%',
        unit: 'for enjoyment',
        body: 'A 2D puzzle platformer where every death leaves a clone that repeats your moves. The jam had 9,512 entries.',
        link: { text: 'Play on itch.io', href: 'https://plasman3050.itch.io/you-again' },
        scene: 'again',
      },
      {
        tab: 'Gradient Descent',
        meta: 'GMTK Game Jam 2026, team of five',
        stat: 'Top 2%',
        unit: 'for audio',
        body: 'A roguelike deckbuilder based on the card game Speed. It also placed in the top 4% for enjoyment, out of over 10,000 entries.',
        link: { text: 'Play on itch.io', href: 'https://plasman3050.itch.io/gradient-descent' },
        scene: 'gradient',
      },
    ],
  },
  {
    id: 'skills',
    nav: 'Skills',
    creature: 'Bee',
    title: ['Skills'],
    heading: 'Skills',
    skills: true,
  },
  {
    id: 'contact',
    nav: 'Contact',
    creature: 'Penguin',
    title: ['Contact me'],
    heading: 'Contact me',
    body: 'Get in touch about projects and opportunities.',
    contact: true,
  },
];
