import { openStore } from './store.js';
import { mascot, mascotFile, moodFor, icon, FACES, FOILS, SPRITES } from './art.js';
import { badges, groundings, standings, monthSpan, recap, recapYear, isSentence, SENTENCES, REACTIONS } from './fun.js';
import { horoscope, excuse, hideout, newSquares, bingoLines, tape } from './play.js';
import { today, readDay, holidayHat, nextHolidays, gazette, cardWords, predictionScores } from './press.js';
import { THEMES, themeNow, wear, pic, scenePic } from './themes.js';
import { play } from './sound.js';
import { VERSION, UPDATED } from './version.js';

const $ = (sel, el = document) => el.querySelector(sel);
const app = $('#app'), dlg = $('#dlg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plural = (n, word) => `${fmt(n)} ${word}${n && Math.abs(n) <= 1 ? '' : 's'}`;
const DAY = 864e5;

const IDEAS = {
  star: ['Texted back in under an hour', 'Asked before giving advice', 'Used the self-checkout unassisted', 'Did not mention the thermostat', 'Sent leftovers home', 'Updated their own phone'],
  strike: ['Replied "K."', 'FaceTimed from the forehead up', 'Printed out an email', 'Volume on full in public', 'Reheated fish', 'Shared it without checking if it was real', 'Told that story again'],
  appeal: ['I was asleep in that chair, not snoring', 'It was on sale', 'I raised you', 'Nobody told me that was a rule'],
};
IDEAS.super = IDEAS.star;
IDEAS.lessHalf = IDEAS.less3 = IDEAS.strike;
IDEAS.half = ['Meant well', 'Apologized, then explained why they were right', 'Asked before visiting, from the driveway', 'Gave advice, but it was good advice', 'Almost got the kids’ names in order'];
// Removals are stored as type 'strike', the name the database rules know them by.
const KINDS = {
  star: { label: 'Gold star', pick: 'Gold star', value: 1, art: 'star' },
  half: { label: 'Half star', pick: 'Half star', value: 0.5, art: 'half', type: 'star' },
  super: { label: 'Super star', pick: 'Super star', value: 3, art: 'star' },
  strike: { label: 'Star removed', pick: 'One star', value: -1, art: 'gone' },
  lessHalf: { label: 'Half star removed', pick: 'Half a star', value: -0.5, art: 'gone', type: 'strike' },
  less3: { label: 'Three stars removed', pick: 'Three stars', value: -3, art: 'gone', type: 'strike' },
  overturned: { label: 'Given back on appeal', value: 0, art: 'gone' },
  sentence: { label: 'Sentence', value: 0, art: 'gavel', type: 'reward' }, // a 'reward' worth 0, so the rules accept it
  reward: { label: 'Reward handed over', art: 'gift' },
};
const kindOf = e => Object.entries(KINDS).find(([id, k]) => (k.type || id) === e.type && k.value === (e.double ? e.value / 2 : e.value))?.[1] || KINDS[e.type] || KINDS.star;
// 1.5 -> 1½, -0.5 -> −½
const fmt = n => { const a = Math.abs(n), w = Math.floor(a); return (n < 0 ? '−' : '') + (w || a === w ? w : '') + (a > w ? '½' : ''); };

// ---- What this browser remembers ----
const MEM = 'raising-parents:me';
const me = { name: '', parties: {}, ...JSON.parse(localStorage.getItem(MEM) || '{}') };
const saveMe = () => localStorage.setItem(MEM, JSON.stringify(me));

// No 0/O or 1/I, so keys and codes survive being read aloud over the phone.
const pick = (alphabet, n) => {
  let out = '';
  while (out.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n * 2)))
    if (b < 256 - 256 % alphabet.length && out.length < n) out += alphabet[b % alphabet.length];
  return out;
};
const newId = () => pick('abcdefghjkmnpqrstuvwxyz23456789', 10);
const newKey = () => 'STAR-' + pick('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 16).match(/.{4}/g).join('-');
const partyLink = pid => `${location.origin}${location.pathname}#/p/${pid}`;

// An owner link is the party link plus the key. The key sits after the #, which browsers never send to a
// server, and it's moved out of the address as soon as the link opens so it can't be copied or bookmarked by accident.
const INVITE = 'raising-parents:invite';
const ownerLink = pid => `${partyLink(pid)}?owner=${me.parties[pid].key}`;
const readKey = text => 'STAR-' + ((/[?&]owner=([\w-]+)/i.exec(text)?.[1] || text).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^STAR/, '').match(/.{1,4}/g) || []).join('-');
const invitation = pid => { const i = JSON.parse(sessionStorage.getItem(INVITE) || 'null'); return i?.pid === pid ? i.key : null; };
const dropInvitation = () => sessionStorage.removeItem(INVITE);

// The address on iPhones carries your name (#/p/code?name=Sam) for the home screen icon to save.
// Only the installed app reads it: a link copied out of Safari must not sign someone in as you.
const installed = navigator.standalone === true;
function tagAddress() {
  const [path, query] = location.hash.split('?');
  const name = S.members[store.uid]?.name || me.name;
  const want = window.isIOS && !installed && name ? path + '?name=' + encodeURIComponent(name) : path;
  if (query !== undefined || want !== path) if (location.hash !== want) history.replaceState(null, '', want);
}
function readAddress() {
  const [path, query] = location.hash.split('?');
  const name = new URLSearchParams(query).get('name')?.trim().slice(0, 24);
  if (installed && name && !me.name) { me.name = name; saveMe(); }
  const pid = path.split('/')[2];
  if (pid && new URLSearchParams(query).get('owner')) {
    const key = readKey(location.hash);
    if (me.parties[pid]?.key === key) { dropInvitation(); toast('You’re already an owner here'); }
    else sessionStorage.setItem(INVITE, JSON.stringify({ pid, key }));
    history.replaceState(null, '', path);
  }
  return path.split('/');
}

// ---- Live state for the party on screen ----
let store, stops = [], stopInbox = () => {};
let S = {};
const isOwner = () => S.owner;
const rows = obj => Object.entries(obj || {}).map(([id, v]) => ({ id, ...v }));

// Photos arrive as text. Turning each into a blob address once keeps the page light.
const photoUrls = new Map();
function photoOf(bid) {
  const data = S.photos?.[bid];
  if (typeof data !== 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data)) return '';
  if (!photoUrls.has(data)) photoUrls.set(data, URL.createObjectURL(new Blob([Uint8Array.from(atob(data.slice(23)), c => c.charCodeAt(0))], { type: 'image/jpeg' })));
  return photoUrls.get(data);
}
function boardStats(bid) {
  const board = S.party.boards[bid];
  const events = rows(S.party.events).filter(e => e.board === bid).sort((a, b) => b.at - a.at);
  const score = events.reduce((n, e) => n + e.value, 0);
  // Titles and moods follow each chart's own goal, so a 5-star chart can reach the top too.
  const part = score / board.goal;
  const title = score < 0 ? 'Grounded'
    : !events.length ? 'New student'
    : score === 0 ? 'Back to square one'
    : part < .5 ? 'Showing promise'
    : part < 1 ? 'A pleasure to have in class'
    : part < 2 ? 'Teacher’s pet' : 'Fridge material';
  const { since } = groundings(events);
  const sentence = since !== null && events.find(e => isSentence(e) && e.at >= since);
  return { ...board, id: bid, photo: photoOf(bid), events, score, title, sentence, mood: moodFor(score, board.goal) };
}

// ---- Routing ----
async function route() {
  stops.forEach(f => f()); stops = []; stopInbox(); stopInbox = () => {};
  if (dlg.open) dlg.close();
  const [, p, pid, view, id] = readAddress(), bid = view === 'b' ? id : undefined;
  scrollTo(0, 0);
  if (p !== 'p' || !/^[a-z0-9]{10}$/.test(pid || '')) { S = {}; return renderHome(); }
  const mine = S = { pid, bid, view, owner: false, party: undefined, members: {}, inbox: {}, reactions: null, guesses: null, photos: null };
  app.innerHTML = '<p class="loading">Finding the party…</p>';
  setTimeout(() => {
    if (S === mine && S.party === undefined && $('.loading')) $('.loading').textContent = 'Still looking. Check your internet connection.';
  }, 8000);
  const fail = () => { if (S === mine) app.innerHTML = '<p class="loading">This party would not open. Reload to try again.</p>'; };
  stops.push(store.watch(`parties/${pid}`, v => onParty(v), fail));
  stops.push(store.watch(`members/${pid}`, v => { S.members = v || {}; render(); }));
  // Refused until the newest database rules are published; the app just hides reactions then.
  stops.push(store.watch(`reactions/${pid}`, v => { S.reactions = v || {}; render(); }, () => {}));
  stops.push(store.watch(`photos/${pid}`, v => { S.photos = v || {}; render(); }, () => {}));
  stops.push(store.watch(`predictions/${pid}`, v => { S.guesses = v || {}; render(); }, () => {}));
  const key = me.parties[pid]?.key;
  if (key) {
    try { await claim(pid, key); } catch {
      if (S !== mine) return;
      delete me.parties[pid].key; saveMe();
      toast('The owner key for this party was changed. Enter the new one to keep giving stars.');
    }
  }
  if (S === mine) watchInbox();
}

async function claim(pid, key) {
  await store.set(`admins/${pid}/${store.uid}`, key);
  if (S.pid === pid) { S.owner = true; render(); }
}

function watchInbox() {
  stopInbox();
  const path = `inbox/${S.pid}` + (S.owner ? '' : `/${store.uid}`), whole = S.owner;
  stopInbox = store.watch(path, v => { S.inbox = whole ? v || {} : { [store.uid]: v || {} }; render(); });
}

function onParty(party) {
  const before = S.party;
  S.party = party;
  S.fresh = {};
  if (party) {
    me.parties[S.pid] = { ...me.parties[S.pid], name: party.meta.name }; saveMe();
    if (before) for (const [id, e] of Object.entries(party.events || {}))
      if (!before.events?.[id] && e.value > 0) S.fresh[e.board] = (S.fresh[e.board] || 0) + e.value;
  }
  render();
  if (before && party) {
    // Only things that just happened, not old entries coming back through Undo.
    const latest = rows(party.events).filter(e => !before.events?.[e.id] && e.at > Date.now() - 20000).sort((a, b) => b.at - a.at)[0];
    if (latest && !me.mute) play(isSentence(latest) ? 'gavel' : { half: 'half', star: 'star', super: 'super', strike: 'strike', reward: 'reward' }[kindOf(latest) === KINDS.half ? 'half' : latest.type]);
  }
  for (const bid of Object.keys(S.fresh)) {
    const b = party.boards?.[bid] && boardStats(bid);
    if (b && b.score >= b.goal && b.score - S.fresh[bid] < b.goal) burst(document.getElementById(`c-${bid}`));
  }
  S.fresh = {};
  if (before && S.view === 'bingo' && bingoLines(party?.bingo).length > bingoLines(before.bingo).length) burst($('#card'));
}

// ---- Screens ----
function paint(html, title) {
  const id = document.activeElement?.id;
  app.innerHTML = html;
  if (id && app.contains(document.getElementById(id))) document.getElementById(id).focus({ preventScroll: true });
  document.title = title ? `${title} · Raising Parents` : 'Raising Parents';
}
const practiceNote = () => store.shared ? '' :
  '<p class="notice"><strong>Practice mode.</strong> Boards are saved in this browser only, so share links won’t work for anyone else yet. The README covers turning on sharing.</p>';

function renderHome() {
  wear(me.theme, true);
  const list = Object.entries(me.parties);
  paint(`${practiceNote()}
  <header class="hero"><div><h1>Raising Parents</h1><p>Gold star charts for the people who raised you. They’re doing their best.</p></div></header>
  <div class="home">
    <section class="paper"><h2>Start a party</h2>
      <form data-form="create" class="stack">
        <div><label for="pname">Party name</label><input id="pname" name="party" maxlength="40" required placeholder="The Henderson Household"></div>
        <div><label for="yname">Your name</label><input id="yname" name="name" maxlength="24" required value="${esc(me.name)}" autocomplete="given-name"></div>
        <p class="err" role="alert"></p><button class="gold">Start the party</button>
      </form></section>
    <section class="paper stack">
      ${list.length ? `<div><h2>Your parties</h2><ul class="mine">${list.map(([id, p]) =>
        `<li><a href="#/p/${esc(id)}">${esc(p.name || 'Unnamed party')}<span>${p.key ? 'Owner' : 'Guest'}</span></a></li>`).join('')}</ul></div>` : ''}
      <form data-form="join" class="stack"><h2>Join a party</h2>
        <div><label for="code">Party link or code</label><input id="code" name="code" required autocapitalize="none" autocomplete="off" spellcheck="false"></div>
        <p class="err" role="alert"></p><button>Go to party</button>
      </form></section>
  </div><footer class="foot"><button class="link" id="b-theme" data-act="theme">Change theme</button></footer>`);
}

