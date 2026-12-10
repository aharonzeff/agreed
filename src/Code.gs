/**
 * Agreed for Gmail (public edition). Each user brings their own Gemini API key.
 *
 * Opens on a thread, finds an agreed (or proposed) meeting time, and offers a
 * prefilled Google Calendar invite (Google Meet or In person). NOTHING is written
 * until the user presses a Send invite button: the only write is creating (or
 * restoring) one calendar event with sendUpdates=all. This add-on never sends
 * email itself.
 *
 * Files: Config.gs (settings), Core.gs (pure logic), Gas.gs (services),
 *        Cards.gs (UI), Actions.gs (button handlers), Code.gs (triggers),
 *        Panel.gs (first-run setup + control panel).
 */

/**
 * Homepage (panel opened with no message selected). First run shows the setup card,
 * except in hosted mode, where no key is needed and the homepage explains the free checks.
 */
function onHomepage(e) {
  try {
    return [Panel.firstCard_()];
  } catch (err) {
    return [Cards.fatal_(err)];
  }
}

/** Contextual trigger: runs whenever a thread is opened with the panel open. */
function onGmailMessageOpen(e) {
  try {
    GmailApp.setCurrentMessageAccessToken(e.gmail.accessToken);
    var ctx = Gas.loadThread(e.gmail.messageId);
    if (!aiReady_()) return [Panel.setupCard({ threadId: ctx.threadId, cacheKey: ctx.cacheKey })];
    if (needsConsent_()) return [Panel.welcomeCard_({ threadId: ctx.threadId, cacheKey: ctx.cacheKey })];
    var cached = Gas.cacheGet(ctx.cacheKey);
    if (cached) log_('cache hit', { key: ctx.cacheKey, state: cached.state });
    var r = cached || analyze_(ctx, false);
    return [Cards.forResult(r, ctx)];
  } catch (err) {
    return [Cards.fatal_(err)];
  }
}

/**
 * Diagnostic log (Apps Script > Executions). Never logs API keys; text capped at 200 chars.
 * In hosted mode every user's logs land in the deployment owner's Cloud project, so email
 * content (subjects, evidence, addresses, times) is redacted and only state fields are kept.
 */
var LOG_SAFE_KEYS = ['state', 'status', 'modelStatus', 'reason', 'backend', 'kind', 'ok', 'force', 'messages', 'confidence',
  'slots', 'invite_sender', 'outcome', 'http'];
function log_(what, obj) {
  try {
    var hosted = false;
    try { hosted = Hosted.enabled(); } catch (x) {}
    var s = JSON.stringify(obj, function (k, v) {
      if (hosted && typeof v === 'string' && k !== '' && LOG_SAFE_KEYS.indexOf(k) < 0) {
        var kind = k === 'error' && /^GEMINI:[a-z_]+:/.exec(v);
        return kind ? kind[0] + ' [redacted]' : '[redacted]';
      }
      return typeof v === 'string' && v.length > 200 ? v.slice(0, 200) + '…' : v;
    });
    console.log('[Agreed v' + VERSION + '] ' + what + ' ' + s);
  } catch (e) { /* ignore */ }
}

/**
 * Full analysis of a thread. Returns a JSON-safe result (it is cached).
 * force=true (Re-check) skips only the date/time pattern test of the pre-filter.
 */
