// End-to-end smoke test: loads every .gs file with stubbed Apps Script services
// and runs the main flows. Run: node tests/smoke.test.js
// The clock is frozen at Tue 2026-12-01 12:00 UTC so the dated scenarios never go stale.
const fs = require('fs'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const dir = path.join(__dirname, '..', 'src');
const order = ['Config.gs', 'Core.gs', 'Gas.gs', 'Hosted.gs', 'Stats.gs', 'Cards.gs', 'Panel.gs', 'Actions.gs', 'Code.gs'];
const FIXED_NOW = Date.UTC(2026, 11, 1, 12);
const RealDate = Date;
class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(FIXED_NOW); } static now() { return FIXED_NOW; } }
const TEST_KEY = 'AIzaSyTEST0000000000000000000000000Kq9Z';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.gs'));
assert.deepStrictEqual(files.sort(), order.slice().sort(), 'unexpected .gs files');

// ---- chainable CardService stub that records widgets
const log = [], args2 = [];
function builder(kind) {
  const obj = { kind, calls: [] };
  return new Proxy(obj, { get(t, p) {
    if (p in t) return t[p];
    if (p === 'build') return () => ({ kind: t.kind, calls: t.calls });
    return (...args) => { t.calls.push([p, args]); log.push(kind + '.' + String(p)); if (p === 'setFieldName' || p === 'setText') args2.push(kind + ':' + args[0]); return t.__proxy; };
  } });
}
function mk(kind) { const p = builder(kind); p.__proxy = p; return p; }
const CardService = new Proxy({}, { get(t, p) {
  if (p === 'TextButtonStyle') return { FILLED: 'FILLED', OUTLINED: 'OUTLINED' };
  if (p === 'LoadIndicator') return { SPINNER: 'SPINNER', NONE: 'NONE' };
  if (p === 'SelectionInputType') return { DROPDOWN: 'DROPDOWN', CHECK_BOX: 'CHECK_BOX', RADIO_BUTTON: 'RADIO_BUTTON' };
  if (String(p).startsWith('new')) return () => { const b = builder(String(p).slice(3)); b.__proxy = b; return b; };
  throw new Error('CardService.' + String(p) + ' not stubbed');
} });

// ---- Utilities with real time zone math
function offsetMinutes(tz, ms) {
  const z = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date(ms)).find(p => p.type === 'timeZoneName').value;
  const m = z.match(/GMT([+-])(\d{2}):(\d{2})/); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) : 0;
}
const Utilities = {
  formatDate(d, tz, pat) {
    const o = offsetMinutes(tz, d.getTime()); const l = new Date(d.getTime() + o * 60000);
    const p2 = n => String(n).padStart(2, '0');
    const sign = o < 0 ? '-' : '+', ab = Math.abs(o);
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], mons = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const h = l.getUTCHours();
    return pat.replace(/'([^']*)'|yyyy|MMM|MM|dd|EEE|HH|H|hh|h|mm|a|z|Z|d/g, (tok, lit) => {
      if (lit !== undefined) return lit;
      switch (tok) {
        case 'yyyy': return l.getUTCFullYear(); case 'MM': return p2(l.getUTCMonth() + 1); case 'MMM': return mons[l.getUTCMonth()];
        case 'dd': return p2(l.getUTCDate()); case 'd': return l.getUTCDate(); case 'EEE': return days[l.getUTCDay()];
        case 'HH': return p2(h); case 'H': return h; case 'hh': return p2(h % 12 || 12); case 'h': return h % 12 || 12;
        case 'mm': return p2(l.getUTCMinutes()); case 'a': return h < 12 ? 'AM' : 'PM';
        case 'z': return tz.split('/').pop(); case 'Z': return sign + p2(Math.floor(ab / 60)) + p2(ab % 60);
      }
    });
  },
  computeDigest(alg, s) { return [...crypto.createHash('sha1').update(s, 'utf8').digest()].map(b => b > 127 ? b - 256 : b); },
  DigestAlgorithm: { SHA_1: 'SHA_1' }, Charset: { UTF_8: 'UTF_8' },
  getUuid: () => crypto.randomUUID(), sleep() {}
};

// ---- Gmail stub: Sam offers two times; draft present (must be ignored)
const now = FIXED_NOW;
const mkMsg = (id, from, to, body, ago, draft) => ({
  getId: () => id, isDraft: () => !!draft, getFrom: () => from, getTo: () => to, getCc: () => '',
  getDate: () => new Date(now - ago), getPlainBody: () => body, getHeader: () => ''
});
const thread = {
  getId: () => 'thr1', getFirstMessageSubject: () => 'Intro', getPermalink: () => 'https://mail.google.com/x',
  getMessages: () => [
    mkMsg('m1', 'Alex Morgan <alex@acmecorp.com>', 'Sam <sam@globex.com>', 'Happy to talk. What works?', 7200e3),
    mkMsg('m2', 'Sam Rivera <sam@globex.com>', 'alex@acmecorp.com', 'Monday 7/12 9:30 or Tuesday at 2:00 PM ET?\n--\nSam Rivera | Austin, TX', 3600e3),
    mkMsg('d1', 'alex@acmecorp.com', 'sam@globex.com', 'how about wednesday 4pm', 60e3, true)
  ]
};
const GmailApp = { setCurrentMessageAccessToken() {}, getMessageById: () => ({ getThread: () => thread }) };