function render() {
  if (!S.pid || S.party === undefined) return;
  tagAddress();
  if (S.party === null) {
    wear(me.theme, false);
    return paint(`<section class="paper empty">${mascot('shades', 'silver')}<h2>No party here</h2>
      <p>The link may be missing a letter, or the owner ended the party.</p><p><a class="btn" href="#/" style="margin-top:16px">Back to start</a></p></section>`, 'No party here');
  }
  const { meta } = S.party, boards = Object.keys(S.party.boards || {});
  if (S.bid && !S.party.boards?.[S.bid]) { location.hash = `#/p/${S.pid}`; return; }
  if (!S.owner && invitation(S.pid)) return welcome();
  const joined = S.members[store.uid], inside = S.bid || S.view === 'bingo';
  wear(me.theme || S.party.theme, !inside);
  const people = rows(S.members).sort((a, b) => a.at - b.at);
  const header = `${practiceNote()}<header class="top">
    <a class="crumb" href="${inside ? `#/p/${S.pid}` : '#/'}">← ${inside ? esc(meta.name) : 'All parties'}</a>
    ${inside ? '' : `<h1>${esc(meta.name)}</h1><p class="slogan">${themeNow().slogan}</p>
    <div class="row">${S.owner ? '<span class="badge">Owner</span>' : ''}
      ${S.owner ? '' : '<button class="gold" id="b-key" data-act="unlock">Become an owner</button>'}<button id="b-share" data-act="share">Invite people</button>
      ${S.owner ? '<button id="b-add" data-act="add">Add a parent</button><button id="b-set" data-act="settings">Settings</button>' : ''}</div>
    ${people.length ? `<p class="party-people">At the party: ${people.map(p => esc(p.name)).join(', ')}${S.owner ? ' <button class="link" id="b-people" data-act="people">Manage</button>' : ''}</p>` : ''}`}
  </header>
  ${joined ? '' : `<form class="paper row" data-form="hello" style="margin-bottom:22px;align-items:end">
    <div class="grow"><label for="hi">Join the party as</label><input id="hi" name="name" maxlength="24" required value="${esc(me.name)}" autocomplete="given-name"></div><button class="gold">Join</button></form>`}`;

  let body;
  if (S.view === 'bingo') body = bingoPage();
  else if (S.bid) {
    const b = boardStats(S.bid);
    b.crown = standings(boards.map(boardStats), ...span()).winners.some(w => w.board.id === b.id);
    body = `<div class="charts solo">${chart(b, true)}</div>${badgeCase(b)}${log(b)}`;
  } else {
    const stats = boards.map(boardStats).sort((a, b) => b.score - a.score || a.created - b.created);
    const crowned = new Set(standings(stats, ...span()).winners.map(w => w.board.id));
    stats.forEach(b => b.crown = crowned.has(b.id));
    body = doubleBanner() + inbox() + honors(stats) + (stats.length ? `<div class="charts">${stats.map(b => chart(b)).join('')}</div>`
      : `<section class="paper empty">${mascot('specs', 'gold')}<h2>No parents enrolled</h2>
        <p>${S.owner ? 'Add one and start handing out stars.' : 'The owner hasn’t added anyone yet.'}</p>
        ${S.owner ? '<button class="gold" id="b-add2" data-act="add">Add a parent</button>' : ''}</section>`) + (stats.length ? predictions(stats) + bounties() + games(stats) : '');
  }
  const foot = `<footer class="foot">${S.owner ? '' : 'Only owners can give stars. <button class="link" id="b-key2" data-act="unlock">Become an owner</button>'}${window.isIOS && !installed && joined ? '<p>To keep this party on your home screen, tap Share, then Add to Home Screen.</p>' : ''}<p><button class="link" id="b-theme" data-act="theme">Change theme</button> <button class="link" id="b-mute" data-act="mute" aria-pressed="${!me.mute}">Sound: ${me.mute ? 'off' : 'on'}</button></p></footer>`;
  // Don't yank a half-typed name away when someone else's update arrives.
  const typed = $('#hi')?.value;
  paint(header + body + foot, S.bid ? S.party.boards[S.bid].name : meta.name);
  if (typed && $('#hi')) $('#hi').value = typed;
}

// Where an owner link lands: one name, one button.
function welcome() {
  if ($('#accept')) return; // already up, and maybe half filled in
  wear(me.theme || S.party.theme, true);
  const { name } = S.party.meta;
  paint(`${practiceNote()}<section class="paper welcome">${mascot('specs', 'gold', 'joy', true)}<h1>You’re invited to be an owner</h1>
    <p>Owners of <strong>${esc(name)}</strong> can give and take away stars, add parents and change the settings.</p>
    <form id="accept" class="stack" data-form="accept">
      <div><label for="f-from">Your name</label><input id="f-from" name="name" maxlength="24" required value="${esc(S.members[store.uid]?.name || me.name)}" autocomplete="given-name"></div>
      <p class="err" role="alert"></p><button class="gold">Become an owner</button></form>
    <button class="link" data-act="just-look">No thanks, just let me look</button></section>`, 'Become an owner');
}

// The party's own sentences if an owner has set them, otherwise the originals.
const wheelList = () => { const own = Object.values(S.party.wheel || {}).filter(Boolean).map(w => [w.label, w.text]); return own.length >= 2 ? own : SENTENCES; };
let onWheel = SENTENCES; // what the open wheel is showing
const wheelRow = ([label, text] = ['', '']) => `<li class="wrow"><div class="grow"><label>Sentence<input name="text" maxlength="100" value="${esc(text)}" autocomplete="off"></label></div>
  <div class="wlabel"><label>On the wheel<input name="label" maxlength="12" value="${esc(label)}" autocomplete="off"></label></div><button type="button" class="link" data-act="wheel-drop">Remove</button></li>`;
const span = back => { const m = monthSpan(back); return [m.from, m.to]; };
function doubleBanner() {
  const d = S.party.double;
  if (!d || d.date < today()) return '';
  const name = d.label ? `: ${esc(d.label)}` : '';
  return `<p class="notice double">${icon('star')}${icon('star')} <strong>${d.date === today() ? `Double star day${name}!` : `Double star day coming${name}`}</strong> ${d.date === today() ? 'Everything counts twice today, good and bad.' : `Everything counts twice on ${readDay(d.date).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}.`}</p>`;
}
function predictions(stats) {
  if (!S.guesses) return '';
  const { people, rounds } = predictionScores(stats, S.guesses), here = people.filter(p => S.members[p.uid]);
  const mine = here.find(p => p.uid === store.uid)?.now, open = stats.filter(b => b.score >= 0), inNow = here.filter(p => p.now).length;
  const top = here.filter(p => p.right).sort((a, b) => b.right - a.right);
  return `<section class="paper inbox below"><h2>${pic('predict')} Who gets grounded next?</h2>
    ${!open.length ? '<p>Everyone is already grounded. Impressive.</p>' : !S.members[store.uid] ? '<p>Join the party to make a guess.</p>'
    : `<div class="row guesses">${open.map(b => `<button id="g-${esc(b.id)}" data-act="guess" data-b="${esc(b.id)}" aria-pressed="${mine === b.id}">${mascot(b.face, b.foil, b.mood, false, b.photo)}${esc(b.name)}</button>`).join('')}</div>
      <p class="hint">${mine ? 'Guess locked in. You can change it until someone gets grounded.' : 'Pick one. Guesses reset each time someone gets grounded.'} ${inNow ? `${inNow} ${inNow === 1 ? 'guess' : 'guesses'} in.` : ''}</p>`}
    ${top.length ? `<h3>Who knows them best</h3><ol class="ranks">${top.slice(0, 5).map(p => `<li><strong>${esc(S.members[p.uid].name)}</strong> ${p.right} of ${rounds} right</li>`).join('')}</ol>` : ''}</section>`;
}
function bounties() {
  const list = rows(S.party.bounties).sort((a, b) => a.at - b.at), claimed = new Set(Object.values(S.inbox[store.uid] || {}).filter(t => t?.kind === 'bounty').map(t => t.event));
  if (!list.length && !S.owner) return '';
  return `<section class="paper inbox below"><h2>${pic('bounty')} Bounties</h2>${list.length ? `<ul>${list.map(x => `<li class="item">${icon('star')}<div><strong>${esc(x.text)}</strong><small>Worth ${plural(x.value, 'star')}</small></div>
    ${S.owner ? `<span class="row"><button id="bp-${esc(x.id)}" data-act="claim" data-x="${esc(x.id)}">Award</button><button class="link" id="bd-${esc(x.id)}" data-act="bounty-drop" data-x="${esc(x.id)}">Remove</button></span>`
    : claimed.has(x.id) ? '<span class="hint">Claim sent</span>' : S.party.meta.tips ? `<button id="bc-${esc(x.id)}" data-act="claim" data-x="${esc(x.id)}">Claim</button>` : ''}</li>`).join('')}</ul>` : '<p>Set a challenge and let them race for the stars.</p>'}
    ${S.owner ? '<button id="b-bounty" data-act="bounty" style="margin-top:12px">Post a bounty</button>' : ''}</section>`;
}
// The biggest loss of the last 30 days, or of all time if everyone has behaved lately. The newest wins a tie.
function mostWanted(stats) {
  const crimes = stats.flatMap(b => b.events.filter(e => e.type === 'strike').map(e => ({ ...e, who: b.name }))), recent = crimes.filter(e => e.at > Date.now() - 30 * 864e5);
  return (recent.length ? recent : crimes).sort((a, b) => a.value - b.value || b.at - a.at)[0];
}
function games(stats) {
  const e = mostWanted(stats);
  return `<section class="paper inbox below"><h2>Games and gossip</h2><ul>
    ${e ? `<li class="item">${pic('wanted')}<div><strong>Most wanted: ${esc(e.who)}</strong><small>${e.reason ? `“${esc(e.reason)}”<br>` : ''}Reward: ${plural(Math.abs(e.value), 'star')}</small></div><button id="b-wanted" data-act="wanted" data-e="${esc(e.id)}">See poster</button></li>` : ''}
    <li class="item">${pic('gazette')}<div><strong>The Gazette</strong><small>This week’s news, printed and biased</small></div><button id="b-gazette" data-act="gazette">Read it</button></li>
    ${stats.length > 1 ? `<li class="item">${pic('versus')}<div><strong>Head to head</strong><small>Two parents, one tale of the tape</small></div><button id="b-versus" data-act="versus">Compare</button></li>` : ''}
    <li class="item">${pic('bingo')}<div><strong>Parent Bingo</strong><small>One card for the whole party. Best at family gatherings.</small></div><a class="btn" href="#/p/${S.pid}/bingo">Play</a></li></ul></section>`;
}
function bingoPage() {
  const card = S.party.bingo, lines = bingoLines(card), won = new Set(lines.flat());
  if (!card) return `<section class="paper empty">${mascot('shades', 'gold')}<h2>Parent Bingo</h2><p>${S.owner ? 'Deal a card, then tap a square when a parent does it. Everyone sees it live.' : 'An owner hasn’t dealt a card yet.'}</p>${S.owner ? '<button class="gold" id="deal" data-act="deal">Deal a card</button>' : ''}</section>`;
  const inner = i => `<span class="${card.squares[i].length > 24 ? 'long' : ''}">${esc(card.squares[i])}</span>${card.marks?.[i] ? `<svg aria-hidden="true"><use href="#s-star"/></svg>` : ''}`;
  return `<section class="paper bingo"><h1>${lines.length ? (lines.length > 1 ? `${lines.length}× Bingo!` : 'Bingo!') : 'Parent Bingo'}</h1>
    <p class="hint">${S.owner ? 'Tap a square when a parent does it. Tap again to undo.' : 'Owners mark the squares. Call it out when you spot one.'}</p>
    <ul id="card">${Array.from({ length: 16 }, (_, i) => { const cls = `sq${card.marks?.[i] ? ' hit' : ''}${won.has(i) ? ' won' : ''}`;
      return `<li>${S.owner ? `<button class="${cls}" id="sq-${i}" data-act="mark" data-i="${i}" aria-pressed="${!!card.marks?.[i]}">${inner(i)}</button>` : `<div class="${cls}">${inner(i)}${card.marks?.[i] ? '<span class="sr">, spotted</span>' : ''}</div>`}</li>`; }).join('')}</ul>
    ${S.owner ? '<div class="row"><button id="sq-edit" data-act="squares">Edit squares</button><button id="deal" data-act="redeal">Deal a new card</button></div>' : ''}</section>`;
}
const names = list => list.map(w => esc(w.board.name)).join(' and ');
const honor = () => themeNow().honor;
function honors(stats) {
  const line = (back, text) => {
    const { winners } = standings(stats, ...span(back)), m = monthSpan(back);
    return winners.length ? `<li class="item">${pic('trophy')}<div><strong>${text(m, names(winners))}</strong><small>${winners.length > 1 ? 'Tied, up' : 'Up'} ${plural(winners[0].net, 'star')} for the month</small></div>
      <button id="cert-${back}" data-act="certificate" data-back="${back}">Certificate</button></li>` : '';
  };
  const year = recapYear(), hasYear = year && recap(stats, year).entries;
  const rows = line(1, (m, who) => `${honor()} for ${m.name}: ${who}`) + line(0, (m, who) => `${who} ${who.includes(' and ') ? 'lead' : 'leads'} ${m.name} so far`)
    + (hasYear ? `<li class="item">${pic('year')}<div><strong>${year} in review</strong><small>Best moments, worst offenses</small></div><button id="recap" data-act="recap">See it</button></li>` : '');
  return rows ? `<section class="paper inbox"><h2>${honor()}</h2><ul>${rows}</ul></section>` : '';
}
const medals = b => { const got = badges(b.events).filter(x => x.earned); return got.length ? `<p class="medals" role="img" aria-label="Badges: ${got.map(x => x.name).join(', ')}">${got.map(x => `<span title="${x.name}">${x.emoji}</span>`).join('')}</p>` : ''; };
function badgeCase(b) {
  const all = badges(b.events), got = all.filter(x => x.earned), todo = all.filter(x => !x.earned);
  return `<section class="paper log"><h2>Badges</h2>${got.length ? `<ul>${got.map(x => `<li class="item"><span class="medal" aria-hidden="true">${x.emoji}</span><div><strong>${x.name}</strong><small>${x.how}</small></div></li>`).join('')}</ul>` : '<p>None yet.</p>'}
    ${todo.length ? `<details><summary>${todo.length} still to earn</summary><ul>${todo.map(x => `<li class="item"><span class="medal off" aria-hidden="true">${x.emoji}</span><div><strong>${x.name}</strong><small>${x.how}</small></div></li>`).join('')}</ul></details>` : ''}</section>`;
}
function reactions(e) {
  const poster = e.type === 'strike' ? `<button class="react" id="wp-${esc(e.id)}" data-act="wanted" data-e="${esc(e.id)}">Wanted poster</button>` : '';
  if (!S.reactions) return poster && `<span class="reacts">${poster}</span>`;
  const given = S.reactions[e.id] || {}, mine = given[store.uid];
  const chips = Object.entries(REACTIONS).map(([k, emoji]) => [k, emoji, Object.values(given).filter(v => v === k).length]).filter(x => x[2])
    .map(([k, emoji, n]) => `<button class="react" id="re-${esc(e.id)}-${k}" data-act="react" data-e="${esc(e.id)}" data-k="${k}" aria-pressed="${mine === k}" aria-label="${k}, ${n}">${emoji} ${n}</button>`).join('');
  return `<span class="reacts">${chips}<button class="react" id="ra-${esc(e.id)}" data-act="react-pick" data-e="${esc(e.id)}">React</button>${poster}</span>`;
}

const sorry = bid => Object.values(S.inbox[store.uid] || {}).some(t => t?.kind === 'apology' && t.board === bid);
function chart(b, solo) {
  const filled = Math.max(0, Math.min(b.score, b.goal)), fresh = S.fresh?.[b.id] || 0;
  const slots = Array.from({ length: b.goal }, (_, i) => i < filled
    ? `<li class="${i + 1 > filled - fresh ? 'new' : ''}"><svg class="on"><use href="#s-${filled - i < 1 ? 'half' : 'star'}"/></svg></li>`
    : '<li><svg><use href="#s-slot"/></svg></li>').join('');
  const last = b.events.find(e => e !== b.sentence), met = b.score >= b.goal, reward = b.reward ? esc(b.reward) : 'Bragging rights';
  const left = b.goal - b.score;
  return `<article class="paper chart" id="c-${esc(b.id)}">
    <div class="who ${b.crown || holidayHat() ? 'hat' : ''}">${mascot(b.face, b.foil, b.mood, b.crown || holidayHat(), b.photo)}<div><h2>${solo ? esc(b.name) : `<a href="#/p/${S.pid}/b/${esc(b.id)}">${esc(b.name)}</a>`}</h2><p>${b.title}</p>${solo ? '' : medals(b)}</div>
      <p class="score">${fmt(b.score)}<small>${b.score && Math.abs(b.score) <= 1 ? 'star' : 'stars'}</small></p></div>
    <ol class="grid" aria-hidden="true" style="--cols:${b.goal > 20 ? 10 : b.goal <= 7 ? b.goal : 5}">${slots}</ol>
    <p class="goal ${met ? 'met' : ''}">${met ? `<strong>Earned:</strong> ${reward}` : `${plural(left, 'more star')} until: <strong>${reward}</strong>`}</p>${b.score < 0 ? '\n    <p class="stamp" aria-hidden="true">GROUNDED</p>' : ''}${b.sentence ? `\n    <p class="sentence">${icon('gavel')} <strong>Sentence:</strong> ${esc(b.sentence.reason)}</p>` : ''}
    ${solo ? (h => `<p class="latest"><strong>Born under ${h.sign}.</strong> Today: ${h.text}</p>`)(horoscope(b.id)) : `<p class="latest">${last ? `${icon(kindOf(last).art)} ${esc(last.reason || kindOf(last).label)} <span class="hint">${ago(last.at)}</span>` : '<span class="hint">Nothing on the record yet.</span>'}</p>`}
    <div class="acts">
      ${S.owner ? `<button class="gold" id="s-${esc(b.id)}" data-act="give" data-kind="star" data-b="${esc(b.id)}">${icon('star')} Add stars</button>
        <button id="x-${esc(b.id)}" data-act="give" data-kind="strike" data-b="${esc(b.id)}">${icon('gone')} Remove stars</button>
        ${met ? `<button id="r-${esc(b.id)}" data-act="reward" data-b="${esc(b.id)}">${icon('gift')} Hand over reward</button>` : ''}${b.score < 0 && !b.sentence ? `<button id="w-${esc(b.id)}" data-act="wheel" data-b="${esc(b.id)}">${icon('gavel')} Spin the wheel</button>` : ''}`
      : S.party.meta.tips ? `<button id="t-${esc(b.id)}" data-act="tip" data-b="${esc(b.id)}">Tattle</button>${b.score < 0 ? (sorry(b.id) ? '<p class="hint">Apology sent. Await judgment.</p>' : `<button id="ap-${esc(b.id)}" data-act="apologize" data-b="${esc(b.id)}">Write an apology</button>`) : ''}` : ''}
      ${solo ? `<button id="rc-${esc(b.id)}" data-act="report" data-b="${esc(b.id)}">Report card</button><button id="tc-${esc(b.id)}" data-act="card" data-b="${esc(b.id)}">Trading card</button>${S.owner ? `<button id="e-${esc(b.id)}" data-act="edit" data-b="${esc(b.id)}">Edit</button><button id="ph-${esc(b.id)}" data-act="photo" data-b="${esc(b.id)}">${b.photo ? 'Change photo' : 'Add photo'}</button>` : ''}`
      : `<a class="btn" href="#/p/${S.pid}/b/${esc(b.id)}">Full record</a>`}
    </div></article>`;
}

function log(b) {
  const pending = new Set(Object.values(S.inbox[store.uid] || {}).map(t => t?.event));
  return `<section class="paper log"><h2>Permanent record</h2>${b.events.length ? `<ul>${b.events.map(e => {
    const k = kindOf(e), tail = e.value ? (e.value > 0 ? '+' : '') + fmt(e.value) + (e.double ? ' (double day)' : '') : '';
    return `<li class="item">${icon(k.art)}<div><strong class="${e.type === 'overturned' ? 'void' : ''}">${esc(e.reason || k.label)}</strong>
      <small>${e.reason ? k.label + (tail ? `, ${tail}` : '') : tail} ${e.by ? `from ${esc(e.by)}` : ''} · <time datetime="${new Date(e.at).toISOString()}">${ago(e.at)}</time></small>${reactions(e)}</div>
      ${S.owner ? `<button class="link" id="d-${esc(e.id)}" data-act="erase" data-e="${esc(e.id)}">Erase</button>`
      : e.type === 'strike' && S.party.meta.tips ? (pending.has(e.id) ? '<span class="hint">Appeal filed</span>' : `<button class="link" id="a-${esc(e.id)}" data-act="appeal" data-e="${esc(e.id)}" data-b="${esc(b.id)}">Appeal</button>`) : ''}</li>`;
  }).join('')}</ul>` : '<p>Nothing on the record yet.</p>'}</section>`;
}

function inbox() {
  if (!S.owner) return '';
  const tips = Object.entries(S.inbox).flatMap(([uid, slots]) => Object.entries(slots || {}).filter(([, t]) => t).map(([slot, t]) => ({ ...t, path: `${uid}/${slot}` })))
    .filter(t => S.party.boards?.[t.board] && (t.kind !== 'bounty' || S.party.bounties?.[t.event])).sort((a, b) => a.at - b.at);
  if (!tips.length) return '';
  return `<section class="paper inbox"><h2>${pic('letter')} Tattle box</h2><ul>${tips.map(t => {
    const who = esc(S.party.boards[t.board].name), strike = S.party.events?.[t.event];
    const what = t.kind === 'appeal' ? `Appeal for ${who}${strike?.reason ? `: “${esc(strike.reason)}”` : ''}` : t.kind === 'bounty' ? `${who} claims a bounty: “${esc(S.party.bounties[t.event].text)}”` : t.kind === 'apology' ? `Letter of apology from ${who}` : t.kind === 'star' ? `Give ${who} a star` : `Take a star from ${who}`;
    return `<li class="item">${icon({ star: 'star', bounty: 'star', apology: 'half' }[t.kind] || 'gone')}<div><strong>${what}</strong><small>${esc(t.from)} says: ${t.text ? esc(t.text) : 'no comment'}</small></div>
      <span class="row"><button data-act="accept" data-t="${esc(t.path)}">${{ appeal: 'Give it back', bounty: 'Pay up', apology: `Accept (+${fmt(times() / 2)})` }[t.kind] || 'Approve'}</button><button class="link" data-act="toss" data-t="${esc(t.path)}">${{ appeal: 'Deny', bounty: 'Deny', apology: 'Reject' }[t.kind] || 'Toss'}</button></span></li>`;
  }).join('')}</ul></section>`;
}

function ago(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return plural(Math.round(s / 3600), 'hour') + ' ago';
  if (s < 7 * 86400) return plural(Math.round(s / 86400), 'day') + ' ago';
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// ---- Dialogs ----
function open(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
const buttons = (go, cls = 'gold') => `<p class="err" role="alert"></p><div class="row end"><button type="button" data-act="close">Cancel</button><button class="${cls}">${go}</button></div>`;
// Reasons this family really uses come first, most common on top.
function learned(kind) {
  const seen = {}, gives = kind === 'half' ? ['half'] : kind === 'star' || kind === 'super' ? ['star', 'super'] : ['strike', 'lessHalf', 'less3'];
  for (const e of Object.values(S.party?.events || {})) {
    if (!e.reason || e.reason.length > 60 || /^(Bounty|Apology accepted): /.test(e.reason) || !gives.some(k => KINDS[k] === kindOf(e))) continue;
    const x = seen[e.reason.toLowerCase()] ??= { text: e.reason, n: 0, at: 0 };
    x.n++; if (e.at > x.at) { x.at = e.at; x.text = e.reason; }
  }
  return Object.values(seen).sort((a, b) => b.n - a.n || b.at - a.at).slice(0, 5).map(x => x.text);
}
const reasonsFor = kind => { const own = kind === 'appeal' ? [] : learned(kind), has = new Set(own.map(t => t.toLowerCase())); return [...own, ...IDEAS[kind].filter(t => !has.has(t.toLowerCase()))].slice(0, 8); };
const chips = kind => reasonsFor(kind).map(t => `<button type="button" data-act="chip">${esc(t)}</button>`).join('');
const nameField = () => S.members[store.uid] ? '' : `<div><label for="f-from">Your name</label><input id="f-from" name="from" maxlength="24" required value="${esc(me.name)}"></div>`;

function giveDialog(bid, kind, tip) {
  const less = kind === 'strike', name = esc(S.party.boards[bid].name);
  const kinds = tip ? ['star', 'strike'] : less ? ['lessHalf', 'strike', 'less3'] : ['half', 'star', 'super'];
  open(`<form data-form="${tip ? 'tip' : 'give'}" data-b="${esc(bid)}"><h2>${tip ? `Tattle on ${name}` : less ? `Remove stars from ${name}` : `Add stars for ${name}`}</h2>
    ${tip ? '<p>The owner decides whether it counts.</p>' : ''}
    <fieldset><legend>${tip ? 'They should' : 'How many'}</legend><div class="picks kinds ${tip ? 'two' : ''}">${kinds.map(k => `<label><input type="radio" name="kind" value="${k}" ${k === kind ? 'checked' : ''}>${icon(KINDS[k].art)}${tip ? (k === 'star' ? 'Gain a star' : 'Lose a star') : KINDS[k].pick} (${KINDS[k].value > 0 ? '+' : ''}${fmt(KINDS[k].value * times())})</label>`).join('')}</div></fieldset>
    <div><label for="f-reason">Reason <span class="hint">(optional)</span></label><input id="f-reason" name="reason" maxlength="140" autocomplete="off"><div class="chips" id="chips">${chips(kind)}</div></div>
    ${nameField()}${buttons(tip ? 'Send to owner' : 'Put it on the record')}</form>`);
}

function boardDialog(bid) {
  const b = bid ? S.party.boards[bid] : { name: '', face: 'specs', foil: 'gold', goal: 10, reward: '' };
  open(`<form data-form="board" data-b="${esc(bid || '')}"><h2>${bid ? `Edit ${esc(b.name)}` : 'Add a parent'}</h2>
    <div><label for="f-name">Name</label><input id="f-name" name="name" maxlength="24" required value="${esc(b.name)}" placeholder="Dad" autocomplete="off"></div>
    ${bid ? `<div class="row"><button type="button" data-act="photo" data-b="${esc(bid)}">${photoOf(bid) ? 'Change photo' : 'Add a photo'}</button>${photoOf(bid) ? '<span class="hint">The photo replaces the look below.</span>' : ''}</div>` : ''}
    <fieldset><legend>Look</legend><div class="picks" id="faces">${Object.entries(FACES).map(([k, v]) => `<label><input type="radio" name="face" value="${k}" ${k === b.face ? 'checked' : ''}>${mascot(k, b.foil)}${v}</label>`).join('')}</div></fieldset>
    <fieldset><legend>Foil</legend><div class="picks">${Object.keys(FOILS).map(k => `<label><input type="radio" name="foil" value="${k}" ${k === b.foil ? 'checked' : ''}>${mascot(' ', k)}${k[0].toUpperCase() + k.slice(1)}</label>`).join('')}</div></fieldset>
    <div><label for="f-goal">Stars to earn a reward</label><input id="f-goal" name="goal" type="number" inputmode="numeric" min="5" max="50" step="1" required value="${b.goal}"><p class="hint">Any number from 5 to 50.</p></div>
    <div><label for="f-reward">Reward <span class="hint">(optional)</span></label><input id="f-reward" name="reward" maxlength="60" value="${esc(b.reward)}" placeholder="One tech support call, no sighing" autocomplete="off"></div>
    ${buttons(bid ? 'Save' : 'Add to party')}${bid ? `<button type="button" class="link danger" data-act="remove-board" data-b="${esc(bid)}">Remove ${esc(b.name)} and their record</button>` : ''}</form>`);
}

function settingsDialog() {
  open(`<form data-form="settings"><h2>Settings</h2>
    <div><label for="f-pn">Party name</label><input id="f-pn" name="name" maxlength="40" required value="${esc(S.party.meta.name)}"></div>
    <label class="check"><input type="checkbox" name="tips" ${S.party.meta.tips ? 'checked' : ''}> Let guests tattle and file appeals</label>
    ${buttons('Save')}
    <h3>Double star day</h3><div><button type="button" data-act="double">${S.party.double?.date >= today() ? 'Change or cancel' : 'Plan one'}</button></div>
    <h3>Wheel of Consequences</h3><div><button type="button" data-act="wheel-edit">Edit sentences</button></div>
    <h3>Owner key</h3><p>Anyone with this key can give stars, edit boards and end the party. The easiest way to add a co-owner is to send them an owner link.</p>
    <div><button type="button" class="gold" data-act="share">Invite an owner</button></div>
    <p class="key">${esc(me.parties[S.pid].key)}</p>
    <div class="row"><button type="button" data-act="copy" data-text="${esc(me.parties[S.pid].key)}">Copy key</button><button type="button" data-act="rotate">Change key</button><button type="button" data-act="lock">Lock this device</button></div>
    <button type="button" class="link danger" data-act="end-party">End party and delete everything</button></form>`);
}

const confirmDialog = (title, text, go, act, data = '') => open(`<div class="stack"><h2>${title}</h2><p>${text}</p><p class="err" role="alert"></p>
  <div class="row end"><button data-act="close">Cancel</button><button class="danger" data-act="${act}" ${data}>${go}</button></div></div>`);

function keyDialog(key, title) {
  open(`<div class="stack"><h2>${title}</h2><p>This is the owner key. Save it somewhere safe: it’s how you get back in from another device, and there’s no reset email.</p>
    <p class="key">${key}</p><div class="row end"><button data-act="copy" data-text="${key}">Copy key</button><button class="gold" data-act="close">I saved it</button></div></div>`);
}

// ---- Report card image ----
// A blank page with the red trim, plus helpers to write on it.
const D = '"Titan One", sans-serif', A = 'Andika, sans-serif';
async function sheet(W, H, style = '') {
  await Promise.all([document.fonts.load('40px "Titan One"'), document.fonts.load('30px Andika'), document.fonts.load('700 30px Andika')]);
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d');
  const text = (s, x, y, font, color = '#16294A', align = 'left', max) => { g.font = font; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y, max); };
  const photo = async (src, x, y, size) => {
    const img = new Image(); img.src = src;
    await img.decode();
    g.drawImage(img, x, y, size, size);
  };
  const picture = async ([face, foil, mood, crown, face2], x, y, size) => {
    const draw = (look, ...at) => photo('data:image/svg+xml,' + encodeURIComponent(mascotFile(...look)), ...at);
    await draw([face, foil, mood, crown], x, y, size);
    if (!face2) return;
    // Same layout as the star on the page. Drawn in layers, because Safari skips photos nested inside an SVG.
    const k = size / 120, cx = x + 60 * k, cy = y + 74 * k, r = 31 * k;
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip(); await photo(face2, cx - r, cy - r, r * 2); g.restore();
    g.beginPath(); g.arc(cx, cy, r, 0, 7); g.strokeStyle = '#16294A'; g.lineWidth = 2.6 * k; g.stroke();
    await draw(['plain', foil, mood], x + 72.4 * k, y + 77.4 * k, 43.2 * k);
  };
  // Writes up to `max` lines and returns the y for whatever comes next. Text that needs more lines gets smaller, and is only cut off as a last resort.
  const wrap = (s, x, y, width, font, { color, align, max = 2, lead = 42 } = {}) => {
    const full = +font.match(/([\d.]+)px/)[1];
    let lines, size = full;
    do {
      g.font = font = font.replace(/[\d.]+px/, `${size}px`);
      lines = [''];
      for (const w of s.trim().split(/\s+/)) {
        if (lines.at(-1) && g.measureText(lines.at(-1) + w).width > width) lines.push('');
        lines[lines.length - 1] += w + ' ';
      }
      size -= 1;
    } while (lines.length > max && size >= full * .5);
    if (lines.length > max) { lines.length = max; lines[max - 1] = lines[max - 1].trim() + '…'; }
    for (const l of lines) { text(l.trim(), x, y, font, color, align, width); y += lead; }
    return y;
  };
  if (style === 'blank') return { c, g, text, picture, photo, wrap, W, H };
  if (style === 'poster') { // aged paper
    g.fillStyle = '#6B4526'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#EAD3A0'; g.fillRect(36, 36, W - 72, H - 72);
    g.strokeStyle = '#3B2415'; g.lineWidth = 5; g.strokeRect(66, 66, W - 132, H - 132);
    return { c, g, text, picture, photo, wrap, W, H };
  }
  g.fillStyle = themeNow().wall; g.fillRect(0, 0, W, H);
  g.fillStyle = themeNow().trim;
  for (let x = 27; x < W + 27; x += 54) for (const y of [0, H]) { g.beginPath(); g.arc(x, y, 27, 0, 7); g.fill(); }
  g.fillStyle = '#fff'; g.fillRect(60, 60, W - 120, H - 120);
  return { c, g, text, picture, photo, wrap, W, H };
}

async function certificate(back) {
  const m = monthSpan(back), { winners } = standings(Object.keys(S.party.boards).map(boardStats), m.from, m.to);
  const { c, g, text, picture, wrap, W, H } = await sheet(1350, 1080);
  g.strokeStyle = '#F5B70A'; g.lineWidth = 8; g.strokeRect(92, 92, W - 184, H - 184);
  text(honor().toUpperCase(), W / 2, 205, `80px ${D}`, undefined, 'center', 1100);
  text(`${m.name} ${m.year}${back ? '' : ', so far'}`, W / 2, 262, `38px ${A}`, '#4A5D7E', 'center');
  const shown = winners.slice(0, 3), size = shown.length > 1 ? 270 : 330;
  for (const [i, w] of shown.entries()) await picture([w.board.face, w.board.foil, 'joy', true, w.board.photo], W / 2 - size / 2 + (i - (shown.length - 1) / 2) * (size + 40), 285, size);
  text(winners.map(w => w.board.name).join(' & '), W / 2, 715, `92px ${D}`, undefined, 'center', 1080);
  const w = winners[0], best = w.log.filter(e => e.reason && e.value > 0).sort((a, b) => b.value - a.value || b.at - a.at)[0];
  text(winners.length > 1 ? `Tied, up ${plural(w.net, 'star')} each` : `${plural(w.earned, 'star')} earned, ${fmt(w.lost)} lost`, W / 2, 780, `40px ${A}`, undefined, 'center');
  if (winners.length === 1 && best) wrap(`Honored for: ${best.reason}`, W / 2, 845, 1000, `34px ${A}`, { align: 'center', color: '#4A5D7E' });
  text(`${S.party.meta.name}. Signed, your children`, W / 2, 955, `28px ${A}`, '#4A5D7E', 'center', 1000);
  return c;
}

async function wantedPoster(eid) {
  const e = S.party.events[eid], b = boardStats(e.board);
  const { c, g, text, picture, photo, wrap, W, H } = await sheet(1080, 1350, 'poster');
  const ink = '#3B2415', mid = W / 2;
  text('WANTED', mid, 235, `190px ${D}`, ink, 'center', 840);
  g.fillStyle = ink; g.fillRect(130, 268, W - 260, 8);
  g.fillStyle = '#FBF1D8'; g.fillRect(mid - 210, 305, 420, 420);
  g.strokeStyle = ink; g.lineWidth = 8; g.strokeRect(mid - 210, 305, 420, 420);
  if (b.photo) {
    await photo(b.photo, mid - 206, 309, 412);
    g.globalCompositeOperation = 'color'; g.fillStyle = '#8A6238'; g.fillRect(mid - 206, 309, 412, 412); g.globalCompositeOperation = 'source-over'; // sepia
  } else await picture([b.face, b.foil, 'meh'], mid - 185, 325, 370);
  text(b.name.toUpperCase(), mid, 835, `96px ${D}`, ink, 'center', 840);
  text('CRIME:', mid, 890, `34px ${A}`, ink, 'center');
  const y = wrap(e.reason || 'Something we agreed not to discuss', mid, 950, 840, `700 50px ${A}`, { color: '#A3271B', align: 'center', max: 3, lead: 54 });
  wrap(`Last seen near ${hideout(eid)}. May offer unsolicited advice. Approach with snacks.`, mid, Math.max(y, 1010) + 4, 800, `32px ${A}`, { color: ink, align: 'center' });
  text(`REWARD: ${plural(Math.abs(e.value), 'star').toUpperCase()}`, mid, 1248, `66px ${D}`, ink, 'center', 840);
  return c;
}

const SERIF = 'Georgia, "Times New Roman", serif';
async function gazettePage(words, who) {
  const { c, g, text, picture, photo, wrap, W, H } = await sheet(1080, 1350, 'blank');
  const ink = '#1C1A17', now = new Date(), b = S.party.boards[who] && boardStats(who);
  g.fillStyle = '#F3EEE2'; g.fillRect(0, 0, W, H);
  g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(36, 36, W - 72, H - 72);
  const rule = (y, h = 3) => { g.fillStyle = ink; g.fillRect(70, y, W - 140, h); };
  text(words.masthead, W / 2, 128, `700 76px ${SERIF}`, ink, 'center', 920);
  rule(152, 6);
  text(now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), 72, 192, `24px ${SERIF}`, ink);
  text('Price: one phone call home', W - 72, 192, `24px ${SERIF}`, ink, 'right');
  rule(210);
  const long = words.headline.length > 50;
  const y = wrap(words.headline.toUpperCase(), W / 2, long ? 272 : 288, 930, `700 ${long ? 44 : 62}px ${SERIF}`, { color: ink, align: 'center', max: long ? 4 : 3, lead: long ? 50 : 68 }) - (long ? 18 : 30);
  g.fillStyle = '#D9D2C1'; g.fillRect(70, y, 380, 380); g.lineWidth = 3; g.strokeRect(70, y, 380, 380);
  if (b) {
    if (b.photo) await photo(b.photo, 72, y + 2, 376); else await picture([b.face, b.foil, b.mood], 90, y + 20, 340);
    // Black and white by blending, because Safari has no canvas filters.
    g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(72, y + 2, 376, 376); g.globalCompositeOperation = 'source-over'; }
  wrap(words.caption, 70, y + 412, 380, `italic 23px ${SERIF}`, { color: ink, lead: 29 });
  // The biggest type that still fits, so short stories fill the column.
  for (let size = 42; size >= 28; size--) {
    g.font = `${size}px ${SERIF}`;
    const lead = Math.round(size * 1.35), max = Math.floor((960 - y) / lead);
    let lines = 1, line = '';
    for (const w of words.story.split(/\s+/)) { if (line && g.measureText(line + w).width > 520) { lines++; line = ''; } line += w + ' '; }
    if (lines <= max || size === 28) { wrap(words.story, 490, y + size - 4, 520, g.font, { color: ink, max, lead }); break; }
  }
  rule(1000);
  const y2 = wrap(words.second, 70, 1050, 520, `700 38px ${SERIF}`, { color: ink, lead: 43 });
  wrap(words.story2, 70, y2 + 2, 520, `27px ${SERIF}`, { color: ink, max: Math.floor((1300 - y2) / 36), lead: 36 });
  g.fillStyle = ink; g.fillRect(620, 1020, 2, 270);
  text('WEATHER', 650, 1048, `700 28px ${SERIF}`, ink); wrap(words.weather, 650, 1084, 360, `25px ${SERIF}`, { color: ink, max: 3, lead: 32 });
  text('CLASSIFIEDS', 650, 1192, `700 28px ${SERIF}`, ink); wrap(words.ads, 650, 1228, 360, `25px ${SERIF}`, { color: ink, max: 3, lead: 32 });
  return c;
}

async function tradingCard(bid, words) {
  const ids = rows(S.party.boards).sort((a, b) => a.created - b.created).map(b => b.id), b = boardStats(bid), [hi, mid, lo] = FOILS[b.foil] || FOILS.gold;
  const { c, g, text, picture, wrap, W, H } = await sheet(900, 1260, 'blank');
  const ink = '#16294A', box = (x, y, w, h, r, fill, edge = 6) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (edge) { g.strokeStyle = ink; g.lineWidth = edge; g.stroke(); } };
  g.fillStyle = lo; g.fillRect(0, 0, W, H);
  box(24, 24, W - 48, H - 48, 36, mid);
  box(56, 56, W - 112, H - 112, 22, '#fff');
  text(b.name, 88, 138, `66px ${D}`, ink, 'left', 500);
  text(plural(b.score, 'star'), W - 88, 134, `44px ${D}`, b.score < 0 ? '#C92A1C' : ink, 'right', 210);
  box(88, 165, W - 176, 430, 14, hi);
  await picture([b.face, b.foil, b.mood, holidayHat(), b.photo], W / 2 - 200, 178, 400);
  const got = badges(b.events).filter(x => x.earned).map(x => x.emoji);
  text(got.join(' '), W - 110, 575, `40px ${A}`, ink, 'right', 640);
  text(words.nick, W / 2, 655, `38px ${D}`, ink, 'center', 720);
  for (let i = 0; i < 4; i++) {
    const y = 716 + i * 66, n = Math.max(0, Math.min(99, parseInt(words[`v${i}`], 10) || 0));
    text(words[`l${i}`], 88, y, `700 32px ${A}`, ink, 'left', 250);
    box(350, y - 27, 360, 32, 16, '#EAF1F9', 3);
    if (n) box(350, y - 27, Math.max(32, 360 * n / 99), 32, 16, mid, 3);
    text(String(n), W - 88, y + 2, `40px ${D}`, ink, 'right');
  }
  box(88, 965, W - 176, 172, 14, '#EAF1F9', 3);
  wrap(words.power, 112, 1012, W - 224, `30px ${A}`, { color: ink, max: 3, lead: 42 });
  text(`${S.party.meta.name}, no. ${ids.indexOf(bid) + 1} of ${ids.length}`, 88, 1180, `25px ${A}`, '#4A5D7E', 'left', 520);
  text(`${new Date().getFullYear()} season`, W - 88, 1180, `25px ${A}`, '#4A5D7E', 'right');
  return c;
}

async function yearCard() {
  const boards = Object.keys(S.party.boards).map(boardStats), y = recap(boards, recapYear());
  const { c, g, text, picture, wrap, W } = await sheet(1080, 1350);
  text(`${y.year} IN REVIEW`, W / 2, 165, `76px ${D}`, undefined, 'center', 860);
  text(S.party.meta.name, W / 2, 215, `32px ${A}`, '#4A5D7E', 'center', 860);
  let top = 300;
  if (y.winners.length) {
    const w = y.winners[0];
    await picture([w.board.face, w.board.foil, 'joy', true, w.board.photo], 105, 235, 230);
    text(y.winners.length > 1 ? 'Parents of the Year' : 'Parent of the Year', 370, 325, `36px ${A}`, '#4A5D7E');
    text(y.winners.map(w => w.board.name).join(' & '), 370, 402, `68px ${D}`, undefined, 'left', 590);
    top = 540;
  }
  [['Stars earned', fmt(y.earned)], ['Stars lost', fmt(y.lost)], ['Groundings', String(y.grounded)]].forEach(([k, v], i) => {
    const x = 240 + i * 300;
    text(v, x, top + 30, `84px ${D}`, i ? '#C92A1C' : '#1F7A3A', 'center', 270); text(k, x, top + 80, `30px ${A}`, '#4A5D7E', 'center');
  });
  let line = top + 170;
  for (const [head, e, note] of [['Best moment', y.best, y.best && `${y.best.who}, +${fmt(y.best.value)}`], ['Worst offense', y.worst, y.worst && `${y.worst.who}, ${fmt(y.worst.value)}`],
    ['Most common complaint', y.common, y.common && `${y.common.n} times`]]) {
    if (!e) continue;
    g.fillStyle = '#CFE0F2'; g.fillRect(110, line - 52, W - 220, 3);
    text(head, 110, line, `40px ${D}`);
    text(note, W - 110, line, `28px ${A}`, '#4A5D7E', 'right', 380);
    line = wrap(e.reason, 110, line + 50, 850, `34px ${A}`) + 58;
  }
  text('Signed, your children', W / 2, 1258, `28px ${A}`, '#4A5D7E', 'center');
  return c;
}

// Shows a drawn image with save and send buttons. Returns a function that redraws it.
async function imageDialog(title, filename, paintIt, extra = '') {
  let file, url, turn = 0;
  const draw = async (...args) => {
    const mine = ++turn, canvas = await paintIt(...args);
    // Not toBlob(): Chrome can hold that back for several seconds on a busy page.
    const blob = new Blob([Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), c => c.charCodeAt(0))], { type: 'image/png' });
    if (mine !== turn) return; // a newer edit is already on its way
    if (url) URL.revokeObjectURL(url);
    file = new File([blob], filename, { type: 'image/png' }); url = URL.createObjectURL(blob);
    const img = $('#card-img'); if (img) { img.src = url; $('#card-save').href = url; }
  };
  await draw();
  const can = navigator.canShare?.({ files: [file] });
  open(`<div class="stack"><h2>${esc(title)}</h2><img id="card-img" src="${url}" alt="${esc(title)}">${extra}
    <div class="row end"><button data-act="close">Close</button>${can ? '<button id="send-card">Send…</button>' : ''}<a class="btn gold" id="card-save" href="${url}" download="${filename}">Save image</a></div></div>`);
  if (can) $('#send-card').onclick = () => navigator.share({ files: [file] }).catch(() => {});
  dlg.addEventListener('close', () => { turn++; URL.revokeObjectURL(url); }, { once: true });
  return draw;
}

// An image dialog with an owners-only form. `save` keeps the wording for the whole party.
async function editableImage(title, filename, paintIt, start, fresh, fields, save) {
  const input = ([key, label, max, help]) => help === undefined
    ? `<div><label for="w-${key}">${label}</label><input id="w-${key}" data-word="${key}" maxlength="${max}" value="${esc(start[key])}" autocomplete="off"></div>`
    : `<div><label for="w-${key}">${label}</label><textarea id="w-${key}" data-word="${key}" rows="5" maxlength="${max}">${esc(start[key])}</textarea>${help ? `<p class="hint">${help}</p>` : ''}</div>`;
  const draw = await imageDialog(title, filename, (words = start) => paintIt(words), S.owner ? `<details><summary>Edit this</summary><div class="stack" id="words">${fields.map(input).join('')}
    ${save ? '' : '<p class="hint">Edits only change this image. Save or send it before you close.</p>'}
    <p class="err" role="alert"></p><div class="row">${save ? '<button type="button" class="gold" id="words-save">Save for everyone</button>' : ''}<button type="button" id="card-reset">${save ? 'Back to the original' : 'Undo all edits'}</button></div></div></details>` : '');
  const box = $('#words'); if (!box) return;
  const inputs = [...box.querySelectorAll('[data-word]')], read = () => Object.fromEntries(inputs.map(f => [f.dataset.word, f.value.trim()]));
  const redraw = () => draw(read()).catch(failed);
  let timer;
  box.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(redraw, 200); if (save) $('#words-save').textContent = 'Save for everyone'; });
  dlg.addEventListener('close', () => clearTimeout(timer), { once: true });
  $('#card-reset').onclick = () => { inputs.forEach(f => f.value = fresh[f.dataset.word]); redraw(); };
  if (save) $('#words-save').onclick = async e => {
    const button = e.currentTarget, err = $('.err', box);
    button.disabled = true; err.textContent = '';
    try { await newRules(save(read())); button.textContent = 'Saved for everyone'; }
    catch (x) { err.textContent = x instanceof Say ? x.message : 'That didn’t save. Check your connection and try again.'; }
    button.disabled = false;
  };
}

// What the card says before anyone edits it.
function cardFacts(bid) {
  const b = boardStats(bid), recent = b.events.filter(e => e.at > Date.now() - 30 * DAY);
  const good = recent.filter(e => e.value > 0).reduce((n, e) => n + e.value, 0), bad = recent.filter(e => e.type === 'strike').reduce((n, e) => n - e.value, 0);
  const r = good + bad ? good / (good + bad) : null;
  const grade = r === null ? 'N/A' : r >= .95 ? 'A+' : r >= .85 ? 'A' : r >= .7 ? 'B' : r >= .5 ? 'C' : r >= .3 ? 'D' : 'F';
  const comments = recent.filter(e => e.reason && e.value && e.type !== 'reward').slice(0, 4).map(e => (e.value > 0 ? '+ ' : '− ') + e.reason).join('\n') || 'No comment.';
  return { b, good, bad, words: { grade, title: b.title, comments, signed: 'Signed, your children' } };
}
async function reportCard({ b, good, bad }, { grade, title, comments, signed }) {
  const { c, g, text, picture, wrap, W } = await sheet(1080, 1350);
  text('REPORT CARD', W / 2, 160, `76px ${D}`, '#16294A', 'center');
  text(`${S.party.meta.name}, last 30 days`, W / 2, 212, `32px ${A}`, '#4A5D7E', 'center', 860);
  await picture([b.face, b.foil, b.mood, holidayHat(), b.photo], 100, 250, 270);
  text(b.name, 400, 370, `76px ${D}`, '#16294A', 'left', 560);
  text(title, 400, 430, `36px ${A}`, '#4A5D7E', 'left', 560);
  g.strokeStyle = '#CFE0F2'; g.lineWidth = 3;
  const rule = y => { g.beginPath(); g.moveTo(110, y); g.lineTo(W - 110, y); g.stroke(); };
  [['Gold stars earned', good], ['Stars removed', bad], ['Current total', b.score]].forEach(([k, v], i) => {
    const y = 610 + i * 76; text(k, 110, y, `38px ${A}`); text(fmt(v), 640, y, `44px ${D}`, '#16294A', 'right'); g.beginPath(); g.moveTo(110, y + 24); g.lineTo(650, y + 24); g.stroke();
  });
  text(grade, 825, 740, `${grade.length > 2 ? 100 : 170}px ${D}`, /^[DF]/i.test(grade) ? '#C92A1C' : '#1F7A3A', 'center', 270);
  text('Overall grade', 825, 805, `30px ${A}`, '#4A5D7E', 'center');
  text('Teacher’s comments', 110, 895, `44px ${D}`); rule(918);
  let y = 970;
  for (const note of comments.split('\n').filter(n => n.trim())) {
    if (y > 1200) break;
    y = wrap(note, 110, y, 850, `32px ${A}`, { color: /^[−-]/.test(note.trim()) ? '#C92A1C' : '#16294A', max: y > 1158 ? 1 : 2 }) + 20;
  }
  if (b.score < 0) {
    g.save(); g.translate(795, 482); g.rotate(-9 * Math.PI / 180);
    g.font = `56px ${D}`;
    const w = g.measureText('GROUNDED').width + 48;
    g.beginPath(); g.roundRect(-w / 2, -43, w, 86, 14);
    g.fillStyle = '#fffffff0'; g.fill();
    g.strokeStyle = '#C92A1C'; g.lineWidth = 9; g.stroke();
    text('GROUNDED', 0, 20, `56px ${D}`, '#C92A1C', 'center');
    g.restore();
  }
  text(signed, W / 2, 1258, `28px ${A}`, '#4A5D7E', 'center', 860);
  return c;
}

// ---- Small helpers ----
let toastTimer;
function toast(msg, label, fn) {
  const box = $('#toast');
  box.innerHTML = `<div><span>${esc(msg)}</span>${label ? `<button>${label}</button>` : ''}</div>`;
  if (label) $('button', box).onclick = () => { box.innerHTML = ''; fn(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => box.innerHTML = '', 6000);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied'); }
  catch { toast('Couldn’t copy. Press and hold the text to copy it.'); }
}
function burst(el) {
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = el.getBoundingClientRect();
  for (let i = 0; i < 22; i++) {
    const s = document.createElement('div');
    s.className = 'burst'; s.innerHTML = '<svg viewBox="0 0 100 100"><use href="#s-star"/></svg>';
    s.style.left = `${r.left + r.width / 2}px`; s.style.top = `${r.top + r.height / 3}px`;
    document.body.append(s);
    const a = Math.random() * 6.28, d = 120 + Math.random() * 220;
    s.animate([{ transform: 'scale(.3)' }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d - 60}px) rotate(200deg)`, opacity: 1, offset: .5 },
      { transform: `translate(${Math.cos(a) * d * 1.3}px, ${Math.sin(a) * d + 320}px) rotate(500deg)`, opacity: 0 }], { duration: 1500 + Math.random() * 600, easing: 'ease-out' }).onfinish = () => s.remove();
  }
}
const P = path => `parties/${S.pid}/${path}`;
const denied = e => /permission/i.test(e?.message || e?.code || '');
class Say extends Error {} // a message meant for the person using the app
const newRules = job => job.catch(e => { throw denied(e) ? new Say('Firebase refused this. Publish the newest database.rules.json in the Rules tab, then try again.') : e; });
const failed = e => toast(e instanceof Say ? e.message : denied(e) ? 'That was refused. The owner key may have changed; reload the page.' : 'That didn’t save. Check your connection and try again.');
const times = () => S.party.double?.date === today() ? 2 : 1;
const addEvent = (id, e) => store.set(P(`events/${id}`), { at: store.now(), ...e, ...(times() === 2 && ['star', 'super', 'strike'].includes(e.type) && { value: e.value * 2, double: true }) });

