// Badges, Parent of the Month, grounding history and the yearly recap.
// Everything here is worked out from the event log, so nothing extra is stored.
const DAY = 864e5;
const oldestFirst = events => [...events].sort((a, b) => a.at - b.at);
const isGive = e => e.type === 'star' || e.type === 'super';
const isTake = e => e.type === 'strike';
export const isSentence = e => e.type === 'reward' && e.value === 0;

// Each time the total dropped below zero, and whether they climbed back above it.
export function groundings(events) {
  let total = 0, down = null, comebacks = 0, dipped = false;
  const starts = [];
  for (const e of oldestFirst(events)) {
    total += e.value;
    if (total < 0 && down === null) { down = e.at; starts.push(e.at); dipped = true; }
    if (total >= 0) down = null;
    if (total > 0 && dipped) { comebacks++; dipped = false; }
  }
  return { starts, comebacks, since: down };
}

export const BADGES = [
  ['streak', '🔥', 'Hot Streak', 'Earned stars five times in a row'],
  ['offender', '🚨', 'Repeat Offender', 'Lost stars three times within a week'],
  ['comeback', '🪃', 'Comeback Kid', 'Went from grounded to good standing'],
  ['prize', '🏆', 'Prize Winner', 'Cashed in a full chart'],
  ['lawyer', '⚖️', 'Lawyered Up', 'Won an appeal'],
  ['super', '🚀', 'Overachiever', 'Received a super star'],
  ['halves', '🌗', 'Half Measures', 'Collected three half stars'],
  ['regular', '🪑', 'Detention Regular', 'Grounded three separate times'],
].map(([id, emoji, name, how]) => ({ id, emoji, name, how }));

export function badges(events) {
  const log = oldestFirst(events), takes = log.filter(isTake), { starts, comebacks } = groundings(events);
  let run = 0, best = 0;
  for (const e of log) { if (isGive(e)) best = Math.max(best, ++run); else if (isTake(e)) run = 0; }
  const earned = {
    streak: best >= 5,
    offender: takes.some((e, i) => takes[i + 2] && takes[i + 2].at - e.at <= 7 * DAY),
    comeback: comebacks > 0,
    prize: log.some(e => e.type === 'reward' && e.value < 0),
    lawyer: log.some(e => e.type === 'overturned'),
    super: log.some(e => e.type === 'super'),
    halves: log.filter(e => e.type === 'star' && (e.double ? e.value / 2 : e.value) === 0.5).length >= 3,
    regular: starts.length >= 3,
  };
  return BADGES.map(b => ({ ...b, earned: earned[b.id] }));
}

// Stars earned minus stars lost between two moments. Cashing in a reward doesn't count against anyone.
export function standings(boards, from, to) {
  const list = boards.map(b => {
    const log = b.events.filter(e => e.at >= from && e.at < to && (isGive(e) || isTake(e)));
    const earned = log.filter(isGive).reduce((n, e) => n + e.value, 0), lost = log.filter(isTake).reduce((n, e) => n - e.value, 0);
    return { board: b, log, earned, lost, net: earned - lost };
  }).sort((a, b) => b.net - a.net);
  const top = list[0]?.net;
  return { list, winners: top > 0 ? list.filter(x => x.net === top) : [] };
}
export const monthSpan = (back = 0, now = new Date()) => {
  const from = new Date(now.getFullYear(), now.getMonth() - back, 1), to = new Date(now.getFullYear(), now.getMonth() - back + 1, 1);
  return { from: +from, to: +to, name: from.toLocaleDateString(undefined, { month: 'long' }), year: from.getFullYear() };
};

// The recap comes out in December and stays up through January.
export function recapYear(now = new Date()) {
  return now.getMonth() === 11 ? now.getFullYear() : now.getMonth() === 0 ? now.getFullYear() - 1 : null;
}
export function recap(boards, year) {
  const from = +new Date(year, 0, 1), to = +new Date(year + 1, 0, 1);
  const { list, winners } = standings(boards, from, to);
  const all = list.flatMap(x => x.log.map(e => ({ ...e, who: x.board.name })));
  const told = all.filter(e => e.reason);
  const pick = (test, order) => told.filter(test).sort((a, b) => order * (b.value - a.value) || b.at - a.at)[0];
  const counts = {};
  told.filter(isTake).forEach(e => { const k = e.reason.toLowerCase(); (counts[k] ??= { n: 0, reason: e.reason }).n++; });
  const common = Object.values(counts).sort((a, b) => b.n - a.n)[0];
  return {
    year, winners, entries: all.length,
    earned: list.reduce((n, x) => n + x.earned, 0), lost: list.reduce((n, x) => n + x.lost, 0),
    grounded: boards.reduce((n, b) => n + groundings(b.events).starts.filter(t => t >= from && t < to).length, 0),
    best: pick(isGive, 1), worst: pick(isTake, -1), common: common?.n > 1 ? common : null,
  };
}

// Short label for the wheel, full sentence for the record.
export const SENTENCES = [
  ['Advice ban', 'Must ask before giving advice for 24 hours'],
  ['Thermostat', 'Hands off the thermostat until tomorrow'],
  ['Snack run', 'Owes everyone a snack run'],
  ['Story limit', 'One story tonight, two minutes max'],
  ['Emoji only', 'May only text in emoji until bedtime'],
  ['No DJ', 'The kids pick the music on the next drive'],
  ['Dishes', 'Dish duty tonight, no supervising'],
  ['Selfie class', 'Must send one selfie with their whole face in it'],
];

export const REACTIONS = { laugh: '😂', clap: '👏', heart: '❤️', shock: '😱', eyeroll: '🙄' };
