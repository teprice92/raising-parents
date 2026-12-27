// The foil star, its five foil colours, and the parent faces that go on it.
const INK = '#16294A';

export const FOILS = {
  gold:   ['#FFD84A', '#F5B70A', '#D99400'],
  red:    ['#FF7A66', '#E2402F', '#B52A1E'],
  blue:   ['#7DB9FF', '#3E86E0', '#2561B0'],
  green:  ['#7FDB8B', '#35A853', '#22803B'],
  silver: ['#F2F5F9', '#C6D0DC', '#9BA8B8'],
};

const pts = [];
for (let i = 0; i < 10; i++) {
  const r = i % 2 ? 25 : 43, a = (i * 36 - 90) * Math.PI / 180;
  pts.push([50 + r * Math.cos(a), 53 + r * Math.sin(a)].map(n => +n.toFixed(1)));
}
const outline = pts.map(p => p.join(',')).join(' ');

// Embossed foil: each point of the star has a lit side and a shaded side.
function star(foil) {
  const [hi, mid, lo] = FOILS[foil] || FOILS.gold;
  const facets = pts.map((p, i) => {
    const q = pts[(i + 1) % 10];
    return `<path d="M50 53L${p}L${q}Z" fill="${i % 2 ? hi : mid}"/>`;
  }).join('');
  return `<polygon points="${outline}" fill="${mid}" stroke="${lo}" stroke-width="11" stroke-linejoin="round"/>
    <polygon points="${outline}" fill="${mid}" stroke="${mid}" stroke-width="6" stroke-linejoin="round"/>${facets}`;
}

const line = `fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"`;
const dots = y => `<circle cx="41" cy="${y}" r="3.4" fill="${INK}"/><circle cx="59" cy="${y}" r="3.4" fill="${INK}"/>`;
const arcs = y => `<path d="M36 ${y + 2}q5-6 10 0M54 ${y + 2}q5-6 10 0" ${line}/>`;
const worried = y => `<path d="M34.500 ${y - 6}l8-4M65.500 ${y - 6}l-8-4" ${line}/>`;
const drop = (x, y) => `<path d="M${x} ${y}c5 6 4 11 0 11s-5-5 0-11z" fill="#6EC1FF" stroke="${INK}" stroke-width="1.500"/>`;

// Moods, saddest first: awful, sad, meh, happy, joy.
const low = m => m === 'awful' || m === 'sad';
const eyes = (m, y = 48) => m === 'joy' ? arcs(y) : dots(y) + (low(m) ? worried(y) : '');
const tears = (m, y = 52) => m === 'awful' ? drop(35, y) + drop(65, y) : '';
const mouth = (m, y = 60, color = INK, fill = '#8E1F3F') => {
  const pen = `stroke="${color}" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"`;
  return {
    awful: `<path d="M42 ${y + 7}q8-13 16 0q-8-3-16 0z" fill="${fill}" ${pen}/>`,
    sad: `<path d="M42 ${y + 5}q8-7 16 0" fill="none" ${pen}/>`,
    meh: `<path d="M43 ${y + 2}h14" fill="none" ${pen}/>`,
    happy: `<path d="M42 ${y}q8 7 16 0" fill="none" ${pen}/>`,
    joy: `<path d="M40 ${y - 1}h20q-2 10-10 10t-10-10z" fill="${fill}" ${pen}/>`,
  }[m];
};

