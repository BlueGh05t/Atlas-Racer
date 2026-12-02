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
];

export const characterById = (id) => CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
