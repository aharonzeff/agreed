// Hosted mode (Marketplace edition): free daily checks on the deployment's key, per-user and
// global caps, own key first, LockService, privacy of counters and logs.
// Loads every .gs file with stubbed Apps Script services. Run: node tests/hosted.test.js
const fs = require('fs'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const dir = path.join(__dirname, '..', 'src');
const order = ['Config.gs', 'Core.gs', 'Gas.gs', 'Hosted.gs', 'Stats.gs', 'Cards.gs', 'Panel.gs', 'Actions.gs', 'Code.gs'];
const HOSTED_KEY = 'AIzaSyHOSTED000000000000000000000000Hk1';
const USER_KEY = 'AIzaSyUSER00000000000000000000000000Uk2';

// ---- controllable clock: starts Tue 2026-12-01 12:00 UTC
let NOW = Date.UTC(2026, 11, 1, 12);
const RealDate = Date;
class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }

// ---- CardService stub that records widget text
const args2 = [];
function builder(kind) {
  const obj = { kind, calls: [] };
  return new Proxy(obj, { get(t, p) {
    if (p in t) return t[p];
    if (p === 'build') return () => ({ kind: t.kind, calls: t.calls });
    return (...args) => { t.calls.push([p, args]); if (p === 'setFieldName' || p === 'setText') args2.push(kind + ':' + args[0]); return t.__proxy; };
  } });
}
const CardService = new Proxy({}, { get(t, p) {
  if (p === 'TextButtonStyle') return { FILLED: 'FILLED', OUTLINED: 'OUTLINED' };
  if (p === 'LoadIndicator') return { SPINNER: 'SPINNER', NONE: 'NONE' };
  if (p === 'SelectionInputType') return { DROPDOWN: 'DROPDOWN', CHECK_BOX: 'CHECK_BOX', RADIO_BUTTON: 'RADIO_BUTTON' };
  if (String(p).startsWith('new')) return () => { const b = builder(String(p).slice(3)); b.__proxy = b; return b; };
  throw new Error('CardService.' + String(p) + ' not stubbed');
} });

function offsetMinutes(tz, ms) {
  const z = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new RealDate(ms)).find(p => p.type === 'timeZoneName').value;
  const m = z.match(/GMT([+-])(\d{2}):(\d{2})/); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) : 0;
}
const Utilities = {
  formatDate(d, tz, pat) {
    const l = new RealDate(d.getTime() + offsetMinutes(tz, d.getTime()) * 60000), p2 = n => String(n).padStart(2, '0');
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], mons = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const h = l.getUTCHours();
    return pat.replace(/'([^']*)'|yyyy|MMM|MM|dd|EEE|HH|H|hh|h|mm|a|z|Z|d/g, (tok, lit) => {
      if (lit !== undefined) return lit;
      switch (tok) {
        case 'yyyy': return l.getUTCFullYear(); case 'MM': return p2(l.getUTCMonth() + 1); case 'MMM': return mons[l.getUTCMonth()];
        case 'dd': return p2(l.getUTCDate()); case 'd': return l.getUTCDate(); case 'EEE': return days[l.getUTCDay()];
        case 'HH': return p2(h); case 'H': return h; case 'hh': return p2(h % 12 || 12); case 'h': return h % 12 || 12;
        case 'mm': return p2(l.getUTCMinutes()); case 'a': return h < 12 ? 'AM' : 'PM';
        case 'z': return tz.split('/').pop(); case 'Z': { const o = offsetMinutes(tz, d.getTime()), ab = Math.abs(o); return (o < 0 ? '-' : '+') + p2(Math.floor(ab / 60)) + p2(ab % 60); }
      }
    });
  },
  computeDigest(alg, s) {
    const name = { SHA_1: 'sha1', SHA_256: 'sha256' }[alg]; assert.ok(name, 'digest ' + alg);
    return [...crypto.createHash(name).update(s, 'utf8').digest()].map(b => b > 127 ? b - 256 : b);
  },
  DigestAlgorithm: { SHA_1: 'SHA_1', SHA_256: 'SHA_256' }, Charset: { UTF_8: 'UTF_8' },
  getUuid: () => crypto.randomUUID(), sleep() {}
};

