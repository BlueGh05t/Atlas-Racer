// The racers. All original characters; names are placeholders until
// they get renamed (or replaced with hand-drawn ones!).
// `look` describes how the 3D figure is built (see render/figures.js).
// `icon` is an emoji fallback (used by the 2D view).

export const CHARACTERS = [
  {
    id: 'sora', voicePitch: 1.0, name: 'Sora', blurb: 'Idol hunter with a glowing sword',
    color: '#ff4fa3', trim: '#ffe14f', icon: '🗡️',
    look: { kind: 'human', skin: '#f6d3b3', hair: '#2a1d3d', hairStyle: 'ponytail', outfit: '#ff4fa3', accent: '#ffe14f', prop: 'sword' },
  },
  {
    id: 'hana', voicePitch: 1.12, name: 'Hana', blurb: 'Idol hunter with a magic fan',
    color: '#9b5cff', trim: '#7ff5ff', icon: '🪭',
    look: { kind: 'human', skin: '#e9b48f', hair: '#c9a7ff', hairStyle: 'bob', outfit: '#9b5cff', accent: '#7ff5ff', prop: 'fan' },
  },
  {
    id: 'juno', voicePitch: 0.93, name: 'Juno', blurb: 'Idol hunter with a star bow',
    color: '#19c3b4', trim: '#fff36b', icon: '🏹',
    look: { kind: 'human', skin: '#c98b62', hair: '#121212', hairStyle: 'buns', outfit: '#19c3b4', accent: '#fff36b', prop: 'bow' },
  },
  {
    id: 'scarlet', voicePitch: 0.86, name: 'Scarlet', blurb: 'Mysterious thief in a red coat',
    color: '#e3262f', trim: '#2b2b2b', icon: '🕵️',
    look: { kind: 'human', skin: '#f1c7a5', hair: '#1c1c1c', hairStyle: 'bob', outfit: '#e3262f', accent: '#2b2b2b', prop: 'hat' },
  },
  {
    id: 'ember', voicePitch: 1.05, name: 'Ember', blurb: 'Rebel princess with red hair',
    color: '#ff7a1a', trim: '#2a1a5e', icon: '👑',
    look: { kind: 'human', skin: '#f8dcc4', hair: '#d8301c', hairStyle: 'curly', outfit: '#3a2a8e', accent: '#ffd23f', prop: 'crown' },
  },
  {
    id: 'mochi', voicePitch: 1.1, name: 'Mochi', blurb: 'Very fluffy cat',
    color: '#f6c8a8', trim: '#ffffff', icon: '🐱',
    look: { kind: 'cat', fur: '#fbe3cc', patch: '#f0a868', eyes: '#3a7bd5', collar: '#ff6fae', fluffy: true },
  },
  {
    id: 'pepper', voicePitch: 0.85, name: 'Pepper', blurb: 'Sleek black cat',
    color: '#3a3a4a', trim: '#ffd84f', icon: '🐈‍⬛',
    look: { kind: 'cat', fur: '#26262e', patch: '#26262e', eyes: '#ffd84f', collar: '#e3262f', fluffy: false },
  },
  // ---- designed by our young artist (original drawings in public/art/) ----
  {
    id: 'harold', voicePitch: 0.95, name: 'Harold', blurb: 'Funny Christmas tree who loves presents',
    color: '#d62828', trim: '#ffd23f', icon: '🎄', voice: 'tree', voiceGain: 1.9, drawing: 'art/harold.jpg',
    look: {
      kind: 'tree', green: '#2e9e4f', green2: '#24894a', trunk: '#7a4f2a',
      ornament: '#e3262f', ornament2: '#ffd23f', gift: '#e3262f', ribbon: '#ffd23f',
      portrait: { pos: [150, 84, 34], look: [-6, 64, -2] },
    },
  },
  {
    id: 'filomena', voicePitch: 1.18, name: 'Filomena', blurb: 'Sweet cat-girl who loves ice cream',
    color: '#ff9ccf', trim: '#6fe0c0', icon: '🍦', voice: 'catgirl', voiceGain: 1.9, drawing: 'art/filomena.jpg',
    look: {
      kind: 'human', skin: '#f6d3b3', hair: '#3a2723', hairStyle: 'long', outfit: '#ff9ccf', accent: '#6fe0c0',
      catEars: true, happyEyes: true, dress: true, gloves: '#6fe0c0', buckle: '#ffd23f',
      tail: '#b3a79c', tailStripe: '#6b5b52', wave: true, prop: 'icecream',
      portrait: { pos: [104, 66, 18], look: [-4, 47, -4] },
    },
  },
  {
    id: 'lucy', voicePitch: 1.14, name: 'Lucy', blurb: 'Fun girl who loves pretty, colorful dresses',
    color: '#a259ff', trim: '#ff7ac8', icon: '👗', voice: 'sparkle', voiceGain: 1.9, drawing: 'art/lucy.jpg',
    look: {
      kind: 'human', skin: '#f6d3b3', hair: '#3b2417', hairStyle: 'sidePony', flower: '#ff6fc0',
      outfit: '#9b4dff', accent: '#ff6fc0', dress: true, happyEyes: true,
      sparkles: ['#fff2a8', '#ffd1f0', '#ffffff', '#ff8fd8'], necklace: '#ffffff', bracelets: ['#ff6fc0', '#ffffff'],
      portrait: { pos: [100, 64, 30], look: [-6, 47, 0] },
    },
  },
  {
    id: 'sandy', voicePitch: 0.98, name: 'Sandy', blurb: 'Whimsical Christmas boy who loves elves',
    color: '#2e9e4f', trim: '#d62828', icon: '🎅', voice: 'jingle', voiceGain: 1.9, drawing: 'art/sandy.jpg',
    look: {
      kind: 'human', skin: '#f1c7a5', hair: '#4a2c1a', hairStyle: 'curlyFringe',
      outfit: '#2e9e4f', accent: '#ffffff', happyEyes: true, lashes: false,
      hat: { color: '#d62828', band: 'fur', pom: '#ffffff' }, star: '#ffd23f', belt: '#3b2a1a',
      portrait: { pos: [128, 84, 34], look: [-10, 60, 0] },
    },
  },
  {
    id: 'mia', voicePitch: 1.25, name: 'Mia', blurb: 'A real elf who is obsessed with Christmas',
    color: '#e3262f', trim: '#2e9e4f', icon: '🧝', voice: 'elf', voiceGain: 1.9, drawing: 'art/mia.jpg',
    look: {
      kind: 'human', skin: '#f8dcc4', hair: '#f2c94c', hairStyle: 'braids', bow: '#e3262f',
      outfit: '#2e9e4f', accent: '#ffffff', dress: true, hemBobbles: '#ffffff', happyEyes: true, elfEars: true,
      hat: { color: '#2e9e4f', band: 'bobbles', pom: '#ffffff' },
      portrait: { pos: [128, 84, 34], look: [-10, 60, 0] },
    },
  },
];

export const characterById = (id) => CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
