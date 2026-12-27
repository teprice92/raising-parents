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