// ---- one thread where Sam offers two times
const mkMsg = (id, from, to, body, ago) => ({
  getId: () => id, isDraft: () => false, getFrom: () => from, getTo: () => to, getCc: () => '',
  getDate: () => new RealDate(NOW - ago), getPlainBody: () => body, getHeader: () => ''
});
let threadN = 0;
const thread = {
  getId: () => 'thr' + threadN, getFirstMessageSubject: () => 'Intro', getPermalink: () => 'https://mail.google.com/x',
  getMessages: () => [
    mkMsg('m1' + threadN, 'Me <ME>', 'Sam <sam@globex.example>', 'Happy to talk. What works?', 7200e3),
    mkMsg('m2' + threadN, 'Sam Rivera <sam@globex.example>', 'ME', 'Monday 7/12 9:30 or Tuesday at 2:00 PM ET?', 3600e3)
  ].map(m => { const from = m.getFrom().replace('ME', who), to = m.getTo().replace('ME', who); return Object.assign(m, { getFrom: () => from, getTo: () => to }); })
};
const GmailApp = { setCurrentMessageAccessToken() {}, getMessageById: () => ({ getThread: () => thread }) };

// ---- Gemini stub: records which key and model each call used
const fakeModel = {
  status: 'proposed', proposed_slots: [
    { start_local: '2026-12-08T14:00', timezone: 'America/New_York', date_text: 'Tuesday', weekday: 'tuesday', message_index: 1, offered_by: 'sam@globex.example' }
  ], attendees: [{ email: 'sam@globex.example', name: 'Sam Rivera' }], company: 'Globex', title: 'Globex <> Acme',
  evidence: 'Monday 7/12 9:30 or Tuesday at 2:00 PM ET?', confidence: 0.85, duration_minutes: 30, duration_source: 'default', invite_sender: 'unknown', timezone_source: 'explicit_in_text'
};
const calls = [];
let reply = () => ({ code: 200, text: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(fakeModel) }] } }] }) });
const UrlFetchApp = { fetch(url, o) {
  assert.ok(!url.includes('AIza'), 'key in URL');
  calls.push({ key: o.headers['x-goog-api-key'], model: url.split('/models/')[1].split(':')[0] });
  const r = reply(); return { getResponseCode: () => r.code, getContentText: () => r.text };
} };
const Calendar = { Events: { list: () => ({ items: [], timeZone: 'Asia/Jerusalem' }), insert: r => r, get: () => ({}), patch: () => ({}) } };

// ---- per-user UserProperties / user cache; one shared ScriptProperties store
let who = 'alex@acme.example';
const userStores = {}, userCaches = {};
const uStore = () => (userStores[who] = userStores[who] || {});
const userProps = {
  getProperty: k => (k in uStore() ? uStore()[k] : null), setProperty: (k, v) => { uStore()[k] = String(v); },
  deleteProperty: k => { delete uStore()[k]; }, deleteAllProperties: () => { userStores[who] = {}; }
};
const script = {};
const lock = { held: false, busy: false, acquired: 0, writesOutsideLock: [] };
const scriptProps = {
  getProperty: k => (k in script ? script[k] : null),
  setProperty: (k, v) => { if (/^(q|s|d)\./.test(k) && !lock.held) lock.writesOutsideLock.push(k); script[k] = String(v); },
  deleteProperty: k => { if (/^(q|s|d)\./.test(k) && !lock.held) lock.writesOutsideLock.push(k); delete script[k]; },
  getKeys: () => Object.keys(script)
};
const PropertiesService = { getScriptProperties: () => scriptProps, getUserProperties: () => userProps };
const CacheService = { getUserCache: () => { const c = (userCaches[who] = userCaches[who] || {}); return { get: k => c[k] || null, put: (k, v) => { c[k] = v; }, remove: k => { delete c[k]; } }; } };
const LockService = { getScriptLock: () => ({
  tryLock: () => { if (lock.busy || lock.held) return false; lock.held = true; lock.acquired++; return true; },
  releaseLock: () => { lock.held = false; }
}) };
const ScriptApp = { getOAuthToken: () => 'tok', getScriptId: () => 'script-id-for-tests' };
const Session = { getEffectiveUser: () => ({ getEmail: () => who }), getScriptTimeZone: () => 'Etc/UTC', getTemporaryActiveUserKey: () => '' };
const logged = [];
const consoleStub = { log: m => logged.push(String(m)) };