// ---- LLM stub (captures prompt)
let lastPrompt = '';
const fakeModel = {
  status: 'proposed', proposed_slots: [
    { start_local: '2027-07-12T09:30', timezone: 'America/New_York', date_text: 'Monday 7/12 9:30', weekday: 'monday', message_index: 1, offered_by: 'sam@globex.com' },
    { start_local: '2026-12-08T14:00', timezone: 'America/New_York', date_text: 'Tuesday', weekday: 'tuesday', message_index: 1, offered_by: 'sam@globex.com' }
  ], attendees: [{ email: 'sam@globex.com', name: 'Sam Rivera' }], company: 'Globex', title: 'Globex <> Acme Corp',
  evidence: 'Monday 7/12 9:30 or Tuesday at 2:00 PM ET?', confidence: 0.85, duration_minutes: 30, duration_source: 'default', invite_sender: 'unknown', timezone_source: 'explicit_in_text'
};
const fetchLog = [];
const UrlFetchApp = { fetch(url, o) {
  fetchLog.push(url);
  lastPrompt = o.payload; assert.ok(url.startsWith('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent'), url);
  assert.strictEqual(o.headers['x-goog-api-key'], TEST_KEY); assert.ok(!url.includes(TEST_KEY), 'key in URL');
  return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(fakeModel) }] } }] }) };
} };

// ---- Calendar stub
const inserted = [];
const Calendar = { Events: {
  list: () => ({ items: [], timeZone: 'Asia/Jerusalem' }),
  insert(res, cal, opts) {
    if (inserted.some(x => x.id === res.id)) throw new Error('API call to calendar.events.insert failed with error: The requested identifier already exists.');
    inserted.push(Object.assign({}, res, { opts })); return Object.assign({ htmlLink: 'https://calendar/x', hangoutLink: 'https://meet.google.com/abc', status: 'confirmed' }, res);
  },
  get: (cal, id) => Object.assign({ status: 'confirmed' }, inserted.find(x => x.id === id)),
  patch: () => { throw new Error('no'); }
} };
const store = { 'mi.geminiKey': TEST_KEY };
const props = { getProperty: k => (k in store ? store[k] : null), setProperty: (k, v) => { store[k] = String(v); }, deleteProperty: k => { delete store[k]; },
  deleteAllProperties: () => { Object.keys(store).forEach(k => delete store[k]); } };
const PropertiesService = { getScriptProperties: () => ({ getProperty: () => null }), getUserProperties: () => props };
const cache = {};
const CacheService = { getUserCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) };
const ScriptApp = { getOAuthToken: () => 'tok' };
const Session = { getEffectiveUser: () => ({ getEmail: () => 'alex@acmecorp.com' }), getScriptTimeZone: () => 'Etc/UTC' };
// cached analysis results only (the add-on also caches the calendar time zone under "mi.")
const resultKeys = () => Object.keys(cache).filter(k => !k.startsWith('mi.'));
const results = () => resultKeys().map(k => JSON.parse(cache[k]));
const clearResults = () => resultKeys().forEach(k => delete cache[k]);

const logged = []; const realLog = console.log;
const consoleStub = { log: (m) => logged.push(String(m)) };
const src = order.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n;\n') +
  '\nreturn { onHomepage, onGmailMessageOpen, recheck, createInvite, selectSlot, showForm, showManualForm, dismiss, undismiss, analyze_, Cards,' +
  ' Panel, Gas, Settings, VERSION, KEY_TYPES, openControlPanel, openControlPanelUniversal, showChangeKey, saveKey, testSavedKey, removeKey, saveKeyType, saveSettings, confirmReset, doReset, cancelNav };';
const api0 = null;
const api = new Function('CardService', 'Utilities', 'GmailApp', 'UrlFetchApp', 'Calendar', 'PropertiesService', 'CacheService', 'ScriptApp', 'Session', 'module', 'console', 'Date',
  src)(CardService, Utilities, GmailApp, UrlFetchApp, Calendar, PropertiesService, CacheService, ScriptApp, Session, undefined, consoleStub, FakeDate);

const ev = { gmail: { accessToken: 'a', messageId: 'm2' }, commonEventObject: { parameters: {}, formInputs: {} } };
let ok = 0; const t = (n, f) => { f(); ok++; console.log('ok -', n); };

t('homepage builds', () => assert.ok(api.onHomepage({})[0]));
let r;
t('analyze: proposed with reconciled 7/12 -> Dec 7, draft ignored', () => {
  r = api.analyze_({ threadId: 'thr1', subject: 'Intro', messages: [] }, false); // empty -> skipped
  assert.strictEqual(r.state, 'skipped');
  clearResults();
  const cards = api.onGmailMessageOpen(ev); assert.ok(cards[0]);
  r = results()[0];
  assert.strictEqual(r.state, 'proposed'); assert.strictEqual(r.slots[0].startLocal, '2026-12-07T09:30');
  assert.ok(r.slots[0].dateNote.includes('2026-12-07'), r.slots[0].dateNote);
  assert.ok(!lastPrompt.includes('wednesday 4pm'), 'draft leaked into prompt');
  assert.ok(lastPrompt.includes('Austin, TX'), 'sender hints missing');
});
// helper: the form values Gmail would send back from the prefilled card
const formFor = (dateYmd, h, m, tz, dur, guests, title) => ({
  title: { stringInputs: { value: [title] } }, date: { dateInput: { msSinceEpoch: String(Date.parse(dateYmd + 'T00:00:00Z') - 2 * 3600e3) } },
  time: { timeInput: { hours: h, minutes: m } }, tz: { stringInputs: { value: [tz] } }, dur: { stringInputs: { value: [String(dur)] } },
  guests: { stringInputs: { value: [guests] } }, note: { stringInputs: { value: [''] } } });
