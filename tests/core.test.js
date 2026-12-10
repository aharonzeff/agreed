// Node unit tests for Core.gs (pure logic). Run: node tests/core.test.js
const fs = require('fs'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'Core.gs'), 'utf8');
const m = { exports: {} }; new Function('module', src)(m); const Core = m.exports;

function offsetMinutes(tz, ms) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date(ms));
  const z = parts.find(p => p.type === 'timeZoneName').value; // "GMT-05:00" or "GMT"
  const mm = z.match(/GMT([+-])(\d{2}):(\d{2})/); if (!mm) return 0;
  return (mm[1] === '-' ? -1 : 1) * (Number(mm[2]) * 60 + Number(mm[3]));
}
const sha1Hex = s => crypto.createHash('sha1').update(s, 'utf8').digest('hex');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

// --- ambiguous dates
t('monday 7/12 sent Tue Dec 1 2026 -> Mon Dec 7 2026', () => {
  const r = Core.reconcileDate('2027-07-12', 'monday 7/12', 'monday', '2026-12-01');
  assert.strictEqual(r.date, '2026-12-07'); assert.ok(r.reinterpreted); assert.ok(r.note.includes('2026-12-07'));
});
t('12/7 without weekday -> nearest future (Dec 7)', () => {
  assert.strictEqual(Core.reconcileDate('2026-12-07', '12/7', '', '2026-12-01').date, '2026-12-07');
});
t('1/2 sent Dec 20 -> Jan 2 2027 (nearest)', () => {
  assert.strictEqual(Core.reconcileDate('2026-01-02', '1/2', '', '2026-12-20').date, '2027-01-02');
});
t('weekday mismatch with no numeric date -> next such weekday', () => {
  const r = Core.reconcileDate('2026-12-08', 'Thursday', 'thursday', '2026-12-01');
  assert.strictEqual(r.date, '2026-12-03');
});
t('weekday matches -> unchanged', () => {
  const r = Core.reconcileDate('2026-12-03', 'Thursday', 'thursday', '2026-12-01');
  assert.strictEqual(r.date, '2026-12-03'); assert.ok(!r.reinterpreted);
});

// --- time zones (US/Israel DST mismatch weeks)
t('NY 11:00 on Dec 3 2026 = 16:00Z', () => {
  assert.strictEqual(new Date(Core.zonedToInstant('2026-12-03T11:00', 'America/New_York', offsetMinutes)).toISOString(), '2026-12-03T16:00:00.000Z');
});
t('NY 10:00 on Mar 16 2027 (US on DST, Israel not yet) = 14:00Z', () => {
  const ms = Core.zonedToInstant('2027-03-16T10:00', 'America/New_York', offsetMinutes);
  assert.strictEqual(new Date(ms).toISOString(), '2027-03-16T14:00:00.000Z');
  assert.strictEqual(offsetMinutes('Asia/Jerusalem', ms), 120); // so 16:00 Israel = 6h gap
});
t('Jerusalem 09:00 on Oct 26 2026 (Israel back to winter, US still DST)', () => {
  assert.strictEqual(new Date(Core.zonedToInstant('2026-10-26T09:00', 'Asia/Jerusalem', offsetMinutes)).toISOString(), '2026-10-26T07:00:00.000Z');
});
t('picker round trip is wall clock', () => {
  assert.strictEqual(Core.localFromPickerMs(Core.pickerMsFromLocal('2026-12-07T09:30')), '2026-12-07T09:30:00');
});
t('addMinutesLocal', () => assert.strictEqual(Core.addMinutesLocal('2026-12-07T23:45', 30), '2026-12-08T00:15:00'));
t('normalizeTz aliases', () => {
  assert.strictEqual(Core.normalizeTz('EST'), 'America/New_York');
  assert.strictEqual(Core.normalizeTz('Europe/London'), 'Europe/London');
  assert.strictEqual(Core.normalizeTz('bogus zone'), '');
});
t('event id deterministic, base32hex-safe', () => {
  const a = Core.eventIdFor('18c2', Date.UTC(2026, 11, 3, 16), sha1Hex), b = Core.eventIdFor('18c2', Date.UTC(2026, 11, 3, 16), sha1Hex);
  assert.strictEqual(a, b); assert.ok(/^[0-9a-v]{40}$/.test(a));
  assert.strictEqual(a, sha1Hex('18c2|2026-12-03T16:00Z'));
});