const src = order.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n;\n') +
  '\nreturn { onHomepage, onGmailMessageOpen, recheck, analyze_, Cards, Panel, Gas, Hosted, Stats, Settings, Core, llmBackend_, openControlPanel, removeKey, showChangeKey, doReset, giveConsent, withdrawConsent, openUsageStats, refreshUsageStats, saveKey };';
const api = new Function('CardService', 'Utilities', 'GmailApp', 'UrlFetchApp', 'Calendar', 'PropertiesService', 'CacheService', 'LockService',
  'ScriptApp', 'Session', 'module', 'console', 'Date', src)(CardService, Utilities, GmailApp, UrlFetchApp, Calendar, PropertiesService, CacheService,
  LockService, ScriptApp, Session, undefined, consoleStub, FakeDate);
const Core = api.Core;

let ok = 0; const t = (n, f) => { f(); ok++; console.log('ok -', n); };
const card = x => JSON.stringify(x, (k, v) => (k === '__proxy' ? undefined : v));
const texts = () => args2.join('|');
const ev = () => ({ gmail: { accessToken: 'a', messageId: 'm2' + threadN }, commonEventObject: { parameters: {}, formInputs: {} } });
let autoConsent = false;
const as = (email) => { who = email; api.Gas.homeTz_ = ''; if (autoConsent && email && !userProps.getProperty('mi.aiConsent')) userProps.setProperty('mi.aiConsent', String(NOW)); };
const newThread = () => { threadN++; };
const openThread = () => { newThread(); args2.length = 0; return card(api.onGmailMessageOpen(ev())); };
const quotaKeys = () => Object.keys(script).filter(k => /^q\./.test(k));
const today = () => Core.dayKey(NOW);
const total = () => Number(script['q.' + today() + '.all'] || 0);
const usedBy = (email) => { const prev = who; as(email); const s = api.Hosted.status(); as(prev); return s.used; };

