import { openStore } from './store.js';
import { mascot, mascotFile, moodFor, icon, FACES, FOILS, SPRITES } from './art.js';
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
  reward: { label: 'Reward handed over', value: 0, art: 'gift' },
};
const kindOf = e => Object.entries(KINDS).find(([id, k]) => (k.type || id) === e.type && k.value === e.value)?.[1] || KINDS[e.type] || KINDS.star;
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
  return path.split('/');
}

// ---- Live state for the party on screen ----
let store, stops = [], stopInbox = () => {};
let S = {};
const isOwner = () => S.owner;
const rows = obj => Object.entries(obj || {}).map(([id, v]) => ({ id, ...v }));

function boardStats(bid) {
  const board = S.party.boards[bid];
  const events = rows(S.party.events).filter(e => e.board === bid).sort((a, b) => b.at - a.at);
  const score = events.reduce((n, e) => n + e.value, 0);
  const title = score < 0 ? 'Grounded'
    : !events.length ? 'New student'
    : score === 0 ? 'Back to square one'
    : score < 5 ? 'Showing promise'
    : score < 10 ? 'A pleasure to have in class'
    : score < 20 ? 'Teacher’s pet' : 'Fridge material';
  return { ...board, id: bid, events, score, title, mood: moodFor(score, board.goal) };
}

// ---- Routing ----
async function route() {
  stops.forEach(f => f()); stops = []; stopInbox(); stopInbox = () => {};
  if (dlg.open) dlg.close();
  const [, p, pid, , bid] = readAddress();
  scrollTo(0, 0);
  if (p !== 'p' || !/^[a-z0-9]{10}$/.test(pid || '')) { S = {}; return renderHome(); }
  const mine = S = { pid, bid, owner: false, party: undefined, members: {}, inbox: {} };
  app.innerHTML = '<p class="loading">Finding the party…</p>';
  setTimeout(() => {
    if (S === mine && S.party === undefined && $('.loading')) $('.loading').textContent = 'Still looking. Check your internet connection.';
  }, 8000);
  const fail = () => { if (S === mine) app.innerHTML = '<p class="loading">This party would not open. Reload to try again.</p>'; };
  stops.push(store.watch(`parties/${pid}`, v => onParty(v), fail));
  stops.push(store.watch(`members/${pid}`, v => { S.members = v || {}; render(); }));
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
  for (const bid of Object.keys(S.fresh)) {
    const b = party.boards?.[bid] && boardStats(bid);
    if (b && b.score >= b.goal && b.score - S.fresh[bid] < b.goal) burst(document.getElementById(`c-${bid}`));
  }
  S.fresh = {};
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
  const list = Object.entries(me.parties);
  paint(`${practiceNote()}
  <header class="hero"><div><h1>Raising Parents</h1><p>Gold star charts for the people who raised you. They’re doing their best.</p></div>${mascot('specs', 'gold')}</header>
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
  </div>`);
}