// --- stripping
t('strip English Gmail quote + signature', () => {
  const body = 'Tuesday 2pm works.\n\n--\nSam Rivera\nGlobex\n\nOn Mon, Nov 30, 2026 at 9:00 AM Alex Morgan <alex@acmecorp.com> wrote:\n> old text';
  assert.strictEqual(Core.cleanBody(body, 1500), 'Tuesday 2pm works.');
});
t('strip Hebrew Gmail header with bidi marks', () => {
  const body = 'מתאים לי יום שני ב-9:30\n\n\u202bבתאריך יום ב׳, 30 בנוב׳ 2026 ב-14:05 מאת \u202aAlex Morgan\u202c\u200f <\u202aalex@acmecorp.com\u202c\u200f>:\u202c\nטקסט ישן';
  assert.strictEqual(Core.cleanBody(body, 1500), 'מתאים לי יום שני ב-9:30');
});
t('strip Outlook From/Sent block (Hebrew)', () => {
  const body = 'Works for me.\n\nמאת: Sam <sam@x.com>\nנשלח: יום שני 30 נובמבר 2026\nאל: Alex\nold';
  assert.strictEqual(Core.cleanBody(body, 1500), 'Works for me.');
});
t('Sent from my iPhone + forwarded header', () => {
  assert.strictEqual(Core.cleanBody('ok 3pm\nSent from my iPhone', 1500), 'ok 3pm');
  assert.strictEqual(Core.cleanBody('see below\n---------- Forwarded message ---------\nFrom: x', 1500), 'see below');
});
t('sender hints keep signature', () => {
  const h = Core.senderHints([{ from: 'Sam <sam@globex.com>', body: 'Hi\n--\nSam Rivera | Austin, TX | (248) 555' }]);
  assert.ok(h['sam@globex.com'].includes('Austin, TX'));
});

// --- pre-filter
const me = ['alex@acmecorp.com'];
const now = Date.UTC(2026, 11, 1, 12);
const msg = (body, extra) => Object.assign({ from: 'sam@globex.com', to: 'alex@acmecorp.com', cc: '', dateMs: now - 3600e3, body, listUnsubscribe: '' }, extra || {});
const pf = (msgs, force) => Core.prefilter({ subject: 'Re: intro', messages: msgs }, { myAddresses: me, nowMs: now, maxAgeDays: 21, force });
t('prefilter passes on real time', () => assert.ok(pf([msg('Tuesday at 2:00 PM works')]).ok));
t('prefilter passes on monday 7/12 9:30', () => assert.ok(pf([msg('monday 7/12 9:30?')]).ok));
t('prefilter rejects scheduling words only', () => assert.ok(!pf([msg("Let's set up a call to meet soon")]).ok));
t('prefilter rejects newsletters', () => assert.ok(!pf([msg('Webinar Dec 3 at 11:00', { listUnsubscribe: '<mailto:x>' })]).ok));
t('prefilter rejects when not on To/Cc', () => assert.ok(!pf([msg('Dec 3 at 11:00', { to: 'other@x.com' })]).ok));
t('prefilter rejects old threads', () => assert.ok(!pf([msg('Dec 3 at 11:00', { dateMs: now - 30 * 86400e3 })]).ok));
t('force skips only the pattern test', () => { assert.ok(pf([msg('sounds good')], true).ok); assert.ok(!pf([msg('x', { to: 'o@x.com' })], true).ok); });
t('Hebrew time passes', () => assert.ok(pf([msg('נדבר מחר בשעה 10')]).ok));

// --- validate
const deps = { offsetMinutes, nowMs: now, myAddresses: me, homeTz: 'Asia/Jerusalem', defaultDuration: 30, maxDaysAhead: 120,
  titleExternal: '{company} <> Acme Corp', titleInternal: 'Alex / {first}', internalDomains: ['acmecorp.com'], ourCompany: 'Acme Corp',
  agreedMinConfidence: 0.7, nowYmd: '2026-12-01' };