// ------------------------------------------------------------------ pure logic (Core)
t('dayKey and nextUtcMidnight use UTC days', () => {
  assert.strictEqual(Core.dayKey(Date.UTC(2026, 11, 1, 23, 59)), '20261201');
  assert.strictEqual(Core.dayKey(Date.UTC(2026, 11, 2, 0, 0)), '20261202');
  assert.strictEqual(Core.nextUtcMidnight(Date.UTC(2026, 11, 31, 18)), Date.UTC(2027, 0, 1));
});
t('quotaDecision: per-user limit, global cap, off, and checks left', () => {
  assert.deepStrictEqual(Core.quotaDecision(0, 0, 10, 2000), { ok: true, reason: '', left: 9 });
  assert.deepStrictEqual(Core.quotaDecision(9, 5, 10, 2000), { ok: true, reason: '', left: 0 });
  assert.strictEqual(Core.quotaDecision(10, 5, 10, 2000).reason, 'user');
  assert.strictEqual(Core.quotaDecision(3, 2000, 10, 2000).reason, 'global');
  assert.strictEqual(Core.quotaDecision(0, 0, 0, 2000).reason, 'off');
  assert.strictEqual(Core.quotaDecision(0, 0, 10, 0).reason, 'off');
});
t('clampInt keeps config sane', () => {
  assert.strictEqual(Core.clampInt('25', 0, 1000, 10), 25);
  assert.strictEqual(Core.clampInt('', 0, 1000, 10), 10);
  assert.strictEqual(Core.clampInt('abc', 0, 1000, 10), 10);
  assert.strictEqual(Core.clampInt(999999, 0, 10000, 2000), 10000);
  assert.strictEqual(Core.clampInt(-4, 0, 10000, 2000), 0);
});
t('stale counter keys are only q.<other day>.*', () => {
  assert.ok(Core.isStaleQuotaKey('q.20261130.s04', '20261201'));
  assert.ok(!Core.isStaleQuotaKey('q.20261201.all', '20261201'));
  assert.ok(!Core.isStaleQuotaKey('HOSTED_GEMINI_KEY', '20261201'));
  assert.ok(!Core.isStaleQuotaKey('quota', '20261201'));
});
t('hex and quotaShard', () => {
  assert.strictEqual(Core.hex([0, 15, -1, 127]), '000fff7f');
  for (const h of ['00', '1f', 'ff', '80']) { const s = Core.quotaShard(h + 'abcdef', 32); assert.ok(s >= 0 && s < 32); }
});
t('limit messages are friendly and offer the own-key way out', () => {
  const u = Core.limitMessage('user', 10, '02:00');
  assert.ok(/all 10 of today\'s free calendar invites/.test(u) && /02:00 your time/.test(u) && /add your own Gemini API key/.test(u), u);
  const g = Core.limitMessage('global', 10, '02:00');
  assert.ok(/used up for today/.test(g) && /add your own Gemini API key/.test(g), g);
});

// ------------------------------------------------------------------ hosted mode off = template behavior
t('no HOSTED_GEMINI_KEY: no key means the setup card, and Gemini is never called', () => {
  as('alex@acme.example');
  assert.strictEqual(api.llmBackend_(), 'none');
  const n0 = calls.length;
  openThread();
  assert.ok(texts().includes('TextInput:geminiKey'), 'setup card expected');
  args2.length = 0; api.onHomepage({});
  assert.ok(texts().includes('TextInput:geminiKey'));
  assert.strictEqual(calls.length, n0);
  assert.strictEqual(quotaKeys().length, 0);
});

// ------------------------------------------------------------------ hosted mode on
t('hosted on: first run needs no key, explains what is sent, and sends nothing before "Turn on Agreed"', () => {
  script.HOSTED_GEMINI_KEY = HOSTED_KEY;
  as('alex@acme.example');
  assert.strictEqual(api.llmBackend_(), 'hosted');
  args2.length = 0; let out = card(api.onHomepage({}));
  assert.ok(!texts().includes('TextInput:geminiKey'), 'no key field on first run');
  assert.ok(texts().includes('TextButton:Turn on Agreed') && /Google.s Gemini API/.test(out) && /doesn.t use it to train/.test(out), out.slice(0, 600));
  assert.ok(/10 free calendar invites a day/.test(out) && texts().includes('TextButton:Use my own Gemini key instead'));
  const n0 = calls.length;
  out = openThread();
  assert.strictEqual(calls.length, n0, 'Gemini called before consent');
  assert.ok(texts().includes('TextButton:Turn on Agreed') && texts().includes('TextButton:Create invite by hand'));
  api.recheck(ev());
  assert.strictEqual(calls.length, n0, 'Re-check must not bypass consent');
  assert.strictEqual(quotaKeys().length, 0);
  args2.length = 0; out = card(api.giveConsent(ev()));
  assert.ok(userProps.getProperty('mi.aiConsent'), 'consent recorded');
  assert.strictEqual(calls.length, n0 + 1, 'the open thread is read right after the tap');
  assert.strictEqual(usedBy('alex@acme.example'), 1);
  // reset the counter so the following tests start from zero
  Object.keys(script).filter(k => /^q\./.test(k)).forEach(k => delete script[k]);
  autoConsent = true;
});
t('hosted on, agreed: homepage shows free checks left and the privacy note', () => {
  args2.length = 0; const out = card(api.onHomepage({}));
  assert.ok(!texts().includes('TextInput:geminiKey'), 'no key field on first run');
  assert.ok(out.includes('10 of 10 left today'), out.slice(0, 400));
  assert.ok(/Resets at 02:00 your time/.test(out), 'reset in the user zone (Asia/Jerusalem = UTC+2)');
  assert.ok(/paid plan/.test(out) && /one-way code/.test(out));
  assert.ok(!out.includes(HOSTED_KEY) && !out.includes('Hk1'), 'hosted key never shown');
});
t('hosted check: uses the hosted key and default model, counts 1 under a hashed id', () => {
  const n0 = calls.length;
  openThread();
  assert.strictEqual(calls.length, n0 + 1);
  assert.deepStrictEqual(calls[calls.length - 1], { key: HOSTED_KEY, model: 'gemini-3.5-flash-lite' });
  assert.strictEqual(usedBy('alex@acme.example'), 1);
  assert.strictEqual(total(), 1);
  const dump = JSON.stringify(script);
  assert.ok(!/alex|acme/i.test(dump), 'email stored in script properties: ' + dump);
  const shard = quotaKeys().find(k => /\.s\d+$/.test(k));
  assert.ok(/^q\.20261201\.s\d{1,2}$/.test(shard), shard);
  assert.ok(Object.keys(JSON.parse(script[shard])).every(h => /^[0-9a-f]{16}$/.test(h)));
  assert.ok(lock.acquired >= 1 && !lock.held && lock.writesOutsideLock.length === 0, 'counter writes happen under the script lock');
});
t('reopening the same thread uses the cache and does not count; Re-check counts', () => {
  const n0 = calls.length;
  args2.length = 0; api.onGmailMessageOpen(ev());
  assert.strictEqual(calls.length, n0); assert.strictEqual(usedBy('alex@acme.example'), 1);
  api.recheck(ev());
  assert.strictEqual(calls.length, n0 + 1); assert.strictEqual(usedBy('alex@acme.example'), 2);
});
t('10 per user per day: the 11th check shows the friendly limit card with Add my own key, and calls nothing', () => {
  while (usedBy('alex@acme.example') < 10) openThread();
  const n0 = calls.length;
  const out = openThread();
  assert.strictEqual(calls.length, n0, 'Gemini called over the limit');
  assert.ok(out.includes('Free calendar invites used up for today'), out.slice(0, 300));
  assert.ok(/all 10 of today\'s free calendar invites/.test(out) && /02:00 your time/.test(out));
  assert.ok(texts().includes('TextButton:Add my own key'), texts());
  assert.ok(texts().includes('TextButton:Send invite') || /fill in the invite by hand/.test(out), 'manual form still offered');
  assert.strictEqual(usedBy('alex@acme.example'), 10);
  args2.length = 0; const home = card(api.onHomepage({}));
  assert.ok(home.includes('0 of 10 left today'));
});
t('another user has their own allowance', () => {
  as('dana@other.example');
  const n0 = calls.length;
  openThread();
  assert.strictEqual(calls.length, n0 + 1);
  assert.strictEqual(usedBy('dana@other.example'), 1);
  assert.strictEqual(usedBy('alex@acme.example'), 10);
  assert.strictEqual(total(), 11);
});
t('own key takes priority: no free check used, works even when the free checks are gone', () => {
  as('alex@acme.example');
  userProps.setProperty('mi.geminiKey', USER_KEY);
  assert.strictEqual(api.llmBackend_(), 'devapi');
  const t0 = total(), n0 = calls.length;
  openThread();
  assert.strictEqual(calls.length, n0 + 1);
  assert.strictEqual(calls[calls.length - 1].key, USER_KEY);
  assert.strictEqual(total(), t0);
  args2.length = 0; const panel = card(api.openControlPanel({}));
  assert.ok(/no daily limit/.test(panel) && texts().includes('TextButton:Remove key'));
});
t('removing the own key goes back to the free checks (not the setup card)', () => {
  args2.length = 0; const out = card(api.removeKey({}));
  assert.ok(/Back to the free daily calendar invites/.test(out), out.slice(-300));
  assert.ok(out.includes('Agreed\'s included AI (free)') && texts().includes('TextButton:Add your own key'));
  assert.ok(!texts().includes('SelectionInput:set_keytype'), 'no key-type radio without an own key');
  args2.length = 0; card(api.showChangeKey({}));
  assert.ok(texts().includes('TextInput:geminiKey') && /unlimited calendar invites/.test(texts()));
});
t('a failed hosted call gives the check back and never marks the user\'s key as broken', () => {
  as('erin@third.example');
  reply = () => ({ code: 503, text: JSON.stringify({ error: { code: 503, status: 'UNAVAILABLE', message: 'overloaded' } }) });
  const t0 = total();
  let out = openThread();
  assert.ok(out.includes('Gemini is busy'), out.slice(0, 200));
  assert.strictEqual(total(), t0); assert.strictEqual(usedBy('erin@third.example'), 0);
  reply = () => ({ code: 400, text: JSON.stringify({ error: { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid.', details: [{ reason: 'API_KEY_INVALID' }] } }) });
  out = openThread();
  assert.ok(out.includes('AI temporarily unavailable') && /included AI isn/.test(out), out.slice(0, 300));
  assert.ok(!/Your Gemini API key was rejected/.test(out));
  assert.strictEqual(userProps.getProperty('mi.keyStatus'), null);
  assert.strictEqual(total(), t0);
  reply = () => ({ code: 200, text: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(fakeModel) }] } }] }) });
});
t('hosted 402 (depleted prepay credits) shows an honest billing card, not "Gemini is busy"', () => {
  as('gina@fifth.example');
  reply = () => ({ code: 402, text: JSON.stringify({ error: { code: 402, status: 'RESOURCE_EXHAUSTED', message: 'Your prepayment credits are depleted.' } }) });
  const t0 = total();
  const out = openThread();
  assert.ok(out.includes('Gemini billing credits used up'), out.slice(0, 300));
  assert.ok(/billing credits that pay for it are used up/.test(out), out.slice(0, 600));
  assert.ok(!out.includes('Gemini is busy'), 'must not be reported as busy');
  assert.ok(texts().includes('TextButton:Add my own key'));
  assert.strictEqual(total(), t0);
  reply = () => ({ code: 200, text: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(fakeModel) }] } }] }) });
});
t('lock contention: a busy lock fails safe (no Gemini call, no count), then works', () => {
  lock.busy = true;
  const n0 = calls.length, t0 = total();
  const out = openThread();
  assert.strictEqual(calls.length, n0); assert.strictEqual(total(), t0);
  assert.ok(/Lots of people are using Agreed/.test(out));
  lock.busy = false;
  openThread();
  assert.strictEqual(calls.length, n0 + 1); assert.strictEqual(total(), t0 + 1);
});
t('global daily cap stops free checks for everyone, with its own message', () => {
  script.HOSTED_DAILY_GLOBAL_CAP = String(total() + 1);
  as('fran@fourth.example'); openThread();                  // the last free check of the day
  as('gil@fifth.example');
  const n0 = calls.length;
  const out = openThread();
  assert.strictEqual(calls.length, n0);
  assert.ok(out.includes('Free calendar invites paused for today') && /used up for today/.test(out), out.slice(0, 300));
  assert.ok(texts().includes('TextButton:Add my own key'));
  delete script.HOSTED_DAILY_GLOBAL_CAP;
});
t('per-user limit is configurable; 0 turns free checks off', () => {
  as('hana@sixth.example');
  script.HOSTED_DAILY_PER_USER = '1';
  openThread();
  assert.ok(openThread().includes('Free calendar invites used up for today'));
  script.HOSTED_DAILY_PER_USER = '0';
  as('ivan@seventh.example');
  const n0 = calls.length;
  assert.ok(/switched off/.test(openThread()));
  assert.strictEqual(calls.length, n0);
  delete script.HOSTED_DAILY_PER_USER;
  script.HOSTED_DAILY_GLOBAL_CAP = '999999';
  assert.strictEqual(api.Hosted.globalCap(), 10000, 'cap is clamped');
  delete script.HOSTED_DAILY_GLOBAL_CAP;
});
t('a new UTC day resets everyone and deletes yesterday\'s counters (keeps the key)', () => {
  NOW = Date.UTC(2026, 11, 2, 0, 5);
  as('alex@acme.example');
  const n0 = calls.length;
  openThread();
  assert.strictEqual(calls.length, n0 + 1);
  assert.ok(quotaKeys().every(k => k.startsWith('q.20261202.')), quotaKeys().join(','));
  assert.strictEqual(usedBy('alex@acme.example'), 1); assert.strictEqual(total(), 1);
  assert.strictEqual(script.HOSTED_GEMINI_KEY, HOSTED_KEY);
});
t('control panel can turn AI reading off; then nothing is sent until it is turned on again', () => {
  args2.length = 0; let out = card(api.openControlPanel({}));
  assert.ok(/On since/.test(out) && texts().includes('TextButton:Turn off AI reading'));
  out = card(api.withdrawConsent({}));
  assert.ok(/no longer sent to Gemini/.test(out) && !userProps.getProperty('mi.aiConsent'));
  const n0 = calls.length;
  openThread();
  assert.strictEqual(calls.length, n0);
  assert.ok(texts().includes('TextButton:Turn on Agreed'));
  userProps.setProperty('mi.aiConsent', String(NOW));
});
t('Reset all settings in hosted mode clears the agreement and lands on the welcome card, not the setup card', () => {
  args2.length = 0; api.doReset({ commonEventObject: { parameters: { confirm: 'yes' } } });
  assert.ok(!texts().includes('TextInput:geminiKey') && texts().includes('TextButton:Turn on Agreed'), texts());
  userProps.setProperty('mi.aiConsent', String(NOW));
});
t('hosted logs redact email content and never contain a key', () => {
  const all = logged.join('\n');
  assert.ok(logged.some(l => l.includes('prefilter')), 'logs still written');
  assert.ok(!all.includes(HOSTED_KEY) && !all.includes(USER_KEY));
  const hostedLines = logged.filter(l => /\[redacted\]/.test(l));
  assert.ok(hostedLines.length > 0);
  assert.ok(!hostedLines.some(l => /sam@globex|Monday 7\/12|Tuesday at 2|Globex/.test(l)), hostedLines.join('\n').slice(0, 500));
});
t('no address from Google: counts by the temporary user key, or refuses with the own-key way out', () => {
  as('');
  assert.deepStrictEqual(api.Hosted.reserve(), { ok: false, reason: 'noid', left: 0, ticket: null });
  const e = api.Hosted.limitError_({ reason: 'noid' });
  assert.strictEqual(e.kind, 'limit_user'); assert.ok(/didn.t say/.test(e.message) && /own Gemini API key/.test(e.message));
  Session.getTemporaryActiveUserKey = () => 'TMPKEY123';
  const r = api.Hosted.reserve();
  assert.ok(r.ok && /^[0-9a-f]{16}$/.test(r.ticket.uid));
  assert.ok(!JSON.stringify(script).includes('TMPKEY123'), 'temporary key hashed too');
  api.Hosted.release(r.ticket);
  Session.getTemporaryActiveUserKey = () => '';
});

