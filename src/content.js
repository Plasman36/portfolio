// Every word on the site lives here. Edit this file to change copy, links or pacing.
// Facts come straight from the resume; nothing here is invented.

export const SITE = {
  name: 'Joshua Cai',
  role: 'Mechatronics Systems Engineering, Simon Fraser University',
  email: 'joshuacai2007@gmail.com',
  // The resume also lists a phone number. It is deliberately left off the public
  // site (scrapers harvest them). Put it here to show it in the contact block.
  phone: '',
  year: 2026,
};

/**
 * One entry per station on the line.
 *  len   - scroll length of the station in viewport heights (x100vh)
 *  beats - text shown while the station's local progress t is inside `at`
 *  pos   - where the block sits on desktop: l, r, bl, br, tl, tr (mobile stacks at the bottom)
 */
export const STATIONS = [
  {
    id: 'intake',
    nav: 'Intake',
    sign: 'INTAKE',
    len: 2.6,
    beats: [
      {
        kind: 'hero',
        at: [-1, 0.6],
        pos: 'bl',
        title: 'Joshua Cai',
        body: 'Mechatronics engineering student at SFU. I design, build and program robots, from drone ammunition feeders to a 22-DOF hand.',
      },
    ],
  },
  {
    id: 'tooling',
    nav: 'Toolkit',
    sign: 'TOOLING',
    len: 3.2,
    beats: [
      {
        kind: 'title',
        at: [0.08, 0.36],
        pos: 'l',
        title: 'Tooled up at Simon Fraser',
        meta: 'Mechatronics Systems Engineering, 2025 to present',
        body: 'An engineering degree that sits where mechanical, electrical and software meet. Currently holding a 3.64 GPA.',
      },
      {
        kind: 'list',
        at: [0.46, 0.7],
        pos: 'r',
        title: 'The toolkit',
        groups: [
          { label: 'Design', items: ['CAD', 'CAM', 'Programming', 'Rapid prototyping', 'Data analysis'] },
          {
            label: 'Technologies',
            items: ['SolidWorks', 'Fusion 360', 'AutoCAD', 'KiCad', 'C', 'C#', 'C++', 'Python', 'Arduino', 'Unity'],
          },
          { label: 'Fabrication', items: ['Shop tools', 'Basic CNC programming', 'FDM printing'] },
        ],
      },
    ],
  },
  {
    id: 'ascension',
    nav: 'Ascension Robotics',
    sign: 'ASCENSION',
    len: 6.4,
    beats: [
      {
        kind: 'title',
        at: [0.065, 0.215],
        pos: 'l',
        title: 'SFU Ascension Robotics',
        meta: 'Drone Ammunition Lead, 2025 to present',
        body: 'I lead the ammunition system on a 2 m by 2 m gunner drone: how it stores rounds and how it feeds them. I also designed the team\'s protective netting.',
      },
      {
        kind: 'stat',
        at: [0.265, 0.405],
        pos: 'r',
        stats: [
          { value: 6, label: 'hopper designs' },
          { value: 60, prefix: '>', suffix: '%', label: 'weight cut' },
        ],
        body: 'Six hopper iterations cut weight by over 60% while holding the same payload capacity.',
      },
      {
        kind: 'stat',
        at: [0.465, 0.615],
        pos: 'l',
        stats: [{ value: 120, label: 'balls per minute' }],
        body: 'I took ownership of indexer design and manufacturing in the final weeks before competition and delivered a reliable feed of 120 balls per minute. My automated anti-jam software detects and resolves feeding issues during operation.',
      },
      {
        kind: 'stat',
        at: [0.67, 0.795],
        pos: 'r',
        stats: [
          { value: 42, suffix: ' mm', label: 'projectiles' },
          { value: 80, suffix: ' km/h', prefix: '>', label: 'projectile speed' },
        ],
        body: 'Designed and installed tensioned netting that gives reliable protection against 42 mm projectiles fired from any angle.',
      },
      {
        kind: 'title',
        at: [0.82, 0.875],
        pos: 'br',
        small: true,
        title: 'Built, stripped, rebuilt',
        body: 'Oversaw mechanical and electrical integration of multiple subsystems, and assisted with full disassembly and reassembly of the drone on multiple occasions.',
      },
    ],
  },
  {
    id: 'treehouse',
    nav: 'Treehouse Toys',
    sign: 'TREEHOUSE',
    len: 2.4,
    beats: [
      {
        kind: 'title',
        at: [0.16, 0.625],
        pos: 'l',
        title: 'Treehouse Toys',
        meta: 'Retail, Surrey',
        body: 'Ran the store independently on solo shifts: day-to-day operations, a safe, organized and welcoming floor, and professional service when a situation got difficult.',
      },
    ],
  },
  {
    id: 'hand',
    nav: 'Robotic Hand',
    sign: 'HAND',
    len: 5.6,
    beats: [
      {
        kind: 'title',
        at: [0.07, 0.25],
        pos: 'l',
        title: '22-DOF robotic hand',
        meta: 'Personal project, 2025 to present',
        body: 'A tendon-driven hand with 22 degrees of freedom, built to move the way a human hand does.',
      },
      {
        kind: 'stat',
        at: [0.3, 0.475],
        pos: 'r',
        stats: [{ value: 22, label: 'degrees of freedom' }],
        body: 'Phalanges, joints and a compliant universal knuckle joint, rapid-prototyped through additive manufacturing in a range of materials.',
      },
      {
        kind: 'title',
        at: [0.525, 0.69],
        pos: 'l',
        small: true,
        title: 'Teensy 4.1, C++ firmware',
        body: 'The control system runs as C++ firmware on a Teensy 4.1 microcontroller, tuned with hardware-in-the-loop testing and direct proportional control.',
      },
      {
        kind: 'title',
        at: [0.735, 0.845],
        pos: 'r',
        small: true,
        title: 'Next: VR control',
        body: 'A VR control system is planned for intuitive, real-time control of the hand.',
        hint: 'Move the pointer to steer it. Click or tap to change the pose.',
      },
    ],
  },
  {
    id: 'duck',
    lateSign: true,
    nav: 'Duck Game AI',
    sign: 'SELF-PLAY',
    len: 4.4,
    beats: [
      {
        kind: 'title',
        at: [0.075, 0.28],
        pos: 'l',
        title: 'Duck Game AI',
        meta: 'Personal project, 2024 to 2025',
        body: 'Recreated the core movement and shooting mechanics of Duck Game in Unity, closely matching the original physics and gameplay systems.',
      },
      {
        kind: 'title',
        at: [0.365, 0.575],
        pos: 'r',
        small: true,
        title: 'Trained by playing itself',
        body: 'An agent trained with reinforcement learning and self-play, learning movement, combat and decision-making on its own.',
        hint: 'The two bots in the arena get sharper as training advances.',
      },
      {
        kind: 'title',
        at: [0.68, 0.805],
        pos: 'l',
        small: true,
        title: 'It beat the veterans',
        body: 'The final agent could compete with and defeat players who had played the game nearly every day for four years.',
      },
    ],
  },
  {
    id: 'shipping',
    nav: 'Contact',
    sign: 'SHIPPING',
    len: 2.6,
    beats: [
      {
        kind: 'contact',
        at: [0.3, 2],
        pos: 'l',
        title: 'Ready to ship',
        body: 'If you are building robots, I would like to help build them.',
      },
    ],
  },
];