const ctx = { threadId: 't1', messages: [msg('x', { dateLocalYmd: '2026-12-01', cc: 'dana@globex.com' })] };
t('validate agreed + filters invented attendees + reconciles 7/12', () => {
  const r = Core.validate({ status: 'agreed', agreed_time: { start_local: '2027-07-12T09:30', timezone: 'EST', date_text: 'monday 7/12 9:30', weekday: 'monday', message_index: 0 },
    proposed_slots: [], attendees: [{ email: 'sam@globex.com', name: 'Sam' }, { email: 'evil@attacker.com' }],
    company: 'Globex', title: 'Globex <> Acme Corp', evidence: 'monday 7/12 9:30', confidence: 0.9, duration_minutes: 30, invite_sender: 'me' }, ctx, deps);
  assert.strictEqual(r.status, 'agreed'); assert.strictEqual(r.agreed.startLocal, '2026-12-07T09:30');
  assert.strictEqual(r.agreed.tz, 'America/New_York');
  assert.deepStrictEqual(r.attendees.map(a => a.email), ['sam@globex.com']);
});
t('low confidence agreed becomes a proposed slot', () => {
  const r = Core.validate({ status: 'agreed', agreed_time: { start_local: '2026-12-03T11:00', timezone: 'America/New_York', date_text: 'Thursday', weekday: 'thursday', message_index: 0 },
    proposed_slots: [], attendees: [], company: '', title: '', evidence: '', confidence: 0.4, duration_minutes: 0, invite_sender: 'unknown' }, ctx, deps);
  assert.strictEqual(r.status, 'proposed'); assert.strictEqual(r.slots.length, 1);
  assert.strictEqual(r.title, 'Globex <> Acme Corp');
  assert.strictEqual(r.attendees.length, 2);
});
t('external title from model kept when it names the company', () => {
  const r = Core.validate({ status: 'none', proposed_slots: [], attendees: [], company: 'Globex', title: '"Re: Globex <> Acme Corp"',
    evidence: '', confidence: 0.9, duration_minutes: 30, invite_sender: 'me' }, ctx, deps);
  assert.strictEqual(r.title, 'Globex <> Acme Corp');
});
t('company "Acme Corp" from model is replaced by the external domain', () => {
  const r = Core.validate({ status: 'none', proposed_slots: [], attendees: [], company: 'Acme Corp', title: 'Acme Corp and Acme Corp',
    evidence: '', confidence: 0.9, duration_minutes: 30, invite_sender: 'me' }, ctx, deps);
  assert.strictEqual(r.title, 'Globex <> Acme Corp'); assert.strictEqual(r.company, 'Globex');
});
const ictx = { threadId: 't2', messages: [msg('x', { from: 'Pat <pat@acmecorp.com>', dateLocalYmd: '2026-12-01' })] };
t('internal thread: never "Acme Corp and Acme Corp"; uses topic', () => {
  const r = Core.validate({ status: 'none', proposed_slots: [], attendees: [{ email: 'pat@acmecorp.com', name: 'Pat Cohen' }], company: 'Acme Corp',
    topic: 'Q1 pricing review', title: 'Acme Corp and Acme Corp', evidence: '', confidence: 0.9, duration_minutes: 30, invite_sender: 'me' }, ictx, deps);
  assert.strictEqual(r.title, 'Q1 pricing review');
});
t('internal thread without topic -> "Alex / Pat"', () => {
  const r = Core.validate({ status: 'none', proposed_slots: [], attendees: [{ email: 'pat@acmecorp.com' }], company: 'Acme Corp',
    topic: '', title: 'Acme Corp and Acme Corp', evidence: '', confidence: 0.9, duration_minutes: 30, invite_sender: 'me' }, ictx, deps);
  assert.strictEqual(r.title, 'Alex / Pat');
});
t('sanitizeTitle rejects Acme Corp-only titles', () => {
  ['Acme Corp and Acme Corp', 'Acme Corp <> Acme Corp', 'Acme Corp', '  ', '---'].forEach(x => assert.strictEqual(Core.sanitizeTitle(x, 'Acme Corp'), '', x));
  assert.strictEqual(Core.sanitizeTitle('Fwd: Re: Budget call', 'Acme Corp'), 'Budget call');
});
t('date picker helpers survive UTC or local midnight', () => {
  const ms = Core.dateToPickerMs('2026-12-07');
  assert.strictEqual(Core.dateFromPickerMs(ms), '2026-12-07');
  assert.strictEqual(Core.dateFromPickerMs(ms - 2 * 3600e3), '2026-12-07');   // Israel local midnight
  assert.strictEqual(Core.dateFromPickerMs(ms + 5 * 3600e3), '2026-12-07');   // New York local midnight
});
// --- live bug 1 Dec 2026: Alex to himself "ok - lets meet on monday 7/12 9:30" -> Nothing found
const lctx = { threadId: 't3', messages: [
  msg('---------- Forwarded message ---------\nFrom: someone', { from: 'Pat Lee <pat@acmecorp.com>', dateLocalYmd: '2026-12-01' }),
  msg('thanks. ignore', { from: 'alex@acmecorp.com', to: 'pat@acmecorp.com', dateLocalYmd: '2026-12-01' }),
  msg('ok - lets meet on monday 7/12 9:30\n\nOn Tue, Dec 1, 2026 at 12:30 PM Alex Morgan <alex@acmecorp.com> wrote:\n> thanks. ignore',
    { from: 'alex@acmecorp.com', to: 'alex@acmecorp.com', dateLocalYmd: '2026-12-01' })] };
