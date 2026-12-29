// Looks for the page. Each has a scene in images/ and its own wall, trim and tint colors.
// `slogan` goes under the party name and `honor` renames Parent of the Month.
import { VERSION } from './version.js';

export const THEMES = {
  classroom: { name: 'Detention', wall: '#2A64A8', deep: '#1D4A80', trim: '#D93A2B', rule: '#CFE0F2', tint: '#EAF1F9',
    slogan: 'They know what they did', honor: 'Student of the Month' },
  fridge: { name: 'Fridgedad', wall: '#1E7468', deep: '#13544B', trim: '#F58A1F', rule: '#C9E6DE', tint: '#E8F5F1',
    slogan: 'Standing here with the door open since 9 pm', honor: 'Leftover of the Month' },
  den: { name: 'That ’70s Den', wall: '#7A4420', deep: '#54290D', trim: '#F0A030', rule: '#EBD7BC', tint: '#FBF1E3',
    slogan: 'Nobody touches the thermostat', honor: 'Grooviest of the Month' },
  cookout: { name: 'King of the Grill', wall: '#35752A', deep: '#24531C', trim: '#E8432F', rule: '#D2E6C6', tint: '#EEF6E8',
    slogan: 'It’s not burnt, it’s smoky', honor: 'Grill Master of the Month' },
  court: { name: 'Judge Moody', wall: '#6E1F2E', deep: '#4A111D', trim: '#D9A93F', rule: '#E9D3D4', tint: '#F8EEEE',
    slogan: 'The evidence is overwhelming', honor: 'Defendant of the Month' },
  drivethru: { name: 'Crackdonald’s', wall: '#B8140F', deep: '#7A0C09', trim: '#FFC72C', rule: '#F6DDB0', tint: '#FFF4D6',
    slogan: 'Over 99 billion excuses served', honor: 'Employee of the Month' },
  gameday: { name: 'Denver Groancos', wall: '#0A2343', deep: '#05152B', trim: '#FB4F14', rule: '#F6D5C4', tint: '#FDF0E9',
    slogan: 'Yelling at the ref since 1960', honor: 'MVP of the Month' },
  space: { name: 'Star Bores', wall: '#2B2460', deep: '#171140', trim: '#A98BF5', rule: '#D8D1F3', tint: '#EFECFB',
    slogan: 'A long story ago, in a minivan far, far away', honor: 'Space Cadet of the Month' },
  gas: { name: 'Cries Fuel Center', wall: '#9A3412', deep: '#6B220A', trim: '#2EC4B6', rule: '#F2D8CC', tint: '#FCF1EB',
    slogan: 'Saved $1.40, spent $6 getting here', honor: 'Fuel Points Champion of the Month' },
  fiesta: { name: 'Fiesta Siesta', wall: '#A3195B', deep: '#700F3D', trim: '#FFB81C', rule: '#F5D0E0', tint: '#FDEEF4',
    slogan: 'They said it wasn’t that spicy', honor: 'Piñata of the Month' },
  costcoma: { name: 'Costcoma', wall: '#3D4853', deep: '#283039', trim: '#E31837', rule: '#D9DEE3', tint: '#F1F3F5',
    slogan: 'We only came for eggs', honor: 'Bulk Buyer of the Month' },
  despot: { name: 'Home Despot', wall: '#B34700', deep: '#7A3000', trim: '#F5C07A', rule: '#F6DAC4', tint: '#FDF1E8',
    slogan: 'I don’t need the instructions', honor: 'Handyman of the Month' },
  airport: { name: 'Dad’s Airport', wall: '#0E5E6F', deep: '#083E4A', trim: '#FFD100', rule: '#C8E1E7', tint: '#E9F4F6',
    slogan: 'Boarding begins tomorrow', honor: 'Frequent Worrier of the Month' },
  casino: { name: 'Lost Wages', wall: '#0F5A36', deep: '#083A22', trim: '#E0B23C', rule: '#CBE3D6', tint: '#EBF5F0',
    slogan: 'Down $200, but the buffet was free', honor: 'High Roller of the Month' },
  jurassic: { name: 'Jurassic Parents', wall: '#33421F', deep: '#212C12', trim: '#E0402A', rule: '#DADFCB', tint: '#F3F5EC',
    slogan: 'Clever girl. Can’t open a PDF.', honor: 'Fossil of the Month' },
  weather: { name: 'The Weather Chanel', wall: '#46586B', deep: '#2E3C4B', trim: '#FFD84A', rule: '#D5DDE5', tint: '#EFF3F6',
    slogan: 'Smells like rain', honor: 'Meteorologist of the Month' },
  hospital: { name: 'Grey Hairs Anatomy', wall: '#0B6E69', deep: '#064844', trim: '#E5383B', rule: '#C6E6E3', tint: '#E9F6F5',
    slogan: 'It’s not contagious, says the one who gave it to everyone', honor: 'Patient Zero of the Month' },
  onecar: { name: 'Driving Miss Crazy', wall: '#4B4FA6', deep: '#33367A', trim: '#FFD23F', rule: '#D5D6F0', tint: '#EFEFFA',
    slogan: 'Who moved my seat?', honor: 'Backseat Driver of the Month' },
  dadmax: { name: 'Dad Max', wall: '#332E2C', deep: '#1D1A19', trim: '#FF8A1F', rule: '#E8DACB', tint: '#FAF3EC',
    slogan: 'Shots fired over a missed exit', honor: 'Road Warrior of the Month' },
};
// The version keeps a browser from showing an old picture after one is redrawn.
export const scenePic = (id, size = '') => `images/${id}${size}.webp?v=${VERSION}`;
let current;
export const themeNow = () => THEMES[current] || THEMES.classroom;
export function wear(id, sceneOn) {
  id = THEMES[id] ? id : 'classroom';
  const scene = document.getElementById('scene');
  scene.hidden = !sceneOn;
  if (sceneOn && scene.dataset.id !== id) { scene.dataset.id = id; scene.src = scenePic(id); }
  if (id === current) return;
  current = id;
  document.documentElement.dataset.theme = id;
  const t = THEMES[id], css = document.documentElement.style;
  for (const [k, v] of Object.entries({ wall: t.wall, 'wall-deep': t.deep, trim: t.trim, rule: t.rule, tint: t.tint })) css.setProperty(`--${k}`, v);
  document.querySelector('meta[name=theme-color]').content = t.wall;
}
export const pic = name => `<img class="pic" src="images/i-${name}.webp" alt="" width="46" height="46" decoding="sync">`;