async function sendTip(tip, name) {
  const used = S.inbox[store.uid] || {};
  const slot = [0, 1, 2, 3, 4].find(i => !used[i]);
  if (slot === undefined) throw new Say('You have 5 waiting already. Give the owner a chance to catch up.');
  await store.set(`inbox/${S.pid}/${store.uid}/${slot}`, { ...tip, from: name, at: store.now() });
}
// Pays out, takes the bounty down, and clears everyone's claims on it.
async function payBounty(id, board, eventId, by) {
  const x = S.party.bounties?.[id]; if (!x) return;
  const claims = Object.entries(S.inbox).flatMap(([uid, slots]) => Object.entries(slots || {}).filter(([, t]) => t?.event === id).map(([slot]) => `inbox/${S.pid}/${uid}/${slot}`));
  const paid = x.value * times();
  await addEvent(eventId, { board, type: 'star', value: x.value, reason: `Bounty: ${x.text}`, ...(by && { by }) });
  await store.set(P(`bounties/${id}`), null);
  await Promise.all(claims.map(path => store.set(path, null)));
  toast(`${S.party.boards[board].name} collects ${plural(paid, 'star')}`);
}
const myName = d => { const n = d.from?.trim() || S.members[store.uid]?.name || me.name; if (d.from) { me.name = n; saveMe(); } return n; };

