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
  { src: './gallery/jig.webp', caption: 'Welding jig' },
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
      { name: 'Basic CNC', level: 5 },
    ],
  },
];

/**
 * One entry per island, in scroll order.
 *  title  the 3D sign (each string is a line)
 *  parts  the tabs in the text panel; each one is linked to a model on the island
 */
export const ISLANDS = [
  {
    id: 'home',
    nav: 'Home',
    creature: 'Crab',
    heading: 'About me',
    body: "I study Mechatronics Systems Engineering at Simon Fraser University. I design, build and program machines that move.",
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
        body: 'Six hopper designs for storing and feeding the ammunition of a gunner drone. The weight came down by over 60% and the payload stayed the same.',
      },
      {
        tab: 'Indexer',
        stat: '120',
        unit: 'balls per minute',
        body: 'I took ownership of the indexer in the final weeks before competition. It feeds consistently, and anti-jam software detects and clears feeding issues by itself.',
      },
      {
        tab: 'Netting',
        stat: '42 mm',
        unit: 'projectiles',
        body: 'A tensioned net I designed and installed. It gives reliable protection from projectiles fired at over 80 km/h, from any angle.',
      },
      {
        tab: 'Assembly',
        stat: '2 m',
        unit: 'square drone',
        body: 'I oversaw mechanical and electrical integration of multiple subsystems, and helped take the whole drone apart and rebuild it on multiple occasions.',
      },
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
        body: 'Tendon-driven fingers, built to replicate the way a human hand moves.',
      },
      {
        tab: 'Joints',
        body: 'Phalanges, joints and a compliant universal knuckle, rapidly prototyped with additive manufacturing in a variety of materials.',
      },
      {
        tab: 'Firmware',
        body: 'C++ firmware on a Teensy 4.1 microcontroller, tuned with hardware-in-the-loop testing and direct proportional control.',
      },
      {
        tab: 'VR control',
        body: 'Planned next: a VR control system for intuitive, real-time control of the hand.',
      },
    ],
  },
  {
    id: 'duck',
    nav: 'Duck Game AI',
    creature: 'Duck',
    title: ['Duck', 'Game AI'],
    heading: 'An AI that learned by playing itself',
    meta: 'Personal project, 2024 to 2025',
    parts: [
      {
        tab: 'Remake',
        body: "I recreated Duck Game's core movement and shooting in Unity, closely replicating the original physics and gameplay systems.",
      },
      {
        tab: 'Training',
        body: 'An agent trained with reinforcement learning and self-play. It learned movement, combat and decision-making on its own.',
      },
      {
        tab: 'Result',
        body: 'The final agent competes with, and beats, players who had played the game nearly every day for four years.',
      },
    ],
  },
  {
    id: 'disc',
    nav: 'DISC Alloys',
    creature: 'Ember',
    title: ['DISC Alloys'],
    heading: 'Hardware for a UBC startup',
    meta: 'Part-time',
    parts: [
      { tab: 'Cooling', body: 'Cooling systems for their 5-axis printer.' },
      { tab: 'Table', body: 'A load-bearing table, cut by waterjet, that holds multiple air compressors.' },
      { tab: 'Jig', body: 'A jig that holds itself together at high temperatures and is easy to use in welding gloves.' },
      { tab: 'Tester', body: 'A 3-point tensile tester. Currently in the works.' },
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
    id: 'experience',
    nav: 'Experience',
    creature: 'Frog',
    title: ['Experience'],
    heading: 'Experience',
    parts: [
      { tab: 'Rexall', body: 'Details coming soon.' },
      { tab: 'Taekwondo', body: 'Details coming soon.' },
      {
        tab: 'Design team',
        body: 'Drone Ammunition Lead at SFU Ascension Robotics since 2025: hoppers, indexer, protective netting and integration.',
        go: 'ascension',
      },
    ],
  },
  {
    id: 'contact',
    nav: 'Contact',
    creature: 'Penguin',
    title: ['Contact me'],
    heading: 'Contact me',
    body: 'Building something that moves? Say hello.',
    contact: true,
  },
];
