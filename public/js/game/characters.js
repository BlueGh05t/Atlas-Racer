// The racers. All original characters; names are placeholders until
// they get renamed (or replaced with hand-drawn ones!).
// `icon` is an emoji for now; later this can point to a drawing.

export const CHARACTERS = [
  { id: 'sora',    name: 'Sora',    blurb: 'Idol hunter with a glowing sword', color: '#ff4fa3', trim: '#ffe14f', icon: '🗡️' },
  { id: 'hana',    name: 'Hana',    blurb: 'Idol hunter with a magic fan',     color: '#9b5cff', trim: '#7ff5ff', icon: '🪭' },
  { id: 'juno',    name: 'Juno',    blurb: 'Idol hunter with a star bow',      color: '#19c3b4', trim: '#fff36b', icon: '🏹' },
  { id: 'scarlet', name: 'Scarlet', blurb: 'Mysterious thief in a red coat',   color: '#e3262f', trim: '#2b2b2b', icon: '🕵️' },
  { id: 'ember',   name: 'Ember',   blurb: 'Rebel princess with red hair',     color: '#ff7a1a', trim: '#2a1a5e', icon: '👑' },
  { id: 'mochi',   name: 'Mochi',   blurb: 'Very fluffy cat',                  color: '#f6c8a8', trim: '#ffffff', icon: '🐱' },
  { id: 'pepper',  name: 'Pepper',  blurb: 'Sleek black cat',                  color: '#3a3a4a', trim: '#ffd84f', icon: '🐈‍⬛' },
];

export const characterById = (id) => CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