const base = { proposed_slots: [], attendees: [], company: '', topic: '', title: '', evidence: '', duration_minutes: 30, invite_sender: 'me' };
t('model "none" but with a time -> offered as an option (not hidden)', () => {
  const r = Core.validate(Object.assign({}, base, { status: 'none', confidence: 0.3,
    agreed_time: { start_local: '2026-12-07T09:30', timezone: 'Asia/Jerusalem', date_text: 'monday 7/12 9:30', weekday: 'monday', message_index: 2 } }), lctx, deps);
  assert.strictEqual(r.status, 'proposed'); assert.strictEqual(r.slots[0].startLocal, '2026-12-07T09:30'); assert.strictEqual(r.modelStatus, 'none');
});
t('model read 7/12 as July 12 with empty date_text -> body scan finds "monday 7/12" -> Dec 7', () => {
  const r = Core.validate(Object.assign({}, base, { status: 'agreed', confidence: 0.9,
    agreed_time: { start_local: '2027-07-12T09:30', timezone: 'Asia/Jerusalem', date_text: '', weekday: '', message_index: 2 } }), lctx, deps);
  assert.strictEqual(r.status, 'agreed'); assert.strictEqual(r.agreed.startLocal, '2026-12-07T09:30'); assert.ok(r.agreed.dateNote);
});
t('model July 12 2026 (past), no numeric date anywhere -> day/month swap -> Dec 7', () => {
  const c2 = { threadId: 't4', messages: [msg('lets meet monday at 9:30', { dateLocalYmd: '2026-12-01' })] };
  const r = Core.validate(Object.assign({}, base, { status: 'agreed', confidence: 0.9,
    agreed_time: { start_local: '2026-07-12T09:30', timezone: 'Asia/Jerusalem', date_text: 'monday', weekday: '', message_index: 0 } }), c2, deps);
  assert.strictEqual(r.agreed.startLocal, '2026-12-07T09:30'); assert.ok(r.agreed.ambiguous);
});
t('a truly past time is dropped with a reason', () => {
  const r = Core.validate(Object.assign({}, base, { status: 'agreed', confidence: 0.9,
    agreed_time: { start_local: '2026-11-20T09:30', timezone: 'Asia/Jerusalem', date_text: 'Nov 20 2026', weekday: '', message_index: 0 } }), ctx, deps);
  assert.strictEqual(r.status, 'none'); assert.ok(/in the past/.test(r.dropped[0]), r.dropped[0]);
});
t('prompt tells the model a self-sent decided time counts as agreed', () => {
  assert.ok(Core.systemPrompt(me, 'Tue', 'Asia/Jerusalem').includes('even if they sent it to themselves'));
});
t('invite_sender other -> agreed_other_sender', () => {
  const r = Core.validate({ status: 'agreed', agreed_time: { start_local: '2026-12-03T11:00', timezone: 'America/New_York', date_text: 'Dec 3', weekday: '', message_index: 0 },
    proposed_slots: [], attendees: [], company: 'W', title: 'W and Acme Corp', evidence: '', confidence: 0.9, duration_minutes: 30, invite_sender: 'other' }, ctx, deps);
  assert.strictEqual(r.status, 'agreed_other_sender');
});
t('Jan 5 kept in current year gets bumped to next year', () => {
  const r = Core.validate({ status: 'agreed', agreed_time: { start_local: '2026-01-05T10:00', timezone: 'Asia/Jerusalem', date_text: 'Jan 5', weekday: '', message_index: 0 },
    proposed_slots: [], attendees: [], company: 'W', title: 'W and Acme Corp', evidence: '', confidence: 0.9, duration_minutes: 30, invite_sender: 'me' }, ctx, deps);
  assert.strictEqual(r.agreed.startLocal, '2027-01-05T10:00');
});

