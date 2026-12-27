// Jokes and games: horoscopes, excuses, bingo squares and the head-to-head numbers.
import { badges, groundings } from './fun.js';

const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h ^ h >>> 15) >>> 0; };
export const choose = (list, seed) => list[hash(seed) % list.length];
const any = list => list[Math.floor(Math.random() * list.length)];

const SIGNS = ['the Recliner', 'the Thermostat', 'the Leftover', 'the Long Voicemail', 'the Reading Glasses', 'the Unread Email', 'the Coupon', 'the Junk Drawer'];
const FORTUNES = [
  'You will tell a story everyone has heard. Resist.',
  'A lost pair of glasses is on your head.',
  'Someone will ask for help with a phone. It will be you.',
  'Great wisdom awaits you in the group chat. Read it before replying.',
  'You will feel a draft. There is no draft.',
  'A nap approaches. You will claim you were resting your eyes.',
  'Today is a good day to not print something.',
  'You will be right about the traffic. Let it go unmentioned.',
  'Your camera is pointed at the ceiling. Trust the stars on this.',
  'A bargain will tempt you. You already own three.',
  'An app wants to update. Let it.',
  'You will open the fridge for ideas. It has not changed.',
  'Someone younger is about to drive. Breathe.',
  'A password will escape you. It is the dog’s name.',
  'The remote is under you.',
  'You will say “I’m not tired” and be asleep within minutes.',
  'Advice is forming within you. Wait to be asked.',
  'Your ringtone will be heard by all. Consider vibrate.',
  'You will leave early to beat the rush. You will be 50 minutes early.',
  'A child will visit. Leftovers will be forced upon them.',
  'You will call one child by every other child’s name, then the pet’s.',
  'Unexpected praise is coming, if you use the group chat correctly.',
  'That link is not real. Do not click that link.',
  'You will find a very good parking spot and speak of it all day.',
];
// The same for everyone on a given day, and different for each parent.
export const horoscope = (id, now = new Date()) => ({
  sign: choose(SIGNS, id),
  text: choose(FORTUNES, `${id}/${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`),
});

const OPENERS = ['With respect,', 'For the record,', 'In my defense,', 'Let me finish.', 'As I told your mother,', 'Ask anyone.'];
const EXCUSES = ['the fish was already warm when I got here', 'the phone did that by itself', 'I was testing you', 'the font was too small', 'it was like that when I sat down',
  'I thought it was a different Tuesday', 'my glasses were in the other room', 'the doctor told me to', 'nobody showed me the button', 'we did it that way for years and you turned out fine'];
const CLOSERS = ['I rest my case.', 'I would do it again.', 'You will understand when you have kids.', 'Also, I raised you.', 'Anyway, have you eaten?', 'I have nothing further.'];
export const excuse = () => {
  const open = any(OPENERS), body = any(EXCUSES);
  return `${open} ${open.endsWith('.') ? body[0].toUpperCase() + body.slice(1) : body}. ${any(CLOSERS)}`;
};

const HIDEOUTS = ['the thermostat', 'the good scissors', 'a hardware store', 'the recliner', 'an all-you-can-eat buffet', 'the garage, reorganizing it', 'the clearance aisle', 'someone else’s plate'];
export const hideout = id => choose(HIDEOUTS, id);

const SQUARES = ['Said “back in my day”', 'Fell asleep during the movie', 'Asked who that actor is', 'Called someone the wrong name', 'Touched the thermostat', 'Answered on speaker in public',
  'Offered food to someone full', 'Mentioned the traffic', 'Typed with one finger', 'Lost the remote', 'Told that story again', 'Asked for the Wi-Fi password', 'Took a blurry photo', 'Commented on gas prices',
  'Said “we have that at home”', 'Turned off a light someone was using', 'Refused to use the GPS', 'Read a sign out loud', 'Forwarded something fake', 'Said “I’m not lost”', 'Made the couch noise standing up',
  'Asked when you’re visiting', 'Kept a plastic container', 'Laughed at their own joke', 'Gave unrequested advice', 'Shouted into the phone'];
const shuffle = deck => {
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return deck;
};
// Squares an owner wrote themselves stay in play when a new card is dealt.
export const newSquares = (old = []) => {
  const own = [...new Set(old)].filter(s => !SQUARES.includes(s));
  return shuffle([...own, ...shuffle([...SQUARES])].slice(0, 16));
};
const LINES = [0, 1, 2, 3].flatMap(i => [[0, 1, 2, 3].map(j => i * 4 + j), [0, 1, 2, 3].map(j => j * 4 + i)]).concat([[0, 5, 10, 15], [3, 6, 9, 12]]);
export const bingoLines = card => LINES.filter(l => l.every(i => card?.marks?.[i]));

// Rows for the head-to-head: [label, value, does a bigger number win?]
export function tape(b) {
  const log = [...b.events].sort((x, y) => x.at - y.at), takes = log.filter(e => e.type === 'strike');
  const gives = log.filter(e => e.type === 'star' || e.type === 'super');
  let run = 0, best = 0;
  for (const e of log) { if (gives.includes(e)) best = Math.max(best, ++run); else if (takes.includes(e)) run = 0; }
  const week = takes.reduce((worst, e) => Math.max(worst, takes.filter(x => x.at >= e.at && x.at - e.at <= 7 * 864e5).reduce((n, x) => n - x.value, 0)), 0);
  return [
    ['Current total', b.score, true],
    ['Stars earned, all time', gives.reduce((n, e) => n + e.value, 0), true],
    ['Stars lost, all time', takes.reduce((n, e) => n - e.value, 0), false],
    ['Longest good streak', best, true],
    ['Most lost in a week', week, false],
    ['Times grounded', groundings(b.events).starts.length, false],
    ['Appeals won', log.filter(e => e.type === 'overturned').length, true],
    ['Badges', badges(b.events).filter(x => x.earned).length, true],
  ];
}