function analyze_(ctx, force) {
  var deps = Gas.deps();
  var base = { threadId: ctx.threadId, cacheKey: ctx.cacheKey, headerGuests: headerGuests_(ctx, deps) };
  var pf = Core.prefilter(ctx, {
    myAddresses: deps.myAddresses, nowMs: deps.nowMs, maxAgeDays: cfg_('MAX_THREAD_AGE_DAYS'), force: force
  });
  log_('prefilter', { threadId: ctx.threadId, messages: ctx.messages.length, force: force, ok: pf.ok, reason: pf.reason,
    lastFrom: ctx.messages.length ? ctx.messages[ctx.messages.length - 1].from : '' });
  if (!pf.ok) return finish_(ctx, Object.assign(base, { state: 'skipped', reason: pf.reason, why: 'Pre-filter: ' + pf.reason }), !force);
  if (llmBackend_() === 'none') return Object.assign(base, { state: 'notConfigured' });
  if (needsConsent_()) return Object.assign(base, { state: 'needsConsent' });

  var r;
  try {
    var n = cfg_('MAX_MESSAGES_TO_LLM'), maxChars = cfg_('MAX_CHARS_PER_MESSAGE');
    var recent = ctx.messages.slice(-n);
    var forLlm = recent.map(function (m) {
      return { from: m.from, to: m.to, cc: m.cc, sentLocal: m.sentLocal, body: Core.cleanBody(m.body, maxChars) };
    });
    var hints = Core.senderHints(ctx.messages);           // BEFORE signature stripping
    var raw = Gas.llm(
      Core.systemPrompt(deps.myAddresses, Gas.fmt(deps.nowMs, deps.homeTz, "EEE yyyy-MM-dd HH:mm"), deps.homeTz,
        { ourCompany: deps.ourCompany, internalDomains: deps.internalDomains }),
      Core.userPrompt(ctx.subject, hints, forLlm)
    );
    // message_index refers to the LLM's [0..n) list: map onto ctx.messages
    var vctx = { threadId: ctx.threadId, messages: recent.map(function (m) { return m; }) };
    log_('model raw', {
      backend: llmBackend_(), status: raw.status, confidence: raw.confidence, invite_sender: raw.invite_sender,
      agreed_time: raw.agreed_time || null, slots: (raw.proposed_slots || []).length,
      first_slot: (raw.proposed_slots || [])[0] || null, evidence: raw.evidence
    });
    r = Core.validate(raw, vctx, deps);
    log_('validated', { status: r.status, modelStatus: r.modelStatus, confidence: r.confidence,
      agreed: r.agreed ? r.agreed.startLocal + ' ' + r.agreed.tz : null, slots: r.slots.map(function (t) { return t.startLocal + ' ' + t.tz; }),
      dropped: r.dropped, notes: r.notes, title: r.title });
  } catch (err) {
    var msg = String(err && err.message || err);
    log_('error', { threadId: ctx.threadId, error: msg });
    if (msg === 'NOT_CONFIGURED') return Object.assign(base, { state: 'notConfigured' });
    var gm = msg.match(/^GEMINI:([a-z_]+):([\s\S]*)$/);
    if (gm) return Object.assign(base, { state: 'error', errorKind: gm[1], error: gm[2].slice(0, 300) });
    return Object.assign(base, { state: 'error', errorKind: 'unknown', error: msg.slice(0, 300) });
  }
  r = Object.assign(base, r);

  if (r.status === 'cancelled') return finish_(ctx, Object.assign(r, { state: 'cancelled' }), true);
  var times = r.agreed ? [r.agreed] : r.slots;
  if (r.status === 'none' || !times.length) {
    var why = 'Model status "' + r.modelStatus + '", confidence ' + r.confidence.toFixed(2);
    if (r.dropped.length) why += '; time(s) ignored: ' + r.dropped.join('; ');
    if (r.notes.length) why += '; ' + r.notes.join(' ');
    return finish_(ctx, Object.assign(r, { state: 'nothing', why: why }), true);
  }

  // Duplicate / reschedule checks (one calendar query covers every candidate time).
  try {
    var own = Gas.eventsByThread(ctx.threadId);
    var w = cfg_('TZ_WARN_WINDOW_HOURS') * 3600000;
    var lo = Math.min.apply(null, times.map(function (t) { return t.startMs; })) - w;
    var hi = Math.max.apply(null, times.map(function (t) { return t.endMs; })) + w;
    var nearby = Gas.eventsBetween(lo, hi);
    var guests = r.attendees.map(function (a) { return a.email; });
    var opts = { hardPadMin: cfg_('HARD_DUP_PAD_MIN'), rescheduleMinDiffMin: cfg_('RESCHEDULE_MIN_DIFF_MIN') };
    times.forEach(function (t) {
      var c = Core.classifyDuplicates(t, guests, own, nearby, r.company, opts);
      t.check = {
        hard: c.hard ? slim_(c.hard) : null,
        reschedule: c.reschedule ? { event: slim_(c.reschedule.event), diffMin: c.reschedule.diffMin } : null,
        tzWarn: c.tzWarn.slice(0, 3).map(slim_), titleWarn: c.titleWarn.slice(0, 3).map(slim_)
      };
    });
  } catch (err2) {
    r.notes.push('Calendar check failed: ' + String(err2 && err2.message || err2).slice(0, 120));
    times.forEach(function (t) { t.check = { hard: null, reschedule: null, tzWarn: [], titleWarn: [] }; });
  }

  var hardTime = times.filter(function (t) { return t.check.hard; })[0];
  var main = r.agreed || r.slots[0];
  if (hardTime) { r.state = 'onCalendar'; r.onCalendar = hardTime.check.hard; }
  else if (main.check.reschedule) r.state = 'rescheduled';
  else if (r.status === 'agreed_other_sender') r.state = 'otherSender';
  else if (r.agreed) r.state = 'agreed';
  else r.state = 'proposed';

  if ((r.state === 'agreed' || r.state === 'proposed') && Gas.isDismissed(ctx.threadId, main.startMs)) {
    r.dismissedState = r.state;
    r.state = 'dismissed';
  }
  return finish_(ctx, r, true);
}

function finish_(ctx, r, cache) {
  if (cache) Gas.cachePut(ctx.cacheKey, r);
  return r;
}

function slim_(ev) {
  return { id: ev.id, summary: ev.summary, startMs: ev.startMs, endMs: ev.endMs, startTz: ev.startTz, htmlLink: ev.htmlLink };
}

/** Everyone on the thread except me and automated senders (used for manual forms). */
function headerGuests_(ctx, deps) {
  var mine = deps.myAddresses;
  var all = [];
  ctx.messages.forEach(function (m) { all = all.concat(Core.emails([m.from, m.to, m.cc].join(','))); });
  return Core.uniq(all).filter(function (e) { return mine.indexOf(e) < 0 && !Core.isAutomated(e); });
}