const PARTS = {
  specs: m => `${m === 'joy' ? arcs(44) : dots(45.5)}${low(m) ? worried(45) : `<path d="M36 38.500q5-3 9 0M55 37q5-4 9-1" ${line}/>`}
    <g fill="#fff" fill-opacity=".85" stroke="${INK}" stroke-width="2.800"><rect x="31.500" y="50" width="16" height="10.500" rx="5"/><rect x="52.500" y="50" width="16" height="10.500" rx="5"/></g>
    <path d="M47.500 54q2.500-2 5 0M31.500 53l-6-3M68.500 53l6-3" ${line}/>${m === 'meh' ? `<path d="M45 67.500h9q2 0 3-2" ${line}/>` : mouth(m, 65)}${tears(m, 60)}`,
  mustache: m => `${eyes(m, 47)}${mouth(m, 66)}<path d="M50 56c-4-4-10-2-12 2-1 2-3 3-5 2 2 6 13 7 17 1 4 6 15 5 17-1-2 1-4 0-5-2-2-4-8-6-12-2z" fill="${INK}"/>${tears(m, 50)}`,
  curlers: m => `${eyes(m)}${mouth(m)}${tears(m)}<g fill="#FF9EC4" stroke="${INK}" stroke-width="2.400"><rect x="28" y="24" width="15" height="10" rx="4" transform="rotate(-24 35 29)"/><rect x="42.500" y="15" width="15" height="10" rx="4"/><rect x="57" y="24" width="15" height="10" rx="4" transform="rotate(24 65 29)"/></g>`,
  cap: m => `${eyes(m, 50)}${mouth(m, 61)}${tears(m, 54)}<path d="M31 35c0-13 8-20 19-20s19 7 19 20z" fill="#2561B0" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/><path d="M29 35h50q3 0 1 3-3 3-10 3H31q-4 0-2-6z" fill="#16429A" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/>`,
  shades: m => `${low(m) ? worried(46) : ''}<path d="M30 43h40v4q-1 10-10 10-8 0-9-9h-2q-1 9-9 9-9 0-10-10z" fill="${INK}"/><path d="M35 46l5 6M56 46l5 6" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/>${mouth(m, 63)}${tears(m, 57)}`,
  beard: m => `${eyes(m, 46)}<path d="M31 53q4 6 11 3 8-3 16 0 7 3 11-3 1 13-6 18-6 5-13 5t-13-5q-7-5-6-18z" fill="#8A5A34" stroke="${INK}" stroke-width="2.400" stroke-linejoin="round"/>${mouth(m, 63, '#fff')}${tears(m, 49)}`,
  sunhat: m => `${eyes(m, 50)}<path d="M36 48l-3-2M64 48l3-2" ${line}/>${m === 'happy' ? `<path d="M43 60q7 8 14 0z" fill="#D93A2B" stroke="${INK}" stroke-width="2.400" stroke-linejoin="round"/>` : mouth(m, 61, INK, '#D93A2B')}${tears(m, 54)}<path d="M33 32c1-13 7-20 17-20s16 7 17 20z" fill="#F6E3B0" stroke="${INK}" stroke-width="2.600"/><path d="M33 32l1.500-7h31L67 32z" fill="#E2559A" stroke="${INK}" stroke-width="2.200"/><ellipse cx="50" cy="34" rx="33" ry="6" fill="#F6E3B0" stroke="${INK}" stroke-width="2.600"/>`,
  // The glass empties as the mood drops.
  wine: m => `${m === 'happy' ? arcs(47) : eyes(m, 47)}${mouth(m, 59)}<ellipse cx="34" cy="56" rx="4" ry="2.500" fill="#FF7A8A" opacity=".8"/><ellipse cx="65" cy="56" rx="4" ry="2.500" fill="#FF7A8A" opacity=".8"/>${tears(m, 51)}
    <g transform="rotate(10 82 62)" stroke="${INK}" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"><path d="M72 40h20q2 20-10 21-12-1-10-21z" fill="#fff"/>${low(m) ? (m === 'sad' ? '<path d="M75 55h14q-2 4.500-7 4.500t-7-4.500z" fill="#8E1F3F" stroke="none"/>' : '') : `<path d="M73 ${m === 'joy' ? 44 : 48}h18q-1 ${m === 'joy' ? 15 : 11}-9 ${m === 'joy' ? 15.5 : 11.5}-8-.5-9-${m === 'joy' ? 15.5 : 11.5}z" fill="#8E1F3F" stroke="none"/>`}<path d="M72 40h20q2 20-10 21-12-1-10-21zM82 61v18M74 80h16" fill="none"/></g>`,
  plain: m => `${eyes(m)}${mouth(m)}${tears(m)}`,
};
// Measured against the chart's goal, so small charts get the full range too.
export const moodFor = (score, goal) =>
  score <= -goal / 2 ? 'awful' : score < 0 ? 'sad' : score < goal * .3 ? 'meh' : score < goal ? 'happy' : 'joy';
export const FACES = {
  specs: 'Over the glasses', mustache: 'Mustache', curlers: 'Curlers', cap: 'Bowler hat',
  shades: 'Shades', beard: 'Beard', sunhat: 'Sun hat', wine: 'Wine glass', plain: 'Classic',
};