function render() {
  if (!S.pid || S.party === undefined) return;
  tagAddress();
  if (S.party === null) {
    return paint(`<section class="paper empty">${mascot('shades', 'silver')}<h2>No party here</h2>
      <p>The link may be missing a letter, or the owner ended the party.</p><p><a class="btn" href="#/" style="margin-top:16px">Back to start</a></p></section>`, 'No party here');
  }
  const { meta } = S.party, boards = Object.keys(S.party.boards || {});
  if (S.bid && !S.party.boards?.[S.bid]) { location.hash = `#/p/${S.pid}`; return; }
  const joined = S.members[store.uid];
  const people = rows(S.members).sort((a, b) => a.at - b.at);
  const header = `${practiceNote()}<header class="top">
    <a class="crumb" href="${S.bid ? `#/p/${S.pid}` : '#/'}">← ${S.bid ? esc(meta.name) : 'All parties'}</a>
    ${S.bid ? '' : `<h1>${esc(meta.name)}</h1>
    <div class="row">${S.owner ? '<span class="badge">Owner</span>' : ''}
      <button id="b-share" data-act="share">Invite people</button>
      ${S.owner ? '<button id="b-add" data-act="add">Add a parent</button><button id="b-set" data-act="settings">Settings</button>' : ''}</div>
    ${people.length ? `<p class="party-people">At the party: ${people.map(p => esc(p.name)).join(', ')}</p>` : ''}`}
  </header>
  ${joined ? '' : `<form class="paper row" data-form="hello" style="margin-bottom:22px;align-items:end">
    <div class="grow"><label for="hi">Join the party as</label><input id="hi" name="name" maxlength="24" required value="${esc(me.name)}" autocomplete="given-name"></div><button class="gold">Join</button></form>`}`;

  let body;
  if (S.bid) {
    const b = boardStats(S.bid);
    body = `<div class="charts solo">${chart(b, true)}</div>${log(b)}`;
  } else {
    const stats = boards.map(boardStats).sort((a, b) => b.score - a.score || a.created - b.created);
    body = inbox() + (stats.length ? `<div class="charts">${stats.map(b => chart(b)).join('')}</div>`
      : `<section class="paper empty">${mascot('specs', 'gold')}<h2>No parents enrolled</h2>
        <p>${S.owner ? 'Add one and start handing out stars.' : 'The owner hasn’t added anyone yet.'}</p>
        ${S.owner ? '<button class="gold" id="b-add2" data-act="add">Add a parent</button>' : ''}</section>`);
  }
  const foot = `<footer class="foot">${S.owner ? '' : 'Only owners can give stars. <button class="link" id="b-key" data-act="unlock">Enter owner key</button>'}${window.isIOS && !installed && joined ? '<p>To keep this party on your home screen, tap Share, then Add to Home Screen.</p>' : ''}</footer>`;
  // Don't yank a half-typed name away when someone else's update arrives.
  const typed = $('#hi')?.value;
  paint(header + body + foot, S.bid ? S.party.boards[S.bid].name : meta.name);
  if (typed && $('#hi')) $('#hi').value = typed;
}

function chart(b, solo) {
  const filled = Math.max(0, Math.min(b.score, b.goal)), fresh = S.fresh?.[b.id] || 0;
  const slots = Array.from({ length: b.goal }, (_, i) => i < filled
    ? `<li class="${i + 1 > filled - fresh ? 'new' : ''}"><svg class="on"><use href="#s-${filled - i < 1 ? 'half' : 'star'}"/></svg></li>`
    : '<li><svg><use href="#s-slot"/></svg></li>').join('');
  const last = b.events[0], met = b.score >= b.goal, reward = b.reward ? esc(b.reward) : 'Bragging rights';
  const left = b.goal - b.score;
  return `<article class="paper chart" id="c-${esc(b.id)}">
    <div class="who">${mascot(b.face, b.foil, b.mood)}<div><h2>${solo ? esc(b.name) : `<a href="#/p/${S.pid}/b/${esc(b.id)}">${esc(b.name)}</a>`}</h2><p>${b.title}</p></div>
      <p class="score">${fmt(b.score)}<small>${b.score && Math.abs(b.score) <= 1 ? 'star' : 'stars'}</small></p></div>
    <ol class="grid" aria-hidden="true" style="--cols:${b.goal > 20 ? 10 : 5}">${slots}</ol>
    <p class="goal ${met ? 'met' : ''}">${met ? `<strong>Earned:</strong> ${reward}` : `${plural(left, 'more star')} until: <strong>${reward}</strong>`}</p>${b.score < 0 ? '\n    <p class="stamp" aria-hidden="true">GROUNDED</p>' : ''}
    ${solo ? '' : `<p class="latest">${last ? `${icon(kindOf(last).art)} ${esc(last.reason || kindOf(last).label)} <span class="hint">${ago(last.at)}</span>` : '<span class="hint">Nothing on the record yet.</span>'}</p>`}
    <div class="acts">
      ${S.owner ? `<button class="gold" id="s-${esc(b.id)}" data-act="give" data-kind="star" data-b="${esc(b.id)}">${icon('star')} Add stars</button>
        <button id="x-${esc(b.id)}" data-act="give" data-kind="strike" data-b="${esc(b.id)}">${icon('gone')} Remove stars</button>
        ${met ? `<button id="r-${esc(b.id)}" data-act="reward" data-b="${esc(b.id)}">${icon('gift')} Hand over reward</button>` : ''}`
      : S.party.meta.tips ? `<button id="t-${esc(b.id)}" data-act="tip" data-b="${esc(b.id)}">Tattle</button>` : ''}
      ${solo ? `<button id="rc-${esc(b.id)}" data-act="report" data-b="${esc(b.id)}">Report card</button>${S.owner ? `<button id="e-${esc(b.id)}" data-act="edit" data-b="${esc(b.id)}">Edit</button>` : ''}`
      : `<a class="btn" href="#/p/${S.pid}/b/${esc(b.id)}">Full record</a>`}
    </div></article>`;
}

function log(b) {
  const pending = new Set(Object.values(S.inbox[store.uid] || {}).map(t => t?.event));
  return `<section class="paper log"><h2>Permanent record</h2>${b.events.length ? `<ul>${b.events.map(e => {
    const k = kindOf(e), tail = e.value ? (e.value > 0 ? '+' : '') + fmt(e.value) : '';
    return `<li class="item">${icon(k.art)}<div><strong class="${e.type === 'overturned' ? 'void' : ''}">${esc(e.reason || k.label)}</strong>
      <small>${e.reason ? k.label + (tail ? `, ${tail}` : '') : tail} ${e.by ? `from ${esc(e.by)}` : ''} · <time datetime="${new Date(e.at).toISOString()}">${ago(e.at)}</time></small></div>
      ${S.owner ? `<button class="link" id="d-${esc(e.id)}" data-act="erase" data-e="${esc(e.id)}">Erase</button>`
      : e.type === 'strike' && S.party.meta.tips ? (pending.has(e.id) ? '<span class="hint">Appeal filed</span>' : `<button class="link" id="a-${esc(e.id)}" data-act="appeal" data-e="${esc(e.id)}" data-b="${esc(b.id)}">Appeal</button>`) : ''}</li>`;
  }).join('')}</ul>` : '<p>Nothing on the record yet.</p>'}</section>`;
}

function inbox() {
  if (!S.owner) return '';
  const tips = Object.entries(S.inbox).flatMap(([uid, slots]) => Object.entries(slots || {}).filter(([, t]) => t).map(([slot, t]) => ({ ...t, path: `${uid}/${slot}` })))
    .filter(t => S.party.boards?.[t.board]).sort((a, b) => a.at - b.at);
  if (!tips.length) return '';
  return `<section class="paper inbox"><h2>Tattle box</h2><ul>${tips.map(t => {
    const who = esc(S.party.boards[t.board].name), strike = S.party.events?.[t.event];
    const what = t.kind === 'appeal' ? `Appeal for ${who}${strike?.reason ? `: “${esc(strike.reason)}”` : ''}` : t.kind === 'star' ? `Give ${who} a star` : `Take a star from ${who}`;
    return `<li class="item">${icon(t.kind === 'star' ? 'star' : 'gone')}<div><strong>${what}</strong><small>${esc(t.from)} says: ${t.text ? esc(t.text) : 'no comment'}</small></div>
      <span class="row"><button data-act="accept" data-t="${esc(t.path)}">${t.kind === 'appeal' ? 'Give it back' : 'Approve'}</button><button class="link" data-act="toss" data-t="${esc(t.path)}">${t.kind === 'appeal' ? 'Deny' : 'Toss'}</button></span></li>`;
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
const chips = kind => IDEAS[kind].map(t => `<button type="button" data-act="chip">${esc(t)}</button>`).join('');
const nameField = () => S.members[store.uid] ? '' : `<div><label for="f-from">Your name</label><input id="f-from" name="from" maxlength="24" required value="${esc(me.name)}"></div>`;

function giveDialog(bid, kind, tip) {
  const less = kind === 'strike', name = esc(S.party.boards[bid].name);
  const kinds = tip ? ['star', 'strike'] : less ? ['lessHalf', 'strike', 'less3'] : ['half', 'star', 'super'];
  open(`<form data-form="${tip ? 'tip' : 'give'}" data-b="${esc(bid)}"><h2>${tip ? `Tattle on ${name}` : less ? `Remove stars from ${name}` : `Add stars for ${name}`}</h2>
    ${tip ? '<p>The owner decides whether it counts.</p>' : ''}
    <fieldset><legend>${tip ? 'They should' : 'How many'}</legend><div class="picks kinds ${tip ? 'two' : ''}">${kinds.map(k => `<label><input type="radio" name="kind" value="${k}" ${k === kind ? 'checked' : ''}>${icon(KINDS[k].art)}${tip ? (k === 'star' ? 'Gain a star' : 'Lose a star') : KINDS[k].pick} (${KINDS[k].value > 0 ? '+' : ''}${fmt(KINDS[k].value)})</label>`).join('')}</div></fieldset>
    <div><label for="f-reason">Reason <span class="hint">(optional)</span></label><input id="f-reason" name="reason" maxlength="140" autocomplete="off"><div class="chips" id="chips">${chips(kind)}</div></div>
    ${nameField()}${buttons(tip ? 'Send to owner' : 'Put it on the record')}</form>`);
}

function boardDialog(bid) {
  const b = bid ? S.party.boards[bid] : { name: '', face: 'specs', foil: 'gold', goal: 10, reward: '' };
  open(`<form data-form="board" data-b="${esc(bid || '')}"><h2>${bid ? `Edit ${esc(b.name)}` : 'Add a parent'}</h2>
    <div><label for="f-name">Name</label><input id="f-name" name="name" maxlength="24" required value="${esc(b.name)}" placeholder="Dad" autocomplete="off"></div>
    <fieldset><legend>Look</legend><div class="picks" id="faces">${Object.entries(FACES).map(([k, v]) => `<label><input type="radio" name="face" value="${k}" ${k === b.face ? 'checked' : ''}>${mascot(k, b.foil)}${v}</label>`).join('')}</div></fieldset>
    <fieldset><legend>Foil</legend><div class="picks">${Object.keys(FOILS).map(k => `<label><input type="radio" name="foil" value="${k}" ${k === b.foil ? 'checked' : ''}>${mascot(' ', k)}${k[0].toUpperCase() + k.slice(1)}</label>`).join('')}</div></fieldset>
    <div><label for="f-goal">Stars to earn a reward</label><select id="f-goal" name="goal">${[5, 10, 15, 20, 30, 50].map(n => `<option ${n === b.goal ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div><label for="f-reward">Reward <span class="hint">(optional)</span></label><input id="f-reward" name="reward" maxlength="60" value="${esc(b.reward)}" placeholder="One tech support call, no sighing" autocomplete="off"></div>
    ${buttons(bid ? 'Save' : 'Add to party')}${bid ? `<button type="button" class="link danger" data-act="remove-board" data-b="${esc(bid)}">Remove ${esc(b.name)} and their record</button>` : ''}</form>`);
}

function settingsDialog() {
  open(`<form data-form="settings"><h2>Settings</h2>
    <div><label for="f-pn">Party name</label><input id="f-pn" name="name" maxlength="40" required value="${esc(S.party.meta.name)}"></div>
    <label class="check"><input type="checkbox" name="tips" ${S.party.meta.tips ? 'checked' : ''}> Let guests tattle and file appeals</label>
    ${buttons('Save')}
    <h3>Owner key</h3><p>Anyone with this key can give stars, edit boards and end the party. Share it only with co-owners.</p>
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
  await Promise.all([document.fonts.load('40px "Titan One"'), document.fonts.load('30px Andika'), document.fonts.load('700 30px Andika')]);
  const face = new Image();
  face.src = 'data:image/svg+xml,' + encodeURIComponent(mascotFile(b.face, b.foil, b.mood));
  await face.decode();
  const W = 1080, H = 1350, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d');
  const text = (s, x, y, font, color = '#16294A', align = 'left', max) => { g.font = font; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y, max); };
  const D = '"Titan One", sans-serif', A = 'Andika, sans-serif';
  g.fillStyle = '#2A64A8'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#D93A2B';
  for (let x = 27; x < W; x += 54) for (const y of [0, H]) { g.beginPath(); g.arc(x, y, 27, 0, 7); g.fill(); }
  g.fillStyle = '#fff'; g.fillRect(60, 60, W - 120, H - 120);
  text('REPORT CARD', W / 2, 160, `76px ${D}`, '#16294A', 'center');
  text(`${S.party.meta.name}, last 30 days`, W / 2, 212, `32px ${A}`, '#4A5D7E', 'center', 860);
  g.drawImage(face, 100, 250, 270, 270);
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
  g.font = `32px ${A}`;
  for (const note of comments.split('\n').filter(n => n.trim())) {
    const lines = [''];
    for (const w of note.trim().split(/\s+/)) {
      if (g.measureText(lines.at(-1) + w).width > 850) lines.push('');
      lines[lines.length - 1] += w + ' ';
    }
    if (lines.length > 2) { lines.length = 2; lines[1] = lines[1].trim() + '…'; }
    if (y + (lines.length - 1) * 42 > 1200) break;
    for (const l of lines) { text(l, 110, y, `32px ${A}`, /^[−-]/.test(note.trim()) ? '#C92A1C' : '#16294A', 'left', 860); y += 42; }
    y += 20;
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
const failed = e => toast(denied(e) ? 'That was refused. The owner key may have changed; reload the page.' : 'That didn’t save. Check your connection and try again.');
const addEvent = (id, e) => store.set(P(`events/${id}`), { at: store.now(), ...e });

async function sendTip(tip, name) {
  const used = S.inbox[store.uid] || {};
  const slot = [0, 1, 2, 3, 4].find(i => !used[i]);
  if (slot === undefined) throw new Error('You have 5 waiting already. Give the owner a chance to catch up.');
  await store.set(`inbox/${S.pid}/${store.uid}/${slot}`, { ...tip, from: name, at: store.now() });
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
    if (!name || !party) throw new Error('Fill in both names first.');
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
    if (!id) throw new Error('That doesn’t look like a party link. Codes are 10 letters and numbers.');
    location.hash = `#/p/${id}`;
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
  async board(d, form) {
    const bid = form.dataset.b || newId(), name = d.name.trim();
    if (!name) throw new Error('Give them a name first.');
    const reward = d.reward.trim();
    await store.set(P(`boards/${bid}`), { name, face: d.face, foil: d.foil, goal: +d.goal, ...(reward && { reward }), created: S.party.boards?.[bid]?.created || store.now() });
    dlg.close();
  },
  async settings(d) {
    const name = d.name.trim(); if (!name) throw new Error('The party needs a name.');
    await store.update(P('meta'), { name, tips: !!d.tips });
    dlg.close();
  },
  async unlock(d) {
    const key = 'STAR-' + (d.key.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^STAR/, '').match(/.{1,4}/g) || []).join('-'), { pid } = S;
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
  settings: settingsDialog,
  give: d => giveDialog(d.b, d.kind),
  tip: d => giveDialog(d.b, 'strike', true),
  chip: (_, el) => { const i = $('#f-reason'); i.value = el.textContent; i.focus(); },
  copy: d => copy(d.text),
  appeal: d => open(`<form data-form="appeal" data-b="${esc(d.b)}" data-e="${esc(d.e)}"><h2>Appeal this decision</h2>
    <p>“${esc(S.party.events[d.e]?.reason || 'No reason given')}”</p>
    <div><label for="f-reason">Your defense <span class="hint">(optional)</span></label><input id="f-reason" name="reason" maxlength="140" autocomplete="off"><div class="chips">${chips('appeal')}</div></div>${nameField()}${buttons('File appeal')}</form>`),
  unlock: () => open(`<form data-form="unlock"><h2>Enter owner key</h2><div><label for="f-key">Owner key</label><input id="f-key" name="key" required autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="STAR-XXXX-XXXX-XXXX-XXXX"></div>${nameField()}${buttons('Unlock')}</form>`),
  share() {
    const url = partyLink(S.pid);
    open(`<div class="stack"><h2>Invite people</h2><p>Anyone with this link can join and look. They can’t change anything without the owner key.</p>
      ${store.shared ? '' : '<p class="notice">Practice mode: this link only works in this browser.</p>'}
      <p class="key">${esc(url)}</p><div class="row end"><button data-act="close">Close</button>${navigator.share ? '<button data-act="send">Send…</button>' : ''}<button class="gold" data-act="copy" data-text="${esc(url)}">Copy link</button></div></div>`);
  },
  send: () => navigator.share({ title: S.party.meta.name, text: 'You’re being graded.', url: partyLink(S.pid) }).catch(() => {}),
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
    } else await addEvent(`t${uid.slice(0, 12)}${slot}${t.at}`, { // same tip, same id: a double click can't count twice
      board: t.board, type: t.kind, value: KINDS[t.kind].value, ...(t.text && { reason: t.text }), by: t.from });
    await store.set(`inbox/${S.pid}/${d.t}`, null);
  },
  toss: d => store.set(`inbox/${S.pid}/${d.t}`, null),
  'remove-board': d => confirmDialog(`Remove ${esc(S.party.boards[d.b].name)}?`, 'Their stars and whole record go too. This can’t be undone.', 'Remove', 'remove-board-yes', `data-b="${esc(d.b)}"`),
  async 'remove-board-yes'(d) {
    const patch = { [`boards/${d.b}`]: null };
    rows(S.party.events).filter(e => e.board === d.b).forEach(e => patch[`events/${e.id}`] = null);
    dlg.close();
    await store.update(`parties/${S.pid}`, patch);
  },
  'end-party': () => confirmDialog('End this party?', 'Every board and record is deleted for everyone. This can’t be undone.', 'End party', 'end-party-yes'),
  async 'end-party-yes'() {
    const { pid } = S;
    await store.set(`inbox/${pid}`, null);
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
    const facts = cardFacts(d.b), name = facts.b.name, start = facts.words;
    let file, url, drawing = 0, timer;
    const draw = async words => {
      const turn = ++drawing, canvas = await reportCard(facts, words);
      const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
      if (turn !== drawing) return; // a newer edit is already on its way
      if (url) URL.revokeObjectURL(url);
      file = new File([blob], 'report-card.png', { type: 'image/png' }); url = URL.createObjectURL(blob);
      const img = $('#card-img'); if (img) { img.src = url; $('#card-save').href = url; }
    };
    await draw(start);
    const can = navigator.canShare?.({ files: [file] });
    const field = (key, label, max) => `<div><label for="w-${key}">${label}</label><input id="w-${key}" data-word="${key}" maxlength="${max}" value="${esc(start[key])}" autocomplete="off"></div>`;
    open(`<div class="stack"><h2>${esc(name)}’s report card</h2><img id="card-img" src="${url}" alt="Report card for ${esc(name)}">
      ${S.owner ? `<details><summary>Edit this card</summary><div class="stack" id="words">
        ${field('grade', 'Grade', 3)}${field('title', 'Under their name', 40)}
        <div><label for="w-comments">Teacher’s comments</label><textarea id="w-comments" data-word="comments" rows="5" maxlength="400" aria-describedby="w-help">${esc(start.comments)}</textarea><p class="hint" id="w-help">One per line. Start a line with − to make it red.</p></div>
        ${field('signed', 'Sign-off', 50)}
        <p class="hint">Edits only change this image. Save or send it before you close.</p><button type="button" id="card-reset">Undo all edits</button></div></details>` : ''}
      <div class="row end"><button data-act="close">Close</button>${can ? '<button id="send-card">Send…</button>' : ''}<a class="btn gold" id="card-save" href="${url}" download="report-card.png">Save image</a></div></div>`);
    const words = $('#words'), fields = words ? [...words.querySelectorAll('[data-word]')] : [];
    const redraw = () => draw(Object.fromEntries(fields.map(f => [f.dataset.word, f.value.trim()]))).catch(failed);
    if (words) {
      words.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(redraw, 200); });
      $('#card-reset').onclick = () => { fields.forEach(f => f.value = start[f.dataset.word]); redraw(); };
    }
    if (can) $('#send-card').onclick = () => navigator.share({ files: [file] }).catch(() => {});
    dlg.addEventListener('close', () => { clearTimeout(timer); drawing++; URL.revokeObjectURL(url); }, { once: true });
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