// Owners who never joined get added to the party, so the record can say who did what.
const ownerName = d => {
  const name = myName(d);
  if (name && !S.members[store.uid]) store.set(`members/${S.pid}/${store.uid}`, { name, at: store.now() }).catch(failed);
  return name;
};

// ---- Form submissions ----
const forms = {
  async create(d) {
    const pid = newId(), key = newKey(), name = d.name.trim(), party = d.party.trim();
    if (!name || !party) throw new Say('Fill in both names first.');
    me.name = name; saveMe();
    await store.set(`secrets/${pid}`, key);
    await store.set(`admins/${pid}/${store.uid}`, key);
    await store.set(`parties/${pid}`, { meta: { name: party, created: store.now(), tips: true } });
    me.parties[pid] = { name: party, key }; saveMe();
    await store.set(`members/${pid}/${store.uid}`, { name, at: store.now() });
    location.hash = `#/p/${pid}`;
    addEventListener('hashchange', () => keyDialog(key, 'Your party is ready'), { once: true });
  },
  async join(d) {
    const id = d.code.trim().match(/(?:^|#\/p\/)([a-z0-9]{10})(?:[/?]|$)/i)?.[1].toLowerCase();
    if (!id) throw new Say('That doesn’t look like a party link. Codes are 10 letters and numbers.');
    const owner = /[?&]owner=[\w-]+/i.exec(d.code)?.[0].slice(1);
    location.hash = `#/p/${id}${owner ? '?' + owner : ''}`;
  },
  async hello(d) {
    const name = d.name.trim(); if (!name) return;
    me.name = name; saveMe();
    await store.set(`members/${S.pid}/${store.uid}`, { name, at: store.now() });
  },
  async give(d, form) {
    const id = newId(), k = KINDS[d.kind], b = S.party.boards[form.dataset.b], reason = d.reason.trim();
    const by = ownerName(d);
    dlg.close();
    addEvent(id, { board: form.dataset.b, type: k.type || d.kind, value: k.value, ...(reason && { reason }), ...(by && { by }) }).catch(failed);
    toast(`${k.label} ${k.value < 0 ? 'from' : 'for'} ${b.name}`, 'Undo', () => store.set(P(`events/${id}`), null).catch(failed));
  },
  async tip(d, form) {
    const text = d.reason.trim();
    await sendTip({ kind: d.kind, board: form.dataset.b, ...(text && { text }) }, myName(d));
    dlg.close(); toast('Sent to the owner');
  },
  async appeal(d, form) {
    const text = d.reason.trim();
    await sendTip({ kind: 'appeal', board: form.dataset.b, event: form.dataset.e, ...(text && { text }) }, myName(d));
    dlg.close(); toast('Appeal filed');
  },
  async bounty(d) {
    const text = d.text.trim(); if (!text) throw new Say('Describe the challenge first.');
    await newRules(store.set(P(`bounties/${newId()}`), { text, value: +d.value, at: store.now() }));
    dlg.close(); toast('Bounty posted');
  },
  async theme(d) {
    if (d.all && d.theme) { await newRules(store.set(P('theme'), d.theme)); me.theme = ''; }
    else me.theme = d.theme;
    saveMe(); dlg.close();
    if (S.pid) render(); else renderHome();
  },
  async double(d) {
    if (d.date < today()) throw new Say('Pick today or a later day.');
    const label = d.label.trim();
    await newRules(store.set(P('double'), { date: d.date, ...(label && { label }) }));
    dlg.close(); toast('Double star day saved');
  },
  async squares(d) {
    const list = Array.from({ length: 16 }, (_, i) => d[`s${i}`].trim());
    if (list.some(s => !s)) throw new Say('Every square needs something in it.');
    await newRules(store.set(P('bingo/squares'), list));
    dlg.close(); toast('Squares saved');
  },
  async claim(d, form) {
    const id = form.dataset.x, text = d.reason?.trim();
    if (!S.party.bounties?.[id]) throw new Say('That bounty is already gone.');
    if (S.owner) { await payBounty(id, d.board, newId(), S.members[store.uid]?.name || me.name); dlg.close(); return; }
    await newRules(sendTip({ kind: 'bounty', board: d.board, event: id, ...(text && { text }) }, myName(d)));
    dlg.close(); toast('Claim sent to the owner');
  },
  async apology(d, form) {
    const end = s => s.trim().replace(/[.!]+$/, '');
    const text = `I am sorry about “${end(d.crime)}”. ${d.defense.trim() ? `In my defense, ${end(d.defense)}. ` : ''}From now on I promise to ${end(d.vow)}.`;
    await newRules(sendTip({ kind: 'apology', board: form.dataset.b, text: text.slice(0, 300) }, myName(d)));
    dlg.close(); toast('Apology sent. Await judgment.');
  },
  async board(d, form) {
    const bid = form.dataset.b || newId(), name = d.name.trim();
    if (!name) throw new Say('Give them a name first.');
    const reward = d.reward.trim();
    await store.set(P(`boards/${bid}`), { name, face: d.face, foil: d.foil, goal: +d.goal, ...(reward && { reward }), created: S.party.boards?.[bid]?.created || store.now() });
    dlg.close();
  },
  async photo(d, form) {
    const canvas = $('#crop'), bid = form.dataset.b;
    if (!canvas.dataset.ready) throw new Say('Choose a photo first.');
    let data, quality = .85;
    do { data = canvas.toDataURL('image/jpeg', quality); quality -= .15; } while (data.length > 80000 && quality > .2);
    await newRules(store.set(`photos/${S.pid}/${bid}`, data));
    dlg.close(); toast('Photo saved');
  },
  async settings(d) {
    const name = d.name.trim(); if (!name) throw new Say('The party needs a name.');
    await store.update(P('meta'), { name, tips: !!d.tips });
    dlg.close();
  },
  async wheel(_, form) {
    const list = [...form.querySelectorAll('.wrow')].map(row => {
      const text = $('[name=text]', row).value.trim(), label = $('[name=label]', row).value.trim();
      // No label: as many whole words as fit in 12 characters.
      const short = text.length <= 12 ? text : text.slice(0, 13).replace(/\s+\S*$/, '').slice(0, 12);
      if (!text && label) throw new Say(`“${label}” needs a sentence.`);
      return { label: label || short, text };
    }).filter(w => w.text);
    if (list.length < 2) throw new Say('The wheel needs at least 2 sentences.');
    await newRules(store.set(P('wheel'), list));
    dlg.close(); toast('Wheel saved');
  },
  async accept(d) {
    const { pid } = S, key = invitation(pid), name = d.name.trim();
    if (!name) throw new Say('Add your name first, so people know who gave the stars.');
    try { await store.set(`admins/${pid}/${store.uid}`, key); }
    catch (e) { throw denied(e) ? new Say('This owner link has been turned off. Ask an owner to send you a new one.') : e; }
    me.parties[pid] = { ...me.parties[pid], name: S.party.meta.name, key }; me.name = name; saveMe();
    dropInvitation();
    store.set(`members/${pid}/${store.uid}`, { name, at: S.members[store.uid]?.at || store.now() }).catch(failed);
    S.owner = true; render(); watchInbox(); toast('You’re an owner now. Go give some stars!');
  },
  async unlock(d) {
    if (d.key.includes('#/p/') && !/[?&]owner=/i.test(d.key)) throw new Say('That’s the guest link. Ask an owner for the owner link instead.');
    const key = readKey(d.key), { pid } = S;
    try { await claim(pid, key); }
    catch (e) { throw denied(e) ? new Error('That key doesn’t open this party.') : e; }
    me.parties[pid] = { ...me.parties[pid], key }; saveMe();
    ownerName(d); dlg.close(); watchInbox(); toast('You’re an owner now');
  },
};

document.addEventListener('submit', async e => {
  const form = e.target.closest('[data-form]'); if (!form) return;
  e.preventDefault();
  const go = $('button:not([type=button])', form), err = $('.err', form);
  go.disabled = true; if (err) err.textContent = '';
  try { await forms[form.dataset.form](Object.fromEntries(new FormData(form)), form); }
  catch (x) {
    const msg = x.code || denied(x) ? 'That was refused. Reload the page and try again.' : x.message;
    err ? err.textContent = msg : toast(msg);
  }
  go.disabled = false;
});

// ---- Clicks ----
const acts = {
  close: () => dlg.close(),
  add: () => boardDialog(),
  edit: d => boardDialog(d.b),
  photo(d) {
    const name = esc(S.party.boards[d.b].name), had = photoOf(d.b), size = 320;
    open(`<form data-form="photo" data-b="${esc(d.b)}"><h2>${name}’s photo</h2>
      <div><label for="f-photo">Choose a photo</label><input id="f-photo" type="file" accept="image/*"></div>
      <div id="cropper" class="stack" hidden><div class="crop"><canvas id="crop" width="${size}" height="${size}" role="img" aria-label="Preview of the photo"></canvas></div>
        <p class="hint">Drag the photo to line up the face inside the circle.</p>
        ${[['zoom', 'Zoom', 0], ['x', 'Left and right', 500], ['y', 'Up and down', 500]].map(([k, label, v]) => `<div><label for="c-${k}">${label}</label><input id="c-${k}" type="range" min="0" max="1000" value="${v}"></div>`).join('')}</div>
      <p class="hint">Anyone with the party link can see this photo. It’s shrunk before it’s saved, and hidden details like where it was taken are left out.</p>
      ${buttons('Save photo')}${had ? `<button type="button" class="link danger" data-act="photo-drop" data-b="${esc(d.b)}">Remove photo</button>` : ''}</form>`);
    const canvas = $('#crop'), g = canvas.getContext('2d'), at = k => $(`#c-${k}`), err = $('.err', dlg);
    let img, scale;
    const draw = () => {
      if (!img) return;
      scale = size / Math.min(img.width, img.height) * (1 + at('zoom').value / 1000 * 3);
      const w = img.width * scale, h = img.height * scale;
      g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
      g.drawImage(img, (size - w) * at('x').value / 1000, (size - h) * at('y').value / 1000, w, h);
    };
    $('#cropper').addEventListener('input', draw);
    $('#f-photo').onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      const url = URL.createObjectURL(file), full = new Image();
      err.textContent = '';
      try {
        full.src = url; await full.decode();
        const k = Math.min(1, 1400 / Math.max(full.naturalWidth, full.naturalHeight)); // big camera photos make dragging slow
        const small = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(full.naturalWidth * k)), height: Math.max(1, Math.round(full.naturalHeight * k)) });
        small.getContext('2d').drawImage(full, 0, 0, small.width, small.height);
        img = small; canvas.dataset.ready = '1'; $('#cropper').hidden = false;
        at('zoom').value = 0; at('x').value = at('y').value = 500; draw();
      } catch { err.textContent = 'That file didn’t open as a photo. Try a JPEG or PNG.'; }
      URL.revokeObjectURL(url);
    };
    let from;
    canvas.onpointerdown = e => { from = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); };
    canvas.onpointerup = canvas.onpointercancel = () => { from = null; };
    canvas.onpointermove = e => {
      if (!from) return;
      const k = size / canvas.clientWidth;
      for (const [axis, moved, length] of [['x', e.clientX - from[0], img.width], ['y', e.clientY - from[1], img.height]]) {
        const spare = length * scale - size;
        if (spare > 1) at(axis).value = +at(axis).value - moved * k / spare * 1000;
      }
      from = [e.clientX, e.clientY]; draw();
    };
  },
  async 'photo-drop'(d) { dlg.close(); await newRules(store.set(`photos/${S.pid}/${d.b}`, null)); toast('Photo removed'); },
  settings: settingsDialog,
  theme() {
    const party = S.pid && S.party, on = me.theme || (party ? '' : 'classroom');
    const tile = (id, label, src) => `<label><input type="radio" name="theme" value="${id}" ${id === on ? 'checked' : ''}><img src="${scenePic(src, '-small')}" alt="" width="280" height="120">${label}</label>`;
    const shown = THEMES[party?.theme] ? party.theme : 'classroom';
    open(`<form data-form="theme"><h2>Pick a theme</h2><div class="picks looks">
      ${party ? tile('', 'Same as the party', shown) : ''}${Object.entries(THEMES).map(([id, t]) => tile(id, t.name, id)).join('')}</div>
      <div class="pin">${party && S.owner ? '<label class="check"><input type="checkbox" name="all"> Make this the theme for the whole party</label>' : ''}
      <p class="hint">${party && S.owner ? 'Leave the box empty to change only this device.' : 'This only changes how it looks on this device.'}</p>${buttons('Use this theme')}</div></form>`);
  },
  mute() { me.mute = !me.mute; saveMe(); render(); if (!me.mute) play('star'); },
  people() {
    const list = rows(S.members).sort((a, b) => a.at - b.at);
    open(`<div class="stack"><h2>People at the party</h2><ul>${list.map(p => `<li class="item"><div><strong>${esc(p.name)}</strong><small>Joined ${ago(p.at)}</small></div>${p.id === store.uid ? '<span class="hint">You, on this device</span>' : `<button data-act="person-drop" data-u="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">Remove</button>`}</li>`).join('')}</ul>
      <p class="hint">Someone may be listed twice if they use two devices.</p><div class="row end"><button data-act="close">Close</button></div></div>`);
  },
  'person-drop': d => confirmDialog(`Remove ${esc(S.members[d.u]?.name || 'this person')}?`, 'They come off the party list, and their stars and entries stay on the record. They can still open the party link and join again. If they have the owner key, change it in Settings too.', 'Remove', 'person-yes', `data-u="${esc(d.u)}"`),
  async 'person-yes'(d) {
    const name = S.members[d.u]?.name || 'They';
    dlg.close();
    await newRules(store.set(`members/${S.pid}/${d.u}`, null));
    toast(`${name} removed from the party`);
  },
  give: d => giveDialog(d.b, d.kind),
  tip: d => giveDialog(d.b, 'strike', true),
  chip: (d, el) => { const i = $('#' + (d.to || 'f-reason')); i.value = el.textContent; i.focus(); },
  copy: d => copy(d.text),
  appeal: d => open(`<form data-form="appeal" data-b="${esc(d.b)}" data-e="${esc(d.e)}"><h2>Appeal this decision</h2>
    <p>“${esc(S.party.events[d.e]?.reason || 'No reason given')}”</p>
    <div><label for="f-reason">Your defense <span class="hint">(optional)</span></label><input id="f-reason" name="reason" maxlength="140" autocomplete="off"><div class="chips"><button type="button" class="gold" data-act="excuse">Make up an excuse</button>${chips('appeal')}</div></div>${nameField()}${buttons('File appeal')}</form>`),
  unlock: () => open(`<form data-form="unlock"><h2>Become an owner</h2><p>Owners can give stars, add parents and change the settings.</p>
    <p>The easy way: ask an owner to tap <strong>Invite people</strong> and send you an <strong>owner link</strong>. Or paste the link or the owner key here.</p>
    <div><label for="f-key">Owner link or key</label><input id="f-key" name="key" required autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="STAR-XXXX-XXXX-XXXX-XXXX"></div>${nameField()}${buttons('Become an owner')}</form>`),
  'just-look': () => { dropInvitation(); app.innerHTML = ''; render(); },
  share() {
    const url = partyLink(S.pid), send = to => navigator.share ? `<button data-act="send" data-to="${to}">Send…</button>` : '';
    open(`<div class="stack"><h2>Invite people</h2>${store.shared ? '' : '<p class="notice">Practice mode: these links only work in this browser.</p>'}
      ${S.owner ? '<h3>To look and play along</h3>' : ''}<p>Anyone with this link can join and look. They can’t change the boards.</p>
      <p class="key">${esc(url)}</p><div class="row">${send('guest')}<button class="gold" data-act="copy" data-text="${esc(url)}">Copy ${S.owner ? 'guest link' : 'link'}</button></div>
      ${S.owner ? `<h3>To help run the party</h3><p>This link opens a page where they add their name and become an owner, just like you.</p>
      <div class="row">${send('owner')}<button class="gold" id="copy-owner" data-act="copy" data-text="${esc(ownerLink(S.pid))}">Copy owner link</button></div>
      <p class="hint">Anyone who opens the owner link can become an owner, so don’t post it in the family group chat. Changing the key in Settings turns the link off, but it also locks out your co-owners until you send them a new one.</p>` : ''}
      <div class="row end"><button data-act="close">Close</button></div></div>`);
  },
  send: d => navigator.share(d.to === 'owner' ? { title: S.party.meta.name, text: `Help me run ${S.party.meta.name}. This link makes you an owner:`, url: ownerLink(S.pid) }
    : { title: S.party.meta.name, text: 'You’re being graded.', url: partyLink(S.pid) }).catch(() => {}),
  erase(d) {
    const { id, ...old } = { id: d.e, ...S.party.events[d.e] };
    store.set(P(`events/${id}`), null).catch(failed);
    toast('Erased from the record', 'Undo', () => store.set(P(`events/${id}`), old).catch(failed));
  },
  reward(d) {
    const b = boardStats(d.b), id = newId(), by = S.members[store.uid]?.name || me.name;
    addEvent(id, { board: d.b, type: 'reward', value: -b.goal, reason: b.reward || 'Bragging rights', ...(by && { by }) }).catch(failed);
    toast(`${plural(b.goal, 'star')} cashed in`, 'Undo', () => store.set(P(`events/${id}`), null).catch(failed));
  },
  async accept(d) {
    const [uid, slot] = d.t.split('/'), t = S.inbox[uid]?.[slot]; if (!t) return;
    if (t.kind === 'appeal') {
      if (S.party.events?.[t.event]?.type === 'strike') await store.update(P(`events/${t.event}`), { type: 'overturned', value: 0 });
    } else if (t.kind === 'bounty') { await payBounty(t.event, t.board, `t${uid.slice(0, 12)}${slot}${t.at}`, t.from); return;
    } else if (t.kind === 'apology') {
      await addEvent(`t${uid.slice(0, 12)}${slot}${t.at}`, { board: t.board, type: 'star', value: 0.5, reason: `Apology accepted: ${t.text}`.replace(/^(.{139}).{2,}$/, '$1…'), by: t.from });
    } else await addEvent(`t${uid.slice(0, 12)}${slot}${t.at}`, { // same tip, same id: a double click can't count twice
      board: t.board, type: t.kind, value: KINDS[t.kind].value, ...(t.text && { reason: t.text }), by: t.from });
    await store.set(`inbox/${S.pid}/${d.t}`, null);
  },
  toss: d => store.set(`inbox/${S.pid}/${d.t}`, null),
  'remove-board': d => confirmDialog(`Remove ${esc(S.party.boards[d.b].name)}?`, 'Their stars and whole record go too. This can’t be undone.', 'Remove', 'remove-board-yes', `data-b="${esc(d.b)}"`),
  async 'remove-board-yes'(d) {
    const patch = { [`boards/${d.b}`]: null, [`cards/${d.b}`]: null };
    rows(S.party.events).filter(e => e.board === d.b).forEach(e => patch[`events/${e.id}`] = null);
    dlg.close();
    await store.set(`photos/${S.pid}/${d.b}`, null).catch(() => {}); // before the board goes
    await store.update(`parties/${S.pid}`, patch);
  },
  'end-party': () => confirmDialog('End this party?', 'Every board and record is deleted for everyone. This can’t be undone.', 'End party', 'end-party-yes'),
  async 'end-party-yes'() {
    const { pid } = S;
    await store.set(`inbox/${pid}`, null);
    await store.set(`reactions/${pid}`, null).catch(() => {}); // refused if the newest rules aren't published
    await store.set(`photos/${pid}`, null).catch(() => {});
    await store.set(`predictions/${pid}`, null).catch(() => {});
    await store.set(`members/${pid}`, null);
    await store.set(`parties/${pid}`, null);
    delete me.parties[pid]; saveMe(); location.hash = '#/';
  },
  rotate: () => confirmDialog('Change the owner key?', 'Co-owners using the old key lose access until you give them the new one.', 'Change key', 'rotate-yes'),
  async 'rotate-yes'() {
    const key = newKey(), { pid } = S, old = me.parties[pid].key;
    // Remember the new key first: if the connection drops halfway we can still get back in.
    me.parties[pid].key = key; saveMe();
    try { await store.set(`secrets/${pid}`, key); } catch (e) { me.parties[pid].key = old; saveMe(); throw e; }
    await store.set(`admins/${pid}/${store.uid}`, key);
    watchInbox();
    keyDialog(key, 'New owner key');
  },
  lock: () => confirmDialog('Lock this device?', 'It goes back to view-only here. You’ll need the owner key to unlock it, so save it first.', 'Lock', 'lock-yes'),
  async 'lock-yes'() {
    await store.set(`admins/${S.pid}/${store.uid}`, null);
    delete me.parties[S.pid].key; saveMe();
    dlg.close(); S.owner = false; S.inbox = {}; watchInbox(); render();
  },
  async report(d) {
    const facts = cardFacts(d.b), start = facts.words;
    await editableImage(`${facts.b.name}’s report card`, 'report-card.png', words => reportCard(facts, words), start, start, [
      ['grade', 'Grade', 3], ['title', 'Under their name', 40], ['comments', 'Teacher’s comments', 400, 'One per line. Start a line with − to make it red.'], ['signed', 'Sign-off', 50]]);
  },
  async gazette() {
    const boards = Object.keys(S.party.boards).map(boardStats), news = gazette(boards, S.party.meta.name), saved = S.party.gazette;
    const current = saved && saved.at > Date.now() - 7 * DAY && saved; // an edited edition stays up for a week
    const photo = current ? current.photo : news.photo;
    await editableImage('The Gazette', 'gazette.png', words => gazettePage(words, photo), { ...news.words, ...current?.words }, news.words, [
      ['masthead', 'Newspaper name', 50], ['headline', 'Headline', 110], ['caption', 'Photo caption', 90], ['story', 'Main story', 330, ''], ['second', 'Second headline', 70], ['story2', 'Second story', 180, ''], ['weather', 'Weather', 80], ['ads', 'Classifieds', 90]],
    words => store.set(P('gazette'), { at: store.now(), photo, words }));
  },
  async card(d) {
    const fresh = cardWords(d.b), start = { ...fresh, ...S.party.cards?.[d.b] };
    await editableImage(`${S.party.boards[d.b].name}’s trading card`, 'trading-card.png', words => tradingCard(d.b, words), start, fresh, [
      ['nick', 'Nickname', 40], ...[0, 1, 2, 3].flatMap(i => [[`l${i}`, `Stat ${i + 1}`, 16], [`v${i}`, `Stat ${i + 1} score, 0 to 99`, 2]]), ['power', 'Special move', 120, '']],
    words => store.set(P(`cards/${d.b}`), words));
  },
  async guess(d) {
    const mine = Object.values(S.guesses?.[store.uid] || {}).sort((a, b) => b.at - a.at)[0];
    if (mine?.board === d.b && document.getElementById(`g-${d.b}`)?.getAttribute('aria-pressed') === 'true') return;
    await store.set(`predictions/${S.pid}/${store.uid}/${newId()}`, { board: d.b, at: store.now() });
  },
  double() {
    const cur = S.party.double?.date >= today() ? S.party.double : null;
    open(`<form data-form="double"><h2>Double star day</h2><p>Every star added or removed that day counts twice.</p>
      <div><label for="f-date">Day</label><input id="f-date" name="date" type="date" required min="${today()}" value="${esc(cur?.date || today())}"></div>
      <div><label for="f-occasion">Occasion <span class="hint">(optional)</span></label><input id="f-occasion" name="label" maxlength="30" value="${esc(cur?.label)}" autocomplete="off">
      <div class="chips">${nextHolidays().map(h => `<button type="button" data-act="holiday" data-date="${h.date}" data-name="${h.name}">${h.name}</button>`).join('')}</div></div>
      ${buttons('Save the day')}${cur ? '<button type="button" class="link danger" data-act="double-off">Cancel this double star day</button>' : ''}</form>`);
  },
  holiday: d => { $('#f-date').value = d.date; $('#f-occasion').value = d.name; },
  async 'double-off'() { dlg.close(); await store.set(P('double'), null); toast('Double star day canceled'); },
  certificate: d => imageDialog(honor(), 'parent-of-the-month.png', () => certificate(+d.back)),
  recap: () => imageDialog(`${recapYear()} in review`, 'year-in-review.png', yearCard),
  wheel(d) {
    onWheel = wheelList();
    const n = onWheel.length, step = 360 / n, colors = ['#FFC928', '#7DB9FF', '#FF9A8A', '#8FE09A'];
    const at = deg => { const a = (deg - 90) * Math.PI / 180; return `${(100 + 96 * Math.cos(a)).toFixed(2)} ${(100 + 96 * Math.sin(a)).toFixed(2)}`; };
    open(`<div class="stack"><h2>${pic('wheel')} Wheel of Consequences</h2><p>${esc(S.party.boards[d.b].name)} is grounded. One spin, no appeals.</p>
      <div class="wheel"><svg viewBox="0 0 200 200" aria-hidden="true"><g id="disc">${onWheel.map(([label], i) => `<path d="M100 100L${at((i - .5) * step)}A96 96 0 0 1 ${at((i + .5) * step)}Z" fill="${colors[i === n - 1 && n % 4 === 1 ? 1 : i % 4]}" stroke="#16294A" stroke-width="2"/>
        <text transform="rotate(${i * step - 90} 100 100)" x="180" y="104" text-anchor="end">${esc(label)}</text>`).join('')}<circle cx="100" cy="100" r="11" fill="#fff" stroke="#16294A" stroke-width="2"/></g><path d="M90 -7h20l-10 19z" fill="#C92A1C" stroke="#16294A" stroke-width="2" stroke-linejoin="round"/></svg></div>
      <p id="verdict" class="verdict" role="status"></p><div class="row end"><button id="wheel-edit" data-act="wheel-edit">Edit sentences</button><button data-act="close">Close</button><button class="gold" data-act="spin" data-b="${esc(d.b)}">Spin</button></div></div>`);
  },
  async spin(d, el) {
    el.disabled = true;
    $('#wheel-edit')?.remove();
    const list = onWheel, alphabet = 'abcdefghijkl'.slice(0, list.length);
    const i = alphabet.indexOf(pick(alphabet, 1)), path = P(`events/${newId()}`), by = S.members[store.uid]?.name || me.name;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const disc = $('#disc'), end = 360 * 6 - i * (360 / list.length);
    disc.style.transform = `rotate(${end}deg)`;
    if (!calm) disc.animate([{ transform: 'rotate(0)' }, { transform: `rotate(${end}deg)` }], { duration: 3600, easing: 'cubic-bezier(.12,.7,.1,1)' });
    // Counts even if the dialog is closed mid-spin. No dodging.
    await new Promise(r => setTimeout(r, calm ? 0 : 3700));
    if ($('#verdict')) $('#verdict').textContent = list[i][1];
    if (el.isConnected) el.remove();
    await store.set(path, { at: store.now(), board: d.b, type: 'reward', value: 0, reason: list[i][1], ...(by && { by }) });
  },
  'wheel-edit': () => open(`<form data-form="wheel" novalidate><h2>Wheel sentences</h2><p>Between 2 and 12. Leave “On the wheel” blank to use the first few words.</p>
    <ul id="wrows">${wheelList().map(wheelRow).join('')}</ul>
    <div class="row"><button type="button" id="wheel-add" data-act="wheel-add">Add a sentence</button>${S.party.wheel ? '<button type="button" class="link" data-act="wheel-reset">Bring back the originals</button>' : ''}</div>${buttons('Save wheel')}</form>`),
  'wheel-add'() {
    const list = $('#wrows');
    if (list.children.length < 12) { list.insertAdjacentHTML('beforeend', wheelRow()); $('input', list.lastElementChild).focus(); }
    $('#wheel-add').disabled = list.children.length >= 12;
  },
  'wheel-drop'(_, el) { el.closest('li').remove(); $('#wheel-add').disabled = false; $('#wheel-add').focus(); },
  async 'wheel-reset'() { await store.set(P('wheel'), null); dlg.close(); toast('The original sentences are back'); },
  bounty: () => open(`<form data-form="bounty"><h2>Post a bounty</h2><div><label for="f-text">Challenge</label><input id="f-text" name="text" maxlength="100" required autocomplete="off" placeholder="Find the remote without calling anyone">
    <div class="chips">${['Send a photo that isn’t blurry', 'Go one whole dinner with no phone', 'Fix their own Wi-Fi', 'Say “you were right” out loud'].map(t => `<button type="button" data-act="chip" data-to="f-text">${t}</button>`).join('')}</div></div>
    <fieldset><legend>Worth</legend><div class="picks worth">${[0.5, 1, 2, 3].map(v => `<label><input type="radio" name="value" value="${v}" ${v === 1 ? 'checked' : ''}>${plural(v, 'star')}</label>`).join('')}</div></fieldset>${buttons('Post it')}</form>`),
  async 'bounty-drop'(d) {
    const old = S.party.bounties[d.x];
    await store.set(P(`bounties/${d.x}`), null);
    toast('Bounty removed', 'Undo', () => store.set(P(`bounties/${d.x}`), old).catch(failed));
  },
  claim: d => open(`<form data-form="claim" data-x="${esc(d.x)}"><h2>${S.owner ? 'Award this bounty' : 'Claim this bounty'}</h2><p>“${esc(S.party.bounties[d.x].text)}”, worth ${plural(S.party.bounties[d.x].value, 'star')}</p>
    <div><label for="f-board">Who did it?</label><select id="f-board" name="board">${rows(S.party.boards).sort((a, b) => a.created - b.created).map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}</select></div>
    ${S.owner ? '' : `<div><label for="f-reason">Proof <span class="hint">(optional)</span></label><input id="f-reason" name="reason" maxlength="140" autocomplete="off" placeholder="Ask anyone, they all saw it"></div>${nameField()}`}${buttons(S.owner ? 'Pay up' : 'Send claim')}</form>`),
  apologize(d) {
    const crimes = [...new Set(boardStats(d.b).events.filter(e => e.type === 'strike' && e.reason).map(e => e.reason))].slice(0, 5);
    open(`<form data-form="apology" data-b="${esc(d.b)}"><h2>${pic('letter')} Letter of apology</h2><p>If an owner accepts it, ${esc(S.party.boards[d.b].name)} earns back half a star.</p>
      <div><label for="f-crime">I am sorry about…</label><input id="f-crime" name="crime" maxlength="90" required autocomplete="off">${crimes.length ? `<div class="chips">${crimes.map(c => `<button type="button" data-act="chip" data-to="f-crime">${esc(c)}</button>`).join('')}</div>` : ''}</div>
      <div><label for="f-defense">In my defense… <span class="hint">(optional)</span></label><input id="f-defense" name="defense" maxlength="80" autocomplete="off"></div>
      <div><label for="f-vow">From now on I promise to…</label><input id="f-vow" name="vow" maxlength="75" required autocomplete="off"><div class="chips">${['ask before giving advice', 'text back in full sentences', 'leave the thermostat alone', 'hold the phone at arm’s length'].map(t => `<button type="button" data-act="chip" data-to="f-vow">${t}</button>`).join('')}</div></div>
      ${nameField()}${buttons('Beg for forgiveness')}</form>`);
  },
  excuse() { const i = $('#f-reason'); i.value = excuse(); i.focus(); },
  wanted: d => imageDialog('Wanted poster', 'wanted.png', () => wantedPoster(d.e)),
  versus() {
    const list = Object.keys(S.party.boards).map(boardStats).sort((a, b) => b.score - a.score);
    const select = (id, sel) => `<select id="${id}" aria-label="${id === 'v-a' ? 'First' : 'Second'} parent">${list.map((b, i) => `<option value="${esc(b.id)}" ${i === sel ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>`;
    open(`<div class="stack"><h2>Head to head</h2><div class="versus">${select('v-a', 0)}<strong>vs.</strong>${select('v-b', 1)}</div><div id="tape"></div><div class="row end"><button data-act="close">Close</button></div></div>`);
    const show = () => {
      const [a, b] = ['v-a', 'v-b'].map(id => list.find(x => x.id === $('#' + id).value)), ta = tape(a), tb = tape(b);
      let wa = 0, wb = 0;
      const body = ta.map(([label, x, more], i) => {
        const y = tb[i][1], left = x !== y && (x > y) === more, right = x !== y && !left; wa += left; wb += right;
        return `<tr><td class="${left ? 'win' : ''}">${fmt(x)}</td><th scope="row">${label}</th><td class="${right ? 'win' : ''}">${fmt(y)}</td></tr>`;
      }).join('');
      $('#tape').innerHTML = a.id === b.id ? '<p>Pick two different parents. They can’t fight themselves.</p>'
        : `<div class="corner">${mascot(a.face, a.foil, wa >= wb ? 'joy' : 'sad', false, a.photo)}${mascot(b.face, b.foil, wb >= wa ? 'joy' : 'sad', false, b.photo)}</div><table><thead class="sr"><tr><th>${esc(a.name)}</th><th>Category</th><th>${esc(b.name)}</th></tr></thead><tbody>${body}</tbody></table>
          <p class="verdict" role="status">${wa === wb ? `A draw, ${wa} to ${wb}` : `${esc((wa > wb ? a : b).name)} wins, ${Math.max(wa, wb)} to ${Math.min(wa, wb)}`}</p>`;
    };
    $('#v-a').onchange = $('#v-b').onchange = show; show();
  },
  deal: () => newRules(store.set(P('bingo'), { squares: newSquares(Object.values(S.party.bingo?.squares || {})) })),
  squares: () => open(`<form data-form="squares"><h2>Edit squares</h2><p>Swap in your family’s classics. Stars already on the card stay put.</p>
    <ol class="sqs">${Array.from({ length: 16 }, (_, i) => `<li><label for="e-${i}">Row ${Math.floor(i / 4) + 1}, square ${i % 4 + 1}</label><input id="e-${i}" name="s${i}" maxlength="40" required value="${esc(S.party.bingo.squares[i])}" autocomplete="off"></li>`).join('')}</ol>${buttons('Save squares')}</form>`),
  redeal: () => confirmDialog('Deal a new card?', 'The current card and its stars are cleared for everyone. Squares you wrote yourself stay in the mix.', 'Deal', 'redeal-yes'),
  async 'redeal-yes'() { dlg.close(); await acts.deal(); },
  mark: d => store.set(P(`bingo/marks/${d.i}`), S.party.bingo.marks?.[d.i] ? null : S.members[store.uid]?.name || me.name || 'Owner'),
  'react-pick': d => open(`<div class="stack"><h2>React</h2><div class="row emoji">${Object.entries(REACTIONS).map(([k, emoji]) => `<button data-act="react" data-e="${esc(d.e)}" data-k="${k}" aria-label="${k}">${emoji}</button>`).join('')}</div><div class="row end"><button data-act="close">Cancel</button></div></div>`),
  async react(d) {
    const mine = S.reactions?.[d.e]?.[store.uid];
    if (dlg.open) dlg.close();
    await store.set(`reactions/${S.pid}/${d.e}/${store.uid}`, mine === d.k ? null : d.k);
  },
};

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  try { await acts[el.dataset.act](el.dataset, el); } catch (x) { console.error(x); failed(x); }
});
dlg.addEventListener('change', e => {
  if (e.target.name === 'kind') $('#chips').innerHTML = chips(e.target.value);
  if (e.target.name === 'foil') $('#faces').querySelectorAll('label').forEach(l => $('svg', l).outerHTML = mascot($('input', l).value, e.target.value));
});

// ---- Go ----
$('#sprites').innerHTML = SPRITES;
$('#version').textContent = `Version ${VERSION}, updated ${UPDATED}`;
try {
  store = await openStore();
  addEventListener('hashchange', route);
  await route();
} catch (e) {
  console.error(e);
  app.innerHTML = '<p class="loading">Couldn’t reach the star chart. Check your connection and reload. If you just set this up, check config.js and that Anonymous sign-in is turned on.</p>';
}