const crownPath = 'M35 13l-4-19 11 8 8-13 8 13 11-8-4 19z';
const CROWN = `<path d="${crownPath}" fill="#FFC928" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><circle cx="50" cy="7" r="2.6" fill="#D93A2B"/>`;
const edge = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
// Holiday hats sit on the top point, where the crown goes.
const HATS = {
  santa: `<path d="M34 11Q38-14 58-15q12 1 14 13-9-5-10 0l4 13z" fill="#D93A2B" ${edge}/><rect x="30" y="8" width="40" height="8" rx="4" fill="#fff" ${edge}/><circle cx="73" cy="1" r="5" fill="#fff" ${edge}/>`,
  party: `<path d="M50-16L64 13q-14 5-28 0z" fill="#7DB9FF" ${edge}/><path d="M45-5l12 5M41 3l19 8" stroke="#D93A2B" stroke-width="3.4" stroke-linecap="round"/><circle cx="50" cy="-15" r="4.5" fill="#FFC928" ${edge}/>`,
  bunny: `<path d="M44 13Q30-8 37-16q9 0 11 28zM56 13Q70-8 63-16q-9 0-11 28z" fill="#fff" ${edge}/><path d="M44 6Q37-6 39-11M56 6Q63-6 61-11" stroke="#FF9EC4" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  witch: `<path d="M38 10L49-17l12 27z" fill="#4B3A78" ${edge}/><path d="M39 7l1.500-4h19l2 4z" fill="#F58A1F"/><ellipse cx="50" cy="11" rx="24" ry="4.500" fill="#4B3A78" ${edge}/>`,
};
let clips = 0;
// With a photo, the picture sits in the star and a small star in the corner keeps the mood.
const portrait = (foil, mood, photo) => { const id = `ph${++clips}`; return `${star(foil)}<clipPath id="${id}"><circle cx="50" cy="53" r="31"/></clipPath>
  <image href="${photo}" x="19" y="22" width="62" height="62" clip-path="url(#${id})"/><circle cx="50" cy="53" r="31" fill="none" stroke="${INK}" stroke-width="2.6"/><g transform="translate(66 64) scale(.36)">${star(foil)}${PARTS.plain(mood)}</g>`; };
export const mascot = (face, foil, mood = face === 'specs' ? 'meh' : 'happy', crown = false, photo = '') =>
  `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">${photo ? portrait(foil, mood, photo) : star(foil) + (PARTS[face] || PARTS.plain)(mood)}${crown === true ? CROWN : HATS[crown] || ''}</svg>`;

export const mascotFile = (...look) =>
  mascot(...look).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" ').replace('0 0 100 100', '-10 -21 120 120');

// Shared shapes, defined once and stamped with <use>.
export const SPRITES = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <symbol id="s-star" viewBox="0 0 100 100">${star('gold')}</symbol>
  <symbol id="s-slot" viewBox="0 0 100 100"><polygon points="${outline}" fill="#EAF1F9" stroke="#B4C8DE" stroke-width="3" stroke-dasharray="6 5" stroke-linejoin="round"/></symbol>
  <clipPath id="half"><path d="M0 0h50v100H0z"/></clipPath>
  <symbol id="s-half" viewBox="0 0 100 100"><polygon points="${outline}" fill="#EAF1F9" stroke="#B4C8DE" stroke-width="3" stroke-dasharray="6 5" stroke-linejoin="round"/><g clip-path="url(#half)">${star('gold')}</g></symbol>
  <symbol id="s-gone" viewBox="0 0 100 100"><polygon points="${outline}" fill="#EAF1F9" stroke="#7389A8" stroke-width="5" stroke-linejoin="round"/><path d="M33 55h34" stroke="#C92A1C" stroke-width="13" stroke-linecap="round"/></symbol>
  <symbol id="s-crown" viewBox="26 -16 48 34"><path d="${crownPath}" fill="#FFC928" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></symbol>
  <symbol id="s-gavel" viewBox="0 0 100 100"><path d="M46 48L82 84" stroke="#8A5A34" stroke-width="13" stroke-linecap="round"/><rect x="16" y="22" width="48" height="28" rx="5" fill="#B0743F" stroke="${INK}" stroke-width="5" transform="rotate(-45 40 36)"/><path d="M12 88h38" stroke="${INK}" stroke-width="9" stroke-linecap="round"/></symbol>
  <symbol id="s-gift" viewBox="0 0 100 100"><path d="M18 46h64v38H18z" fill="#35A853"/><path d="M12 30h76v18H12z" fill="#22803B"/><path d="M43 30h14v54H43z" fill="#FFD84A"/><path d="M50 30C38 6 20 14 30 28zM50 30C62 6 80 14 70 28z" fill="none" stroke="#D99400" stroke-width="7" stroke-linejoin="round"/></symbol>
</defs></svg>`;
export const icon = name => `<svg class="ic" aria-hidden="true"><use href="#s-${name}"/></svg>`;
