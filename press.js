// The Gazette, trading cards, holidays and predictions: wording and rules, no drawing.
import { choose } from './play.js';
import { groundings } from './fun.js';

const day = (y, m, d) => new Date(y, m, d);
const stamp = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = (now = new Date()) => stamp(now);
export const readDay = s => { const [y, m, d] = s.split('-').map(Number); return day(y, m - 1, d); };

function easter(y) { // Gregorian computus
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return day(y, Math.floor(n / 31) - 1, n % 31 + 1);
}
// Which hat the stars wear today, if any.
export function holidayHat(now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  if ((m === 11 && d >= 27) || (m === 0 && d <= 2)) return 'party';
  if (m === 11) return 'santa';
  if (m === 9 && d >= 24) return 'witch';
  const until = Math.round((easter(y) - day(y, m, d)) / 864e5);
  return until >= 0 && until <= 7 ? 'bunny' : null;
}

const nth = (y, m, weekday, n) => day(y, m, 1 + (weekday - day(y, m, 1).getDay() + 7) % 7 + (n - 1) * 7);
export function nextHolidays(now = new Date()) {
  const from = day(now.getFullYear(), now.getMonth(), now.getDate());
  return [now.getFullYear(), now.getFullYear() + 1].flatMap(y => [['New Year’s Day', day(y, 0, 1)], ['Mother’s Day', nth(y, 4, 0, 2)], ['Father’s Day', nth(y, 5, 0, 3)], ['Thanksgiving', nth(y, 10, 4, 4)], ['Christmas', day(y, 11, 25)]])
    .filter(([, d]) => d >= from).sort((a, b) => a[1] - b[1]).slice(0, 4).map(([name, d]) => ({ name, date: stamp(d) }));
}

const plain = r => r.trim().replace(/[.!]+$/, '');
export function gazette(boards, party, now = new Date()) {
  const week = boards.flatMap(b => b.events.filter(e => e.at > now - 7 * 864e5 && ['star', 'super', 'strike'].includes(e.type)).map(e => ({ ...e, who: b.name, board: b.id })));
  const told = week.filter(e => e.reason && !/^(Bounty|Apology accepted): /.test(e.reason));
  const worst = told.filter(e => e.value < 0).sort((a, b) => a.value - b.value || b.at - a.at)[0];
  const best = told.filter(e => e.value > 0).sort((a, b) => b.value - a.value || b.at - a.at)[0];
  const lead = worst || best, other = lead === worst ? best : null, seed = today(now), on = e => new Date(e.at).toLocaleDateString(undefined, { weekday: 'long' });
  const grounded = boards.filter(b => b.score < 0).map(b => b.name);
  return {
    photo: lead?.board || boards[0]?.id,
    words: {
      masthead: `The ${party.replace(/^the\s+/i, '')} Gazette`,
      headline: worst ? choose([`“${plain(worst.reason)}”: ${worst.who} shows no remorse`, `“${plain(worst.reason)}”: ${worst.who} declines to comment`, `“${plain(worst.reason)}”: Family demands answers from ${worst.who}`], worst.id)
        : best ? `“${plain(best.reason)}”: ${best.who} stuns household` : 'Nothing happens; parents suspiciously well behaved',
      caption: lead ? `${lead.who}, seen here ${worst ? 'pretending not to hear the question' : 'being extremely normal about it'}.` : 'File photo. It has been a quiet week.',
      story: worst ? `Trouble struck on ${on(worst)} when ${worst.who} lost stars before several witnesses. ${choose(['“I would do it again,” the suspect is believed to have said.', 'The suspect has asked everyone to drop it.', 'The suspect blames the phone.'], worst.id + 's')} A panel made up entirely of their own children is reviewing the case and is not impressed.`
        : best ? `There was cheering on ${on(best)} as ${best.who} earned stars fair and square. Experts call the behavior “encouraging” and warn that it may not last.` : 'Reporters waited all week by the thermostat. Nobody touched it. The investigation continues.',
      second: other ? `In better news, ${other.who} does something right` : grounded.length ? `Still grounded: ${grounded.join(', ')}` : 'Remote found under usual person',
      story2: other ? `“${plain(other.reason)},” read the official record, to gasps. A follow-up performance has been requested.` : grounded.length ? 'Visiting hours are limited. Snacks may be left at the door.' : 'It was there the whole time. An apology is not expected.',
      weather: choose(['68° indoors, and it had better stay that way.', 'Drafty, according to one person.', 'Sweater advisory, issued by a parent.', 'Clear, with a chance of unsolicited advice.'], seed),
      ads: choose(['FOR SALE: Treadmill. Used once. Excellent coat rack.', 'LOST: Reading glasses. Check head.', 'FREE: Forty plastic containers, no lids.', 'WANTED: Someone to explain the printer again.'], seed + 'a'),
    },
  };
}

const STATS = ['Napping', 'Texting', 'Volume', 'Storytelling', 'Thrift', 'Directions', 'Puns', 'Punctuality', 'Leftovers', 'Tech support', 'Parking', 'Eavesdropping'];
const NICKS = ['Guardian of the Thermostat', 'Keeper of the Coupons', 'The Early Arriver', 'Champion of the Recliner', 'The Loud Whisperer', 'Finder of Parking'];
const POWERS = ['Second Helping: You may not leave the table hungry.', 'Resting My Eyes: Falls asleep, but wakes if you change the channel.', 'Long Goodbye: Adds 45 minutes to any departure.', 'I Know a Guy: Solves any problem with a phone call.', 'Selective Hearing: Blocks one request per turn.', 'Hold the Flashlight: Opponent does it wrong.'];
export function cardWords(id) {
  const labels = [...STATS].map(s => [s, choose([...Array(997).keys()], id + s)]).sort((a, b) => a[1] - b[1]).slice(0, 4).map(x => x[0]);
  const words = { nick: choose(NICKS, id), power: choose(POWERS, id + 'p') };
  labels.forEach((l, i) => { words[`l${i}`] = l; words[`v${i}`] = String(5 + choose([...Array(95).keys()], id + l + 'v')); });
  return words;
}

// Each grounding closes a round. Your last guess made during that round is the one that counts.
export function predictionScores(boards, guesses) {
  const rounds = boards.flatMap(b => groundings(b.events).starts.map(at => ({ at, board: b.id }))).sort((a, b) => a.at - b.at);
  const from = rounds.at(-1)?.at || 0;
  const people = Object.entries(guesses || {}).map(([uid, list]) => {
    const mine = Object.values(list || {}).sort((a, b) => a.at - b.at);
    const right = rounds.filter((r, i) => mine.filter(g => g.at < r.at && g.at >= (rounds[i - 1]?.at || 0)).at(-1)?.board === r.board).length;
    return { uid, right, now: mine.filter(g => g.at >= from).at(-1)?.board };
  });
  return { people, rounds: rounds.length };
}