// --- duplicates
const S = Date.UTC(2026, 11, 3, 16), E = S + 30 * 60e3;
const ev = (o) => Object.assign({ id: 'e', status: 'confirmed', allDay: false, summary: 'x', emails: [], selfDeclined: false, startMs: S, endMs: E }, o);
const opts = { hardPadMin: 30, rescheduleMinDiffMin: 15 };
const cls = (own, near) => Core.classifyDuplicates({ startMs: S, endMs: E }, ['sam@globex.com'], own, near, 'Globex', opts);
t('client-organized invite overlapping = hard', () => assert.ok(cls([], [ev({ emails: ['sam@globex.com'], startMs: S + 45 * 60e3, endMs: S + 75 * 60e3 })]).hard));
t('same attendee 7h away = tz warning only', () => { const c = cls([], [ev({ emails: ['sam@globex.com'], startMs: S + 7 * 3600e3, endMs: S + 7.5 * 3600e3 })]); assert.ok(!c.hard); assert.strictEqual(c.tzWarn.length, 1); });
t('title match = warning only', () => { const c = cls([], [ev({ summary: 'Globex account review' })]); assert.ok(!c.hard); assert.strictEqual(c.titleWarn.length, 1); });
t('cancelled / declined ignored', () => { const c = cls([], [ev({ emails: ['sam@globex.com'], status: 'cancelled' }), ev({ id: 'd', emails: ['sam@globex.com'], selfDeclined: true })]); assert.ok(!c.hard); });
t('own event 2h off = reschedule', () => { const c = cls([ev({ id: 'own', startMs: S + 2 * 3600e3, endMs: S + 2.5 * 3600e3 })], []); assert.strictEqual(c.reschedule.diffMin, 120); assert.ok(!c.hard); });
t('own event 10 min off = hard', () => assert.ok(cls([ev({ id: 'own', startMs: S + 10 * 60e3 })], []).hard));
t('parseModelJson tolerates fences', () => assert.strictEqual(Core.parseModelJson('```json\n{"a":1}\n```').a, 1));
t('prompts build', () => { assert.ok(Core.systemPrompt(me, 'Tue', 'Asia/Jerusalem').includes('7/12')); assert.ok(Core.userPrompt('s', {}, [{ from: 'a', sentLocal: 'x', body: 'b' }]).includes('[0] From: a')); });