const sendEv = (fi) => ({ gmail: ev.gmail, commonEventObject: { parameters: { threadId: 'thr1', cacheKey: r.cacheKey }, formInputs: fi } });
t('main card is the prefilled form: date + time pickers, Meet text, no checkbox, chips', () => {
  args2.length = 0;
  api.onGmailMessageOpen(ev);
  const fields = args2.filter(x => /^(TextInput|DatePicker|TimePicker|SelectionInput):/.test(x)).map(x => x.split(':')[1]);
  assert.deepStrictEqual(fields, ['title', 'date', 'time', 'tz', 'dur', 'meetingType', 'location', 'guests', 'note']);
  assert.ok(args2.some(x => x.startsWith('DecoratedText:Google Meet adds a Meet link')), args2.join('|'));
  assert.ok(!args2.some(x => /zoom/i.test(x)), 'Zoom leftover on the card');
  assert.ok(args2.some(x => x.startsWith('TextButton:✓ Mon 7 Dec')), args2.join('|'));   // chip 1 preselected
  assert.ok(args2.some(x => x.startsWith('TextButton:Tue 8 Dec')));
  assert.ok(args2.includes('TextButton:Send invite') && args2.includes('TextButton:↻ Re-check'));
  assert.ok(!args2.some(x => /Edit first|Add Google Meet/.test(x)));
});
t('Send invite reads the form; Meet always added; sendUpdates all; no offset', () => {
  api.createInvite(sendEv(formFor('2026-12-07', 9, 30, 'America/New_York', 30, 'sam@globex.com', 'Globex <> Acme Corp')));
  const e = inserted[0];
  assert.strictEqual(e.opts.sendUpdates, 'all'); assert.strictEqual(e.opts.conferenceDataVersion, 1);
  assert.strictEqual(e.conferenceData.createRequest.conferenceSolutionKey.type, 'hangoutsMeet');
  assert.strictEqual(e.start.dateTime, '2026-12-07T09:30:00'); assert.strictEqual(e.start.timeZone, 'America/New_York');
  assert.strictEqual(e.end.dateTime, '2026-12-07T10:00:00');
  assert.strictEqual(e.extendedProperties.private.sourceThreadId, 'thr1'); assert.ok(!e.description.includes('mail.google'));
  assert.ok(/^[0-9a-f]{40}$/.test(e.id));
});
t('double click is idempotent (no second insert)', () => {
  api.createInvite(sendEv(formFor('2026-12-07', 9, 30, 'America/New_York', 30, 'sam@globex.com', 'Globex <> Acme Corp')));
  assert.strictEqual(inserted.length, 1);
});
t('edited fields are honoured (London, 45 min, two guests)', () => {
  api.createInvite(sendEv(formFor('2026-12-09', 10, 0, 'Europe/London', 45, 'sam@globex.com; dana@globex.com', 'Edited title')));
  const e = inserted[1];
  assert.strictEqual(e.start.dateTime, '2026-12-09T10:00:00'); assert.strictEqual(e.end.dateTime, '2026-12-09T10:45:00');
  assert.strictEqual(e.attendees.length, 2); assert.strictEqual(e.summary, 'Edited title'); assert.ok(e.conferenceData);
});
const slotParams = { threadId: 'thr1', cacheKey: '' };
t('selectSlot re-renders without writing', () => {
  const n0 = inserted.length;
  const key = resultKeys().find(k => JSON.parse(cache[k]).state === 'proposed');
  slotParams.cacheKey = key;
  assert.ok(api.selectSlot({ gmail: ev.gmail, commonEventObject: { parameters: { cacheKey: key, i: '1', threadId: 'thr1' } } }));
  assert.strictEqual(inserted.length, n0);
});
t('past time is refused (no write)', () => {
  const n0 = inserted.length;
  api.createInvite(sendEv(formFor('2020-01-01', 10, 0, 'Asia/Jerusalem', 30, 'sam@globex.com', 'x')));
  assert.strictEqual(inserted.length, n0);
});
t('recheck / showForm / manual form / dismiss / undismiss run', () => {
  assert.ok(api.recheck({ gmail: ev.gmail, commonEventObject: { parameters: { cacheKey: r.cacheKey } } }));
  assert.ok(api.showForm({ gmail: ev.gmail, commonEventObject: { parameters: { cacheKey: 'missing' } } }));
  assert.ok(api.showManualForm({ gmail: ev.gmail, commonEventObject: { parameters: {} } }));
  assert.ok(api.dismiss({ gmail: ev.gmail, commonEventObject: { parameters: { threadId: 'thr1', cacheKey: 'k', startMs: String(r.slots[0].startMs) } } }));
  assert.ok(api.undismiss({ gmail: ev.gmail, commonEventObject: { parameters: { threadId: 'thr1', cacheKey: 'k', startMs: String(r.slots[0].startMs) } } }));
});
t('agreed state renders form (with warnings)', () => {
  fakeModel.status = 'agreed'; fakeModel.agreed_time = fakeModel.proposed_slots[0]; fakeModel.proposed_slots = [];
  clearResults();
  Calendar.Events.list = () => ({ items: [] });
  // new thread id so own-event lookup is empty
  const res = api.recheck({ gmail: ev.gmail, commonEventObject: { parameters: {} } });
  assert.ok(res); const rr = results()[0]; assert.strictEqual(rr.state, 'agreed');
});
t('hard duplicate from client invite -> onCalendar', () => {
  clearResults();
  const rr0 = fakeModel.agreed_time;
  Calendar.Events.list = (cal, o) => o.privateExtendedProperty ? { items: [] } : { items: [{ id: 'cl', status: 'confirmed', summary: 'Sam / Alex',
    start: { dateTime: '2026-12-07T09:30:00-05:00' }, end: { dateTime: '2026-12-07T10:00:00-05:00' }, organizer: { email: 'sam@globex.com' }, attendees: [{ email: 'alex@acmecorp.com', self: true, responseStatus: 'accepted' }] }] };
  api.recheck({ gmail: ev.gmail, commonEventObject: { parameters: {} } });
  const rr = results()[0]; assert.strictEqual(rr.state, 'onCalendar', JSON.stringify(rr.agreed));
});
t('LLM error -> error card with manual form', () => {
  clearResults();
  UrlFetchApp.fetch = () => ({ getResponseCode: () => 500, getContentText: () => 'boom' });
  api.recheck({ gmail: ev.gmail, commonEventObject: { parameters: {} } });
  args2.length = 0;
  api.recheck({ gmail: ev.gmail, commonEventObject: { parameters: {} } });
  assert.ok(args2.includes('DatePicker:date') && args2.some(x => /Gemini service is busy/.test(x)), args2.join('|'));
});
t('internal thread with pat: title is never "Acme Corp and Acme Corp"', () => {
  clearResults();
  thread.getMessages = () => [
    mkMsg('i1', 'Alex Morgan <alex@acmecorp.com>', 'Pat <pat@acmecorp.com>', 'Can we sync Monday 7/12 at 9:30?', 7200e3),
    mkMsg('i2', 'Pat <pat@acmecorp.com>', 'alex@acmecorp.com', 'Monday 9:30 works', 3600e3)];
  Object.assign(fakeModel, { status: 'agreed', company: 'Acme Corp', title: 'Acme Corp and Acme Corp', topic: '', attendees: [{ email: 'pat@acmecorp.com', name: 'Pat' }],
    agreed_time: { start_local: '2026-12-07T09:30', timezone: 'Asia/Jerusalem', date_text: 'Monday 7/12', weekday: 'monday', message_index: 0 } });
  UrlFetchApp.fetch = () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(fakeModel) }] } }] }) });
  Calendar.Events.list = () => ({ items: [] });
  args2.length = 0;
  api.recheck({ gmail: ev.gmail, commonEventObject: { parameters: {} } });
  const rr = results()[0];
  assert.strictEqual(rr.state, 'agreed'); assert.strictEqual(rr.title, 'Sync with Pat');
  assert.ok(!args2.some(x => x.startsWith('TextButton:✓')), 'no chips for a single agreed time');
});
t('model says none with no time -> Nothing found card WITH a Why line', () => {
  clearResults();
  fakeModel.status = 'none'; fakeModel.agreed_time = undefined; fakeModel.proposed_slots = []; fakeModel.confidence = 0.2;
  args2.length = 0;
  api.recheck({ gmail: ev.gmail, commonEventObject: { parameters: {} } });
  assert.ok(args2.some(x => x.includes('Why: Model status &quot;none&quot;') || x.includes('Why: Model status "none"')), args2.join('|'));
});
t('pre-filter skip shows its reason', () => {
  clearResults();
  const keep = thread.getMessages;
  thread.getMessages = () => [mkMsg('n1', 'news@x.com', 'alex@acmecorp.com', 'hello', 3600e3)].map(m => Object.assign(m, { getHeader: () => '<mailto:u@x.com>' }));
  args2.length = 0;
  api.onGmailMessageOpen(ev);
  assert.ok(args2.some(x => x.includes('Why: Pre-filter: mailing list')), args2.join('|'));
  thread.getMessages = keep;
});
t('200 with no candidates -> error card, never Nothing found', () => {
  clearResults();
  UrlFetchApp.fetch = () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ promptFeedback: { blockReason: 'OTHER' } }) });
  args2.length = 0;
  api.recheck({ gmail: ev.gmail, commonEventObject: { parameters: {} } });
  assert.ok(!args2.some(x => x.includes('No meeting time')), 'showed Nothing found');
  assert.ok(args2.some(x => x.includes('declined to read this thread')), args2.join('|'));
});
t('Gmail read failure -> error card', () => {
  const g = GmailApp.getMessageById; GmailApp.getMessageById = () => { throw new Error('Access denied'); };
  args2.length = 0;
  const cards = api.onGmailMessageOpen(ev);
  assert.ok(cards[0] && args2.some(x => x.includes('Access denied')));
  GmailApp.getMessageById = g;
});