// ------------------------------------------------------------------ publisher usage stats (Stats.gs)
const statsKeys = () => Object.keys(script).filter(k => /^(s|d)\./.test(k)).sort();
const formEv = (fields) => ({ gmail: { accessToken: 'a', messageId: 'm2' + threadN },
  commonEventObject: { parameters: {}, formInputs: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, { stringInputs: { value: [v] } }])) } });
t('stats: pure helpers (day offsets, labels, summary, expiry)', () => {
  const d9 = Date.UTC(2026, 11, 9, 5);
  assert.strictEqual(Core.dayKeyBefore(d9, 0), '20261209');
  assert.strictEqual(Core.dayKeyBefore(d9, 9), '20261130');
  assert.strictEqual(Core.dayLabel('20261209'), 'Dec 9');
  assert.deepStrictEqual(Core.statsSummary({ a: 10, b: 3, z: 0 }, { b: 2, c: 1 }, { c: 1, d: 1 }, 10), { a: 4, f: 13, o: 3, hl: 1, k: 2 });
  assert.ok(Core.isExpiredStatsKey('d.20261109', '20261209', 30));
  assert.ok(!Core.isExpiredStatsKey('d.20261110', '20261209', 30), '30 days including today');
  assert.ok(!Core.isExpiredStatsKey('q.20260101.s1', '20261209', 30));
  assert.ok(!Core.isExpiredStatsKey('OWNER_EMAIL', '20261209', 30));
});
t('stats: only the OWNER_EMAIL account sees the Publisher section, and only in hosted mode', () => {
  delete script.OWNER_EMAIL;
  as('alex@acme.example'); args2.length = 0; card(api.openControlPanel({}));
  assert.ok(!texts().includes('TextButton:Usage stats (publisher)'));
  script.OWNER_EMAIL = 'Owner@Example.com';
  args2.length = 0; card(api.openControlPanel({}));
  assert.ok(!texts().includes('TextButton:Usage stats (publisher)'), 'another user must not see it');
  args2.length = 0; let out = card(api.openUsageStats({}));
  assert.ok(!out.includes('Usage stats · publisher only'), 'handler refuses other users');
  as('owner@example.com'); args2.length = 0; card(api.openControlPanel({}));
  assert.ok(texts().includes('TextButton:Usage stats (publisher)'), 'owner sees it (case-insensitive)');
  const saved = script.HOSTED_GEMINI_KEY; delete script.HOSTED_GEMINI_KEY;
  args2.length = 0; card(api.openControlPanel({}));
  assert.ok(!texts().includes('TextButton:Usage stats (publisher)'), 'template copies (no hosted mode) never show it');
  script.HOSTED_GEMINI_KEY = saved;
});
t('stats: today counts active users, free checks, own-key checks, users at the limit, own-key users', () => {
  Object.keys(script).filter(k => /^(q|s|d)\./.test(k)).forEach(k => delete script[k]);
  // u1: 10 free checks -> at the limit
  as('u1@x.example'); for (let i = 0; i < 10; i++) openThread();
  // u2: 2 free checks
  as('u2@x.example'); openThread(); openThread();
  // u3: own key, 3 checks
  as('u3@x.example'); userProps.setProperty('mi.geminiKey', USER_KEY);
  openThread(); openThread(); openThread();
  // u4: saves an own key (no check)
  as('u4@x.example'); api.saveKey(formEv({ geminiKey: USER_KEY }));
  const h = api.Stats.history(30);
  assert.strictEqual(h.length, 30);
  const t0 = h[0];
  assert.strictEqual(t0.day, today());
  assert.strictEqual(t0.f, 12, JSON.stringify(t0));
  assert.strictEqual(t0.o, 3, JSON.stringify(t0));
  assert.strictEqual(t0.hl, 1, JSON.stringify(t0));
  assert.strictEqual(t0.k, 2, JSON.stringify(t0));
  assert.strictEqual(t0.a, 4, JSON.stringify(t0));
  const dump = JSON.stringify(script);
  assert.ok(!/u1@|u2@|u3@|u4@|owner@|example/i.test(dump.replace(/"(HOSTED_GEMINI_KEY|OWNER_EMAIL)":"[^"]*"/g, '')), 'no emails in script properties: ' + dump);
  statsKeys().forEach(k => assert.ok(/^(s|d)\.\d{8}/.test(k), k));
});
t('stats: owner card shows today, global cap status and history, without emails or ids', () => {
  as('owner@example.com'); args2.length = 0;
  const out = card(api.openUsageStats({}));
  assert.ok(out.includes('pushCard'));
  const tx = texts();
  assert.ok(out.includes('Usage stats · publisher only'), out.slice(0, 300));
  assert.ok(tx.includes('DecoratedText:4'), 'active users: ' + tx);
  assert.ok(tx.includes('DecoratedText:15'), 'total checks 12+3');
  assert.ok(/12 free checks · 3 on users/.test(out), 'breakdown in bottom label');
  assert.ok(/12 of 2000/.test(tx), 'global cap: ' + tx);
  assert.ok(/Last 30 days/.test(out));
  assert.ok(!/@/.test(tx.replace(/DecoratedText:[^|]*publisher[^|]*\|?/g, '')), 'no emails on the card');
  const ids = Object.values(script).join(' ').match(/[0-9a-f]{16}/g) || [];
  ids.forEach(id => assert.ok(!out.includes(id), 'hashed id shown'));
  args2.length = 0; const r = card(api.refreshUsageStats({}));
  assert.ok(r.includes('updateCard'));
});
t('stats: global cap hits are counted per user', () => {
  script.HOSTED_DAILY_GLOBAL_CAP = '12';
  as('u5@x.example'); openThread();   // refused: 12 free checks already used today
  as('u5@x.example'); openThread();   // again: same user
  const t0 = api.Stats.history(1)[0];
  assert.strictEqual(t0.g, 1, JSON.stringify(t0));
  delete script.HOSTED_DAILY_GLOBAL_CAP;
});
t('stats: day rollover folds yesterday into a summary and deletes per-id counters; 30-day prune', () => {
  const y = today();
  NOW += 86400000;   // next UTC day
  as('u2@x.example'); openThread();   // first check of the new day triggers the rollover
  assert.ok(script['d.' + y], 'summary for yesterday: ' + Object.keys(script).join(','));
  assert.ok(!Object.keys(script).some(k => new RegExp('^(q|s)\\.' + y + '\\.').test(k)), 'yesterday per-id counters deleted');
  const h = api.Stats.history(30);
  assert.strictEqual(h[0].f, 1);
  assert.strictEqual(h[1].day, y);
  assert.strictEqual(h[1].f, 12, JSON.stringify(h[1]));
  assert.strictEqual(h[1].a, 4);
  // an old summary 31 days back is pruned
  const old = Core.dayKeyBefore(NOW, 31);
  script['d.' + old] = '{"a":9}';
  api.Stats.history(30);
  assert.ok(!('d.' + old in script), 'old summary pruned');
  assert.ok(script['d.' + y]);
});
t('stats: a busy lock never blocks a user; stats are skipped', () => {
  lock.busy = true;
  as('u6@x.example'); userProps.setProperty('mi.geminiKey', USER_KEY);
  const n0 = calls.length; openThread();
  assert.strictEqual(calls.length, n0 + 1, 'own-key check still runs');
  lock.busy = false;
  assert.deepStrictEqual(lock.writesOutsideLock, [], 'stats writes happen under the script lock');
});
console.log('\n' + ok + ' hosted tests passed');