// --- meeting type / location (updated Dec 2 2026: Google Meet or In person only)
t('normalizeMeetingType maps model and form values', () => {
  assert.strictEqual(Core.normalizeMeetingType('in_person'), 'in_person');
  assert.strictEqual(Core.normalizeMeetingType('In person'), 'in_person');
  assert.strictEqual(Core.normalizeMeetingType('online'), 'meet');
  assert.strictEqual(Core.normalizeMeetingType('google_meet'), 'meet');
  assert.strictEqual(Core.normalizeMeetingType('Google Meet'), 'meet');
  assert.strictEqual(Core.normalizeMeetingType('meet'), 'meet');
  assert.strictEqual(Core.normalizeMeetingType('ZOOM'), 'meet');
  assert.strictEqual(Core.normalizeMeetingType('other_online'), 'meet');
  assert.strictEqual(Core.normalizeMeetingType('unknown'), '');
  assert.strictEqual(Core.normalizeMeetingType(''), '');
  assert.strictEqual(Core.normalizeMeetingType(undefined), '');
  assert.strictEqual(Core.normalizeMeetingType('meeting'), '');
});
t('cleanLocation trims, caps, and drops placeholders and bare URLs', () => {
  assert.strictEqual(Core.cleanLocation('  Cafe Aroma,\n 12 Main St  '), 'Cafe Aroma, 12 Main St');
  assert.strictEqual(Core.cleanLocation('x'.repeat(500)).length, 200);
  ['', 'TBD', 'online', 'Zoom', 'n/a', 'https://zoom.us/j/1'].forEach(x => assert.strictEqual(Core.cleanLocation(x), '', x));
});
t('resolveMeeting: Google Meet is the default and keeps an optional location', () => {
  const m = Core.resolveMeeting({});
  assert.strictEqual(m.type, 'meet'); assert.ok(m.wantsMeet); assert.deepStrictEqual(m.problems, []); assert.strictEqual(m.eventLocation, '');
  const m2 = Core.resolveMeeting({ type: 'meet', location: 'Our office' });
  assert.strictEqual(m2.eventLocation, 'Our office'); assert.ok(m2.wantsMeet);
  assert.strictEqual(Core.resolveMeeting({ type: 'garbage' }).type, 'meet');
  assert.strictEqual(Core.resolveMeeting({ type: 'zoom' }).type, 'meet');
  assert.ok(Core.resolveMeeting({ type: 'zoom' }).wantsMeet);
});
t('resolveMeeting: in person needs a location and never wants a Meet link', () => {
  const bad = Core.resolveMeeting({ type: 'in_person', location: '  ' });
  assert.strictEqual(bad.problems.length, 1); assert.ok(/location/i.test(bad.problems[0]));
  const ok = Core.resolveMeeting({ type: 'in_person', location: 'Cafe Aroma, Springfield' });
  assert.deepStrictEqual(ok.problems, []); assert.ok(!ok.wantsMeet); assert.strictEqual(ok.eventLocation, 'Cafe Aroma, Springfield');
  assert.ok(ok.descriptionExtra.includes('Cafe Aroma'));
});
t('composeDescription joins the note and the in-person place', () => {
  const p = Core.resolveMeeting({ type: 'in_person', location: 'Cafe Aroma' });
  assert.strictEqual(Core.composeDescription('Agenda: pricing', p), 'Agenda: pricing\n\nIn person at: Cafe Aroma');
  assert.strictEqual(Core.composeDescription('', p), 'In person at: Cafe Aroma');
  assert.strictEqual(Core.composeDescription('Just a note', Core.resolveMeeting({})), 'Just a note');
  assert.strictEqual(Core.composeDescription('', Core.resolveMeeting({})), '');
});
t('schema and prompt ask for meeting_type and location, not Zoom', () => {
  ['meeting_type', 'location'].forEach(k => assert.ok(Core.SCHEMA.properties[k], k));
  assert.ok(!Core.SCHEMA.properties.meeting_link);
  assert.ok(!Core.SCHEMA.required.includes('meeting_type'));
  const p = Core.systemPrompt(me, 'Tue', 'Asia/Jerusalem');
  assert.ok(p.includes('in_person') && p.includes('online') && p.includes('unknown') && /never invent/i.test(p));
  assert.ok(p.includes('always uses Google Meet'));
  assert.ok(!p.includes('meeting_link'));
});
const mkBase = (extra) => Object.assign({ status: 'agreed', agreed_time: { start_local: '2026-12-03T11:00', timezone: 'America/New_York', date_text: 'Thursday', weekday: 'thursday', message_index: 0 },
  proposed_slots: [], attendees: [], company: 'W', title: 'W <> Acme Corp', evidence: '', confidence: 0.9, duration_minutes: 30, invite_sender: 'me' }, extra);