// ---- meeting type: Google Meet (default) or In person (updated Dec 2 2026)
const withType = (fi, type, location) => Object.assign({}, fi, {
  meetingType: { stringInputs: { value: [type] } }, location: { stringInputs: { value: [location || ''] } } });
const fut = (n) => new Date(FIXED_NOW + n * 86400000).toISOString().slice(0, 10);
const baseForm = (dateYmd) => formFor(dateYmd, 11, 0, 'America/New_York', 30, 'sam@globex.com', 'Globex <> Acme Corp');
t('Google Meet selected: Meet requested, location (optional) saved on the event', () => {
  const n0 = inserted.length;
  api.createInvite(sendEv(withType(baseForm(fut(20)), 'meet', 'Our NYC office')));
  const e = inserted[n0]; assert.ok(e.conferenceData); assert.strictEqual(e.opts.conferenceDataVersion, 1); assert.strictEqual(e.location, 'Our NYC office');
});
t('In person selected: location on the event, NO conference data, no Meet version flag', () => {
  const n0 = inserted.length;
  api.createInvite(sendEv(withType(baseForm(fut(21)), 'in_person', 'Cafe Aroma, 12 Main St, Springfield')));
  assert.strictEqual(inserted.length, n0 + 1);
  const e = inserted[n0];
  assert.strictEqual(e.conferenceData, undefined); assert.strictEqual(e.opts.conferenceDataVersion, undefined); assert.strictEqual(e.opts.sendUpdates, 'all');
  assert.strictEqual(e.location, 'Cafe Aroma, 12 Main St, Springfield'); assert.ok(e.description.includes('Cafe Aroma'));
});
t('In person with no location is refused (no write)', () => {
  const n0 = inserted.length;
  api.createInvite(sendEv(withType(baseForm(fut(22)), 'in_person', '   ')));
  assert.strictEqual(inserted.length, n0);
});
t('Picking Zoom on an old form falls back to Google Meet (no Zoom field)', () => {
  const n0 = inserted.length;
  const fi = withType(baseForm(fut(23)), 'zoom', '');
  api.createInvite(sendEv(fi));
  assert.strictEqual(inserted.length, n0 + 1);
  const e = inserted[n0];
  assert.ok(e.conferenceData); assert.strictEqual(e.opts.conferenceDataVersion, 1);
  assert.ok(!e.location);
});
t('homepage has no Zoom settings; form has no Zoom field or save button', () => {
  args2.length = 0;
  api.onHomepage({});
  assert.ok(!args2.some(x => /zoom/i.test(x)), args2.join('|'));
  clearResults();
  args2.length = 0;
  api.onGmailMessageOpen(ev);
  assert.ok(!args2.some(x => /zoom/i.test(x)), args2.join('|'));
  assert.ok(!args2.some(x => /Save Zoom|Settings/.test(x)));
  assert.ok(typeof api.saveZoomLink === 'undefined' && typeof api.openSettings === 'undefined');
});
t('model says in person + place -> result carries it; Zoom in the thread still becomes Google Meet', () => {
  clearResults();
  const mkZ = (body) => [mkMsg('z1', 'Alex Morgan <alex@acmecorp.com>', 'Sam <sam@globex.com>', 'Happy to talk. What works?', 7200e3),
    mkMsg('z2', 'Sam Rivera <sam@globex.com>', 'alex@acmecorp.com', body, 3600e3)];
  thread.getMessages = () => mkZ('Dec 21 at 11am ET at Cafe Aroma works');
  Object.assign(fakeModel, { status: 'agreed', confidence: 0.9, company: 'Globex', title: 'Globex <> Acme Corp', attendees: [{ email: 'sam@globex.com', name: 'Sam' }],
    agreed_time: { start_local: fut(30) + 'T11:00', timezone: 'America/New_York', date_text: 'in a month', weekday: '', message_index: 1 }, proposed_slots: [],
    meeting_type: 'in_person', location: 'Cafe Aroma' });
  UrlFetchApp.fetch = () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(fakeModel) }] } }] }) });
  Calendar.Events.list = () => ({ items: [] });
  api.recheck({ gmail: ev.gmail, commonEventObject: { parameters: {} } });
  let rr = results()[0];
  assert.strictEqual(rr.meetingType, 'in_person'); assert.strictEqual(rr.location, 'Cafe Aroma');
  clearResults();
  thread.getMessages = () => mkZ('Dec 21 at 11am ET works. My Zoom: https://us02web.zoom.us/j/222222222?pwd=x');
  fakeModel.meeting_type = 'zoom'; fakeModel.location = '';
  api.recheck({ gmail: ev.gmail, commonEventObject: { parameters: {} } });
  rr = results()[0];
  assert.strictEqual(rr.meetingType, 'meet'); assert.ok(rr.notes.some(n => /another video tool/i.test(n)));
});
t('old cached results without meeting fields still prefill as Google Meet', () => {
  const d = api.Cards.prefill_({ title: 'x', durationMin: 30, attendees: [{ email: 'sam@globex.com' }] }, { startLocal: '2026-12-21T11:00', tz: 'America/New_York' });
  assert.strictEqual(d.meetingType, 'meet'); assert.strictEqual(d.location, '');
  assert.ok(api.showForm({ gmail: ev.gmail, commonEventObject: { parameters: { cacheKey: 'missing' } } }));
});
t('logs never contain the API key and cap text', () => {
  assert.ok(!logged.some(l => l.includes(TEST_KEY) || l.includes('Bearer')));
  assert.ok(logged.some(l => l.includes('[Agreed v' + api.VERSION + '] prefilter')));
  assert.ok(logged.every(l => l.length < 3000));
});

