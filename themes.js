// Looks for the page. Each has a scene in images/ and its own wall, trim and tint colors.
export const THEMES = {
  classroom: { name: 'Classroom', wall: '#2A64A8', deep: '#1D4A80', trim: '#D93A2B', rule: '#CFE0F2', tint: '#EAF1F9' },
  fridge: { name: 'Fridge door', wall: '#1E7468', deep: '#13544B', trim: '#F58A1F', rule: '#C9E6DE', tint: '#E8F5F1' },
  den: { name: '1970s den', wall: '#7A4420', deep: '#54290D', trim: '#F0A030', rule: '#EBD7BC', tint: '#FBF1E3' },
  cookout: { name: 'Cookout', wall: '#35752A', deep: '#24531C', trim: '#E8432F', rule: '#D2E6C6', tint: '#EEF6E8' },
  court: { name: 'Family court', wall: '#6E1F2E', deep: '#4A111D', trim: '#D9A93F', rule: '#E9D3D4', tint: '#F8EEEE' },
  drivethru: { name: 'Crackdonald’s', wall: '#B3201A', deep: '#7C120E', trim: '#FFC72C', rule: '#F3D9C9', tint: '#FDF3E7' },
  gameday: { name: 'Broncos game day', wall: '#12305E', deep: '#0A1E3D', trim: '#FB4F14', rule: '#F6D5C4', tint: '#FDF0E9' },
  space: { name: 'Outer space', wall: '#2B2460', deep: '#171140', trim: '#A98BF5', rule: '#D8D1F3', tint: '#EFECFB' },
};
let current;
export const themeNow = () => THEMES[current] || THEMES.classroom;
export function wear(id, sceneOn) {
  id = THEMES[id] ? id : 'classroom';
  const scene = document.getElementById('scene');
  scene.hidden = !sceneOn;
  if (sceneOn && scene.dataset.id !== id) { scene.dataset.id = id; scene.src = `images/${id}.webp`; }
  if (id === current) return;
  current = id;
  const t = THEMES[id], css = document.documentElement.style;
  for (const [k, v] of Object.entries({ wall: t.wall, 'wall-deep': t.deep, trim: t.trim, rule: t.rule, tint: t.tint })) css.setProperty(`--${k}`, v);
  document.querySelector('meta[name=theme-color]').content = t.wall;
}
export const pic = name => `<img class="pic" src="images/i-${name}.webp" alt="" width="46" height="46" decoding="sync">`;