t('validate: no meeting info -> Google Meet default (current behaviour)', () => {
  const r = Core.validate(mkBase({}), ctx, deps);
  assert.strictEqual(r.meetingType, 'meet'); assert.strictEqual(r.location, '');
  assert.strictEqual(Core.validate(mkBase({ meeting_type: 'unknown' }), ctx, deps).meetingType, 'meet');
  assert.strictEqual(Core.validate(mkBase({ meeting_type: 'online' }), ctx, deps).meetingType, 'meet');
});
t('validate: in person with a location', () => {
  const r = Core.validate(mkBase({ meeting_type: 'in_person', location: 'Cafe Aroma, 12 Main St' }), ctx, deps);
  assert.strictEqual(r.meetingType, 'in_person'); assert.strictEqual(r.location, 'Cafe Aroma, 12 Main St');
  assert.ok(!r.notes.some(n => /add the location/i.test(n)));
});
t('validate: in person without a location adds a note', () => {
  const r = Core.validate(mkBase({ meeting_type: 'in_person' }), ctx, deps);
  assert.strictEqual(r.meetingType, 'in_person'); assert.ok(r.notes.some(n => /add the location/i.test(n)));
});
t('validate: Zoom / Teams / other online tool -> Google Meet, optionally with a note', () => {
  const zctx = { threadId: 't9', messages: [msg('Here is my Zoom: https://us02web.zoom.us/j/222222222?pwd=x', { dateLocalYmd: '2026-12-01' })] };
  const a = Core.validate(mkBase({ meeting_type: 'zoom' }), zctx, deps);
  assert.strictEqual(a.meetingType, 'meet'); assert.ok(a.notes.some(n => /another video tool/i.test(n)));
  const b = Core.validate(mkBase({ meeting_type: 'unknown' }), zctx, deps);
  assert.strictEqual(b.meetingType, 'meet'); assert.ok(b.notes.some(n => /another video tool/i.test(n)));
  const c = Core.validate(mkBase({ meeting_type: 'in_person', location: 'Office' }), zctx, deps);
  assert.strictEqual(c.meetingType, 'in_person');
  const d = Core.validate(mkBase({ meeting_type: 'other_online', location: 'https://teams.microsoft.com/l/meetup-join/x' }), ctx, deps);
  assert.strictEqual(d.meetingType, 'meet'); assert.strictEqual(d.location, '');
  const e = Core.validate(mkBase({ meeting_type: 'google_meet' }), ctx, deps);
  assert.strictEqual(e.meetingType, 'meet'); assert.ok(!e.notes.some(n => /another video tool/i.test(n)));
});