// ---- public edition: own key, setup card, control panel, friendly errors, defaults, usage, reset
const okModel = () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(fakeModel) }] } }] }) });
const geminiErr = (code, status, message, reason) => () => ({ getResponseCode: () => code,
  getContentText: () => JSON.stringify({ error: { code, status, message, details: reason ? [{ reason }] : [] } }) });
const restoreThread = () => { thread.getMessages = () => [
  mkMsg('m1', 'Alex Morgan <alex@acmecorp.com>', 'Sam <sam@globex.com>', 'Happy to talk. What works?', 7200e3),
  mkMsg('m2', 'Sam Rivera <sam@globex.com>', 'alex@acmecorp.com', 'Monday 7/12 9:30 or Tuesday at 2:00 PM ET?\n--\nSam Rivera | Austin, TX', 3600e3)]; };
const card = (fnResult) => JSON.stringify(fnResult, (k, v) => (k === '__proxy' ? undefined : v));
const texts = () => args2.join('|');

t('VERSION is one semver constant, used in the panel header, homepage and logs', () => {
  assert.ok(/^\d+\.\d+\.\d+$/.test(api.VERSION));
  const allSrc = order.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  assert.strictEqual((allSrc.match(/var VERSION = /g) || []).length, 1);
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.strictEqual(pkg.version, api.VERSION, 'package.json version must match VERSION');
  const changelog = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
  assert.ok(changelog.includes('## ' + api.VERSION), 'CHANGELOG.md has no entry for ' + api.VERSION);
  args2.length = 0; api.onHomepage({});
  assert.ok(texts().includes('TextButton:⚙ Control panel'), texts());
});
t('no key: thread and homepage show the setup card (AI Studio link, key field, privacy) and never call Gemini', () => {
  delete store['mi.geminiKey']; clearResults(); restoreThread();
  const n0 = fetchLog.length;
  args2.length = 0; api.onGmailMessageOpen(ev);
  assert.ok(texts().includes('TextInput:geminiKey') && texts().includes('TextButton:Open Google AI Studio ↗'), texts());
  assert.ok(texts().includes('TextButton:Create invite by hand') && /Nothing is sent to the author/.test(texts()));
  assert.ok(card(api.onGmailMessageOpen(ev)).includes('https://aistudio.google.com/apikey'));
  args2.length = 0; api.onHomepage({});
  assert.ok(texts().includes('TextInput:geminiKey'));
  assert.strictEqual(fetchLog.length, n0, 'Gemini called without a key');
});
const keyEv = (key, from) => ({ commonEventObject: { parameters: { from: from || 'setup' }, formInputs: { geminiKey: { stringInputs: { value: [key] } } } } });
t('saveKey: malformed key refused locally, rejected key NOT saved, good key saved + tested', () => {
  const n0 = fetchLog.length;
  api.saveKey(keyEv('abc'));
  assert.strictEqual(fetchLog.length, n0); assert.ok(!store['mi.geminiKey']);
  UrlFetchApp.fetch = geminiErr(400, 'INVALID_ARGUMENT', 'API key not valid. Please pass a valid API key.', 'API_KEY_INVALID');
  const bad = card(api.saveKey(keyEv('AIzaSyBAD00000000000000000000000000000000')));
  assert.ok(!store['mi.geminiKey'] && /Not saved/.test(bad), bad);
  let sentBody = null;
  UrlFetchApp.fetch = (url, o) => { fetchLog.push(url); sentBody = JSON.parse(o.payload); assert.strictEqual(o.headers['x-goog-api-key'], TEST_KEY); return { getResponseCode: () => 200, getContentText: () => '{"candidates":[{"content":{"parts":[{"text":"OK"}]}}]}' }; };
  args2.length = 0;
  const res = card(api.saveKey(keyEv('  ' + TEST_KEY + ' ')));
  assert.strictEqual(store['mi.geminiKey'], TEST_KEY);
  assert.strictEqual(JSON.parse(store['mi.keyStatus']).state, 'ok');
  assert.ok(sentBody.generationConfig.maxOutputTokens <= 10, 'test call should be tiny');
  assert.ok(/Key saved and working/.test(res) && texts().includes('TextButton:⚙ Control panel'), res);
});
t('saveKey: a quota-limited key is still saved (it is valid) with a quota status', () => {
  UrlFetchApp.fetch = geminiErr(429, 'RESOURCE_EXHAUSTED', 'Quota exceeded for metric');
  const res = card(api.saveKey(keyEv(TEST_KEY, 'change')));
  assert.strictEqual(store['mi.geminiKey'], TEST_KEY); assert.strictEqual(JSON.parse(store['mi.keyStatus']).state, 'quota');
  assert.ok(res.includes('popCard') && /usage limit/.test(res), res);
});
t('control panel: account, masked key + status, model, version, usage, defaults, links, reset', () => {
  UrlFetchApp.fetch = okModel;
  args2.length = 0;
  const out = card(api.openControlPanel({}));
  const tx = texts();
  assert.ok(out.includes('pushCard'));
  assert.ok(tx.includes('DecoratedText:alex@acmecorp.com'), 'account');
  assert.ok(tx.includes('DecoratedText:••••••••Kq9Z') && !out.includes(TEST_KEY), 'masked key only');
  assert.ok(out.includes('Usage limit reached'), 'status');
  assert.ok(tx.includes('DecoratedText:gemini-3.5-flash-lite'), 'model');
  assert.ok(tx.includes('DecoratedText:Agreed v' + api.VERSION) && out.includes('Control panel · v' + api.VERSION));
  assert.ok(out.includes('CHANGELOG.md'), 'changelog link');
  ['Change key', 'Test key', 'Remove key', 'Save settings', 'Help', 'Privacy', 'Report a problem', 'Source code', 'Reset all settings…']
    .forEach(b => assert.ok(tx.includes('TextButton:' + b), b));
  ['set_duration', 'set_tz', 'set_reminder', 'set_company', 'set_addresses', 'set_model'].forEach(f => assert.ok(tx.includes('SelectionInput:' + f) || tx.includes('TextInput:' + f), f));
  assert.ok(out.includes('Follow my Google Calendar (Asia/Jerusalem)'), 'calendar zone option');
  assert.ok(out.includes('/issues/new'), 'issues link');
  assert.ok(tx.includes('DecoratedText:0') || /AI checks this month/.test(out));
});
const FREE_LINE = 'Google may use the email text sent to Gemini to improve its products, and people may review it. Not recommended for work or sensitive email.';
const PAID_LINE = 'Google doesn\'t use your data to improve its products. Recommended for work email.';
const plain = (x) => x.replace(/\\u0027/g, "'");
t('key type: exact wording, two options, stored as free | paid', () => {
  assert.strictEqual(api.KEY_TYPES.free.label, 'Free key'); assert.strictEqual(api.KEY_TYPES.free.line, FREE_LINE);
  assert.strictEqual(api.KEY_TYPES.paid.label, 'Paid key (billing on)'); assert.strictEqual(api.KEY_TYPES.paid.line, PAID_LINE);
  assert.deepStrictEqual(Object.keys(api.KEY_TYPES), ['free', 'paid']);
});
t('key type: not chosen -> treated as Free, setup card offers both with one line each, panel warns', () => {
  delete store['mi.keyType'];
  assert.strictEqual(api.Settings.keyType(), 'free'); assert.strictEqual(api.Settings.keyTypeChosen(), false);
  args2.length = 0;
  const setup = plain(card(api.Panel.setupCard(null, 'setup')));
  assert.ok(texts().includes('SelectionInput:keyType'), 'radio on the setup card');
  assert.ok(setup.includes('RADIO_BUTTON') && setup.includes('"Free key","free",true') && setup.includes('"Paid key (billing on)","paid",false'), setup.slice(0, 300));
  assert.ok(setup.includes(FREE_LINE) && setup.includes(PAID_LINE), 'one line per option');
  assert.ok(/Nothing is sent to the author of this add-on, whichever key type/.test(setup));
  assert.ok(setup.includes('https://ai.google.dev/gemini-api/docs/billing'), 'billing help link');
  args2.length = 0;
  const panel = plain(card(api.openControlPanel({})));
  assert.ok(texts().includes('DecoratedText:Free key') && panel.includes('Not chosen yet, so treated as a free key'), 'shows Free when unset');
  assert.ok(panel.includes('⚠ ' + FREE_LINE), 'free warning shown');
  assert.ok(texts().includes('SelectionInput:set_keytype') && texts().includes('TextButton:Save key type'));
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'appsscript.json'), 'utf8'));
  assert.ok(man.addOns.common.openLinkUrlPrefixes.includes('https://ai.google.dev/'), 'billing link allowed');
});
t('key type: Save key type -> Paid shown with its line and no free warning; bad values are refused', () => {
  const kt = (v, f) => ({ commonEventObject: { parameters: {}, formInputs: { [f || 'set_keytype']: { stringInputs: { value: [v] } } } } });
  args2.length = 0;
  const out = plain(card(api.saveKeyType(kt('paid'))));
  assert.strictEqual(store['mi.keyType'], 'paid');
  assert.ok(out.includes('Key type saved: Paid key (billing on)') && texts().includes('DecoratedText:Paid key (billing on)'), out.slice(0, 300));
  assert.ok(out.includes(PAID_LINE) && !out.includes('⚠ ' + FREE_LINE) && !out.includes('Not chosen yet'));
  assert.ok(out.includes('"Paid key (billing on)","paid",true'), 'radio preselects the saved type');
  assert.ok(plain(card(api.saveKeyType(kt('enterprise')))).includes('Pick Free key or Paid key'));
  assert.strictEqual(store['mi.keyType'], 'paid', 'invalid value ignored');
  api.saveKeyType(kt('free')); assert.strictEqual(store['mi.keyType'], 'free');
  args2.length = 0; const back = plain(card(api.openControlPanel({})));
  assert.ok(back.includes('⚠ ' + FREE_LINE) && !back.includes('Not chosen yet'));
});
t('key type: saveKey stores the choice from the setup card; the key is used the same way either way', () => {
  const sent = {};
  const capture = (label) => (url, o) => { sent[label] = { url, headers: o.headers, payload: o.payload }; return { getResponseCode: () => 200, getContentText: () => '{"candidates":[{"content":{"parts":[{"text":"OK"}]}}]}' }; };
  const ev2 = (type) => ({ commonEventObject: { parameters: { from: 'change' }, formInputs: { geminiKey: { stringInputs: { value: [TEST_KEY] } }, keyType: { stringInputs: { value: [type] } } } } });
  UrlFetchApp.fetch = capture('paid'); api.saveKey(ev2('paid')); assert.strictEqual(store['mi.keyType'], 'paid');
  UrlFetchApp.fetch = capture('free'); api.saveKey(ev2('free')); assert.strictEqual(store['mi.keyType'], 'free');
  assert.deepStrictEqual(sent.paid, sent.free, 'key type must not change the request');
  const se = (o) => ({ commonEventObject: { parameters: {}, formInputs: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { stringInputs: { value: [v] } }])) } });
  api.saveSettings(se({ set_duration: '30', set_tz: 'calendar', set_reminder: 'default', set_company: '', set_addresses: '', set_model: '', set_keytype: 'paid' }));
  assert.strictEqual(store['mi.keyType'], 'paid', 'Save settings also keeps the radio on the same card');
  delete store['mi.keyType'];
  UrlFetchApp.fetch = okModel; store['mi.keyStatus'] = JSON.stringify({ state: 'ok', atMs: 1 });
});
t('control panel is reachable from the ⋮ menu (universal action) and the manifest lists it', () => {
  const out = card(api.openControlPanelUniversal({}));
  assert.ok(out.includes('displayAddOnCards'));
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'appsscript.json'), 'utf8'));
  assert.ok(man.addOns.common.universalActions.some(a => a.runFunction === 'openControlPanelUniversal'));
});
t('Test key updates the status; invalid key is reported as rejected', () => {
  UrlFetchApp.fetch = () => ({ getResponseCode: () => 200, getContentText: () => '{}' });
  api.testSavedKey({}); assert.strictEqual(JSON.parse(store['mi.keyStatus']).state, 'ok');
  UrlFetchApp.fetch = geminiErr(400, 'INVALID_ARGUMENT', 'API key expired. Please renew the API key.', 'API_KEY_INVALID');
  args2.length = 0;
  const out = card(api.testSavedKey({}));
  assert.strictEqual(JSON.parse(store['mi.keyStatus']).state, 'invalid_key'); assert.ok(out.includes('Rejected by Google'), out);
  UrlFetchApp.fetch = okModel;
});
t('usage: each AI check counts once per user per month; cached reopen does not count', () => {
  store['mi.keyStatus'] = JSON.stringify({ state: 'ok', atMs: 1 });
  const k = 'mi.usage.2026-12'; const u0 = Number(store[k] || 0);
  clearResults(); restoreThread();
  Object.assign(fakeModel, { status: 'proposed', agreed_time: undefined, confidence: 0.85, proposed_slots: [
    { start_local: '2026-12-08T14:00', timezone: 'America/New_York', date_text: 'Tuesday', weekday: 'tuesday', message_index: 1 }] });
  api.onGmailMessageOpen(ev); api.onGmailMessageOpen(ev);
  assert.strictEqual(Number(store[k]), u0 + 1);
  args2.length = 0; api.openControlPanel({});
  assert.ok(texts().includes('DecoratedText:' + (u0 + 1)), texts());
});
t('friendly errors: invalid key / quota / busy / network each get a clear card + manual form', () => {
  const cases = [
    [geminiErr(400, 'INVALID_ARGUMENT', 'API key not valid.', 'API_KEY_INVALID'), 'Gemini key problem', /rejected/, true],
    [geminiErr(429, 'RESOURCE_EXHAUSTED', 'Quota exceeded'), 'Gemini usage limit reached', /usage limit/, true],
    [geminiErr(503, 'UNAVAILABLE', 'The model is overloaded. Please try again later.'), 'Gemini is busy', /busy right now/, false],
    [() => { throw new Error('DNS error'); }, 'Couldn\'t reach Gemini', /connection/, false]];
  cases.forEach(([f, head, re, panelBtn]) => {
    clearResults(); UrlFetchApp.fetch = f; args2.length = 0;
    const out = card(api.recheck({ gmail: ev.gmail, commonEventObject: { parameters: {} } }));
    assert.ok(out.includes(head) && re.test(out), head + ' :: ' + out.slice(0, 400));
    assert.ok(texts().includes('DatePicker:date'), 'manual form missing');
    assert.strictEqual(texts().includes('TextButton:⚙ Open control panel'), panelBtn, head);
    assert.ok(!out.includes(TEST_KEY));
  });
  UrlFetchApp.fetch = okModel; store['mi.keyStatus'] = JSON.stringify({ state: 'ok', atMs: 1 });
});
const setEv = (o) => ({ commonEventObject: { parameters: {}, formInputs: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { stringInputs: { value: [v] } }])) } });
t('saveSettings: defaults apply to new invites (length, fixed zone, reminder, org name in titles)', () => {
  api.saveSettings(setEv({ set_duration: '45', set_tz: 'Europe/London', set_reminder: '10', set_company: 'Acme Corp', set_addresses: 'alex.m@gmail.com, nope', set_model: '' }));
  assert.strictEqual(store['mi.durationMin'], '45'); assert.strictEqual(store['mi.tzMode'], 'Europe/London');
  assert.strictEqual(store['mi.reminder'], '10'); assert.strictEqual(store['mi.company'], 'Acme Corp'); assert.strictEqual(store['mi.otherAddresses'], 'alex.m@gmail.com');
  assert.strictEqual(api.Gas.homeTz(), 'Europe/London');
  const d = api.Cards.manualDefaults_({ threadId: 'thr1', headerGuests: ['sam@globex.com', 'alex.m@gmail.com'] });
  assert.strictEqual(d.durationMin, 45); assert.strictEqual(d.tz, 'Europe/London'); assert.strictEqual(d.title, 'Globex <> Acme Corp');
  assert.ok(api.Gas.deps().myAddresses.includes('alex.m@gmail.com'));
  const n0 = inserted.length;
  api.createInvite(sendEv(withType(baseForm(fut(40)), 'meet', '')));
  assert.deepStrictEqual(inserted[n0].reminders, { useDefault: false, overrides: [{ method: 'popup', minutes: 10 }] });
  assert.strictEqual(inserted[n0].extendedProperties.private.addonVersion, api.VERSION);
  assert.strictEqual(card(api.saveSettings(setEv({ set_tz: 'Mars/Olympus' }))).includes('Unknown time zone'), true);
  api.saveSettings(setEv({ set_duration: '30', set_tz: 'calendar', set_reminder: 'default', set_company: '', set_addresses: '', set_model: '' }));
  assert.ok(!('mi.tzMode' in store) && !('mi.reminder' in store)); assert.strictEqual(api.Gas.homeTz(), 'Asia/Jerusalem');
});
t('time zone follows the calendar: manual form defaults to the calendar zone, never a hardcoded one', () => {
  const d = api.Cards.manualDefaults_({ threadId: 'thr1', headerGuests: ['sam@globex.com'] });
  assert.strictEqual(d.tz, 'Asia/Jerusalem'); assert.strictEqual(d.title, 'Meeting with Globex');
});
t('Remove key -> panel shows "No key yet" and threads go back to the setup card', () => {
  args2.length = 0; const out = card(api.removeKey({}));
  assert.ok(!store['mi.geminiKey'] && out.includes('No key yet') && texts().includes('TextButton:Add key'));
  clearResults(); args2.length = 0; api.onGmailMessageOpen(ev);
  assert.ok(texts().includes('TextInput:geminiKey'));
  store['mi.geminiKey'] = TEST_KEY;
});
t('Reset all settings asks first, then wipes only this user\'s settings and shows setup', () => {
  store['mi.durationMin'] = '60'; store['dis:thr1:x'] = '1';
  const confirm = card(api.confirmReset({}));
  assert.ok(confirm.includes('pushCard') && confirm.includes('Yes, reset everything') && confirm.includes('Cancel'));
  assert.ok(store['mi.geminiKey'], 'confirm card must not reset');
  assert.ok(card(api.doReset({ commonEventObject: { parameters: {} } })).includes('Not reset')); assert.ok(store['mi.geminiKey']);
  assert.ok(card(api.cancelNav({})).includes('popCard'));
  const out = card(api.doReset({ commonEventObject: { parameters: { confirm: 'yes' } } }));
  assert.deepStrictEqual(Object.keys(store), []); assert.ok(out.includes('popToRoot') && out.includes('geminiKey'));
  store['mi.geminiKey'] = TEST_KEY;
});
t('public edition ships no personal data, no hardcoded key, and only narrow scopes', () => {
  const files = fs.readdirSync(dir).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  // the public repo/site owner handle is allowed in URLs; nothing else personal
  const scrubbed = files.replace(/github\.com\/aharonzeff\/|aharonzeff\.github\.io\/|(agreed\.)?aharonzeff\.com\//g, '');
  assert.ok(!/aharon|zeff|five ?blocks|fiveblocks|pinny|@gmail\.com['"]|AIza[0-9A-Za-z_-]{30,}/i.test(scrubbed), 'personal data or key in src/');
  assert.ok(!/getScriptProperties\(\)\.getProperty\('GEMINI_API_KEY'\)/.test(files));
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'appsscript.json'), 'utf8'));
  assert.deepStrictEqual(man.oauthScopes.slice().sort(), [
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/gmail.addons.current.message.readonly',
    'https://www.googleapis.com/auth/gmail.addons.execute',
    'https://www.googleapis.com/auth/script.external_request',
    'https://www.googleapis.com/auth/userinfo.email']);
  assert.deepStrictEqual(man.urlFetchWhitelist, ['https://generativelanguage.googleapis.com/']);
  // every link the cards open must be allowlisted (Workspace add-on manifest rule)
  const cfgSrc = fs.readFileSync(path.join(dir, 'Config.gs'), 'utf8');
  const links = Object.values(eval('(function(){' + cfgSrc.replace(/PropertiesService/g, '({getScriptProperties:()=>({getProperty:()=>null})})') + '; return links_(); })()'));
  links.forEach(u => assert.ok(man.addOns.common.openLinkUrlPrefixes.some(pf => u.startsWith(pf)), 'not allowlisted: ' + u));
  man.addOns.common.universalActions.filter(a => a.openLink).forEach(a => assert.ok(man.addOns.common.openLinkUrlPrefixes.some(pf => a.openLink.startsWith(pf)), a.openLink));
});
console.log('\n' + ok + ' smoke tests passed');