// ---- public edition: identity, titles without a configured company, key handling, errors, reminders
t('identityFor: work domain is internal, personal domain is not, extra addresses merged', () => {
  const a = Core.identityFor('Alex@AcmeCorp.com', '', ['alex.personal@gmail.com', 'junk']);
  assert.deepStrictEqual(a.myAddresses, ['alex@acmecorp.com', 'alex.personal@gmail.com']);
  assert.deepStrictEqual(a.internalDomains, ['acmecorp.com']); assert.deepStrictEqual(a.ourNames, ['acmecorp']);
  const g = Core.identityFor('someone@gmail.com', 'My Studio');
  assert.deepStrictEqual(g.internalDomains, []); assert.strictEqual(g.ourCompany, 'My Studio');
});
t('default titles: no company -> "Meeting with X"; with company -> "X <> Us"', () => {
  assert.deepStrictEqual(Core.defaultTitleTemplates(''), { external: 'Meeting with {company}', internal: 'Sync with {first}' });
  assert.strictEqual(Core.defaultTitleTemplates('Acme').external, '{company} <> Acme');
  const gd = { ourCompany: '', ourNames: ['acmecorp'], internalDomains: ['acmecorp.com'] };
  assert.strictEqual(Core.buildTitle({}, [{ email: 'sam@globex.com', name: '' }], gd).title, 'Meeting with Globex');
  assert.strictEqual(Core.buildTitle({ title: 'Acme Corp and Acme Corp' }, [{ email: 'pat@acmecorp.com', name: 'Pat' }], gd).title, 'Sync with Pat');
  assert.strictEqual(Core.buildTitle({ company: 'AcmeCorp' }, [{ email: 'sam@globex.com', name: '' }], gd).company, 'Globex');
});
t('sanitizeTitle matches our names ignoring case and spaces', () => {
  assert.strictEqual(Core.sanitizeTitle('ACME corp <> AcmeCorp', ['acmecorp']), '');
  assert.strictEqual(Core.sanitizeTitle('Globex <> Acme Corp', ['acmecorp']), 'Globex <> Acme Corp');
  assert.strictEqual(Core.sanitizeTitle('Budget call', ''), 'Budget call');
});
t('system prompt is generic: no personal names, uses identity when given', () => {
  const p0 = Core.systemPrompt(['me@example.com'], 'Tue', 'UTC');
  assert.ok(!/aharon|five blocks|fiveblocks|israel time\)|azeff/i.test(p0.replace('"Israel time"', '')), 'personal data in prompt');
  assert.ok(p0.includes('me@example.com'));
  const p1 = Core.systemPrompt(['me@acme.com'], 'Tue', 'UTC', { ourCompany: 'Acme', internalDomains: ['acme.com'] });
  assert.ok(p1.includes('never Acme') && p1.includes('every participant is from acme.com'));
  assert.ok(Core.SCHEMA.properties.invite_sender.description.startsWith('me |'));
});
t('maskKey shows only the last 4 characters', () => {
  assert.strictEqual(Core.maskKey('AIzaSyA1234567890abcdefghijklmnopqrWXYZ'), '••••••••WXYZ');
  assert.strictEqual(Core.maskKey(''), ''); assert.strictEqual(Core.maskKey('short'), '••••••••');
});
t('keyProblem catches empty, spaced and malformed keys', () => {
  assert.ok(Core.keyProblem('')); assert.ok(Core.keyProblem('AIza abc')); assert.ok(Core.keyProblem('abc'));
  assert.ok(Core.keyProblem('AIzaSyA1234567890abcdefghijklmnop$rstuv'));
  assert.strictEqual(Core.keyProblem('AIzaSyA1234567890abcdefghijklmnopqrstuv'), '');
});
t('classifyGeminiError: invalid key, quota, busy, model, region, unknown', () => {
  const inv = JSON.stringify({ error: { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] } });
  assert.strictEqual(Core.classifyGeminiError(400, inv).kind, 'invalid_key');
  assert.strictEqual(Core.classifyGeminiError(403, JSON.stringify({ error: { status: 'PERMISSION_DENIED', message: 'Requests from this API key are blocked.' } })).kind, 'invalid_key');
  const q = Core.classifyGeminiError(429, JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' } }));
  assert.strictEqual(q.kind, 'quota'); assert.ok(q.retry && /billing/.test(q.message));
  assert.strictEqual(Core.classifyGeminiError(503, JSON.stringify({ error: { status: 'UNAVAILABLE', message: 'The model is overloaded.' } })).kind, 'busy');
  assert.strictEqual(Core.classifyGeminiError(500, 'boom').kind, 'busy');
  assert.strictEqual(Core.classifyGeminiError(404, JSON.stringify({ error: { status: 'NOT_FOUND', message: 'models/x is not found' } })).kind, 'bad_model');
  assert.strictEqual(Core.classifyGeminiError(400, JSON.stringify({ error: { status: 'FAILED_PRECONDITION', message: 'User location is not supported' } })).kind, 'blocked');
  const u = Core.classifyGeminiError(418, 'teapot'); assert.strictEqual(u.kind, 'unknown'); assert.ok(u.message.includes('418'));
});
t('classifyGeminiError: 402 depleted prepay credits is billing, not quota or busy', () => {
  const body = JSON.stringify({ error: { code: 402, status: 'RESOURCE_EXHAUSTED',
    message: 'Your prepayment credits are depleted. Please go to AI Studio at https://ai.studio/projects to manage your project and billing.' } });
  const c = Core.classifyGeminiError(402, body);
  assert.strictEqual(c.kind, 'billing'); assert.strictEqual(c.retry, false);
  // a plain 429 rate limit is still quota
  assert.strictEqual(Core.classifyGeminiError(429, JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' } })).kind, 'quota');
});
t('remindersFor maps the control panel choice to a Calendar reminders resource', () => {
  assert.deepStrictEqual(Core.remindersFor('default'), { useDefault: true });
  assert.deepStrictEqual(Core.remindersFor(undefined), { useDefault: true });
  assert.deepStrictEqual(Core.remindersFor('none'), { useDefault: false, overrides: [] });
  assert.deepStrictEqual(Core.remindersFor('15'), { useDefault: false, overrides: [{ method: 'popup', minutes: 15 }] });
  assert.deepStrictEqual(Core.remindersFor('-3'), { useDefault: true });
});
t('monthKey is YYYY-MM', () => { assert.strictEqual(Core.monthKey(Date.UTC(2026, 11, 31, 23)), '2026-12'); assert.strictEqual(Core.monthKey(Date.UTC(2026, 11, 31, 23), 120), '2027-01'); });
console.log('\n' + n + ' tests passed');
