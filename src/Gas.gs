/**
 * Agreed add-on: thin adapters around Apps Script services
 * (Gmail, Calendar advanced service, UrlFetchApp, Cache, Properties).
 * The only network calls: Google Calendar (via the Calendar service) and the Gemini API
 * (generativelanguage.googleapis.com) with the user's own key, or the hosted key (Hosted.gs).
 */
var Gas = {

  /** Reads the open thread (drafts skipped). Requires setCurrentMessageAccessToken first. */
  loadThread: function (messageId) {
    var homeTz = Gas.homeTz();
    var thread = GmailApp.getMessageById(messageId).getThread();
    var all = thread.getMessages();
    var msgs = [];
    all.forEach(function (m) {
      if (m.isDraft()) return;
      var unsub = '';
      try { unsub = m.getHeader('List-Unsubscribe') || ''; } catch (e) { unsub = ''; }
      var d = m.getDate();
      msgs.push({
        id: m.getId(), from: m.getFrom() || '', to: m.getTo() || '', cc: m.getCc() || '',
        dateMs: d.getTime(), body: m.getPlainBody() || '', listUnsubscribe: unsub,
        sentLocal: Utilities.formatDate(d, homeTz, "EEE yyyy-MM-dd HH:mm") + ' ' + homeTz,
        dateLocalYmd: Utilities.formatDate(d, homeTz, 'yyyy-MM-dd')
      });
    });
    var lastId = msgs.length ? msgs[msgs.length - 1].id : messageId;
    return {
      threadId: thread.getId(), subject: thread.getFirstMessageSubject() || '',
      permalink: thread.getPermalink(), messages: msgs, cacheKey: cfg_('CACHE_VERSION') + ':' + thread.getId() + ':' + lastId
    };
  },

  /** UTC offset of tz at instant ms, in minutes (DST aware). */
  offsetMinutes: function (tz, ms) {
    var z = Utilities.formatDate(new Date(ms), tz, 'Z'); // e.g. "-0500"
    var sign = z.charAt(0) === '-' ? -1 : 1;
    return sign * (Number(z.substr(1, 2)) * 60 + Number(z.substr(3, 2)));
  },

  sha1Hex: function (s) {
    var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_1, s, Utilities.Charset.UTF_8);
    return bytes.map(function (b) { var v = (b < 0 ? b + 256 : b).toString(16); return v.length === 1 ? '0' + v : v; }).join('');
  },

  fmt: function (ms, tz, pattern) { return Utilities.formatDate(new Date(ms), tz, pattern); },

  /** "Thu, Dec 3 · 11:00 AM EST (18:00 your time)" */
  describeTime: function (ms, tz) {
    var home = Gas.homeTz();
    var s = Gas.fmt(ms, tz, "EEE, MMM d, yyyy '·' h:mm a z");
    if (tz !== home) s += ' (' + Gas.fmt(ms, home, 'HH:mm') + ' your time)';
    return s;
  },

  /** True if tz is a zone Apps Script understands. */
  validTz: function (tz) {
    if (!tz || !/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(tz)) return false;
    try { Utilities.formatDate(new Date(), tz, 'Z'); return true; } catch (e) { return false; }
  },

  /** The calendar's own time zone (cached 6h). Events.list returns it, so no extra scope is needed. */
  calendarTz: function () {
    var c = null;
    try { c = CacheService.getUserCache().get('mi.caltz'); } catch (e) {}
    if (c) return c;
    var tz = '';
    try { tz = (Calendar.Events.list(cfg_('CALENDAR_ID'), { maxResults: 1 }) || {}).timeZone || ''; } catch (e) { tz = ''; }
    if (tz && Gas.validTz(tz)) {
      try { CacheService.getUserCache().put('mi.caltz', tz, 21600); } catch (e) {}
      return tz;
    }
    return '';
  },

  /** The user's working zone: a fixed zone from the control panel, else the calendar's zone. */
  homeTz: function () {
    if (Gas.homeTz_) return Gas.homeTz_;
    var mode = Settings.tzMode(), tz = '';
    if (mode && mode !== 'calendar' && Gas.validTz(mode)) tz = mode;
    if (!tz) tz = Gas.calendarTz();
    if (!tz) { try { tz = Session.getScriptTimeZone(); } catch (e) { tz = ''; } }
    Gas.homeTz_ = tz && Gas.validTz(tz) ? tz : cfg_('FALLBACK_TZ');
    return Gas.homeTz_;
  },
  homeTz_: '',

  deps: function () {
    var now = Date.now(), id = Gas.identity(), home = Gas.homeTz();
    var tpl = Core.defaultTitleTemplates(id.ourCompany);
    return {
      offsetMinutes: Gas.offsetMinutes, nowMs: now, myAddresses: id.myAddresses,
      homeTz: home, defaultDuration: Settings.durationMin(),
      maxDaysAhead: cfg_('MAX_DAYS_AHEAD'), titleExternal: tpl.external, titleInternal: tpl.internal,
      internalDomains: id.internalDomains, ourCompany: id.ourCompany, ourNames: id.ourNames,
      agreedMinConfidence: cfg_('AGREED_MIN_CONFIDENCE'),
      nowYmd: Gas.fmt(now, home, 'yyyy-MM-dd')
    };
  },

  /** The signed-in account's address ('' if Google won't say). */
  userEmail: function () {
    try { return String(Session.getEffectiveUser().getEmail() || '').toLowerCase(); } catch (e) { return ''; }
  },

  /** {myAddresses, internalDomains, ourCompany} for the signed-in user. */
  identity: function () {
    return Core.identityFor(Gas.userEmail(), Settings.company(), Settings.otherAddresses());
  },

  myAddresses: function () { return Gas.identity().myAddresses; },

  // ------------------------------------------------------------ LLM
  /**
   * One call to the Gemini Developer API (the user's own key, or the hosted key in hosted mode).
   * Returns {code, text}. Network failures become code 0.
   */
  geminiFetch_: function (key, model, body) {
    var url = cfg_('GEMINI_ENDPOINT') + encodeURIComponent(model) + ':generateContent';
    try {
      var res = UrlFetchApp.fetch(url, {
        method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key },
        payload: JSON.stringify(body), muteHttpExceptions: true
      });
      return { code: res.getResponseCode(), text: res.getContentText() };
    } catch (e) {
      return { code: 0, text: String(e && e.message || e) };
    }
  },

  /** Throws Error('GEMINI:<kind>:<friendly message>'). */
  geminiError_: function (code, text) {
    var c = code === 0 ? { kind: 'network', message: 'Couldn\'t reach Google\'s Gemini service. Check your connection and tap Re-check.' }
      : Core.classifyGeminiError(code, text);
    var err = new Error('GEMINI:' + c.kind + ':' + c.message);
    err.kind = c.kind;
    return err;
  },

  /**
   * Calls the model and returns the parsed JSON object. Uses the user's own key when there is one;
   * otherwise (hosted mode) reserves one free daily check and uses the deployment's key.
   */
  llm: function (system, user) {
    var backend = llmBackend_();
    if (backend === 'none') throw new Error('NOT_CONFIGURED');
    var body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: Core.SCHEMA, maxOutputTokens: 4096 }
    };
    var r;
    if (backend === 'hosted') {
      var res = Hosted.reserve();
      if (!res.ok) throw Hosted.limitError_(res);
      Settings.bumpUsage();
      r = Gas.geminiFetch_(Hosted.key_(), Hosted.model(), body);
      if (r.code !== 200) {
        Hosted.release(res.ticket);   // a failed call doesn't use up a free check
        var herr = Hosted.hostedError_(r.code, r.text);
        log_('gemini http', { backend: 'hosted', http: r.code, kind: herr.kind });   // status + kind only: no key, no body
        throw herr;
      }
    } else {
      Settings.bumpUsage();
      r = Gas.geminiFetch_(Settings.apiKey(), Settings.model(), body);
      if (r.code === 200) Stats.recordOwnCheck();   // publisher stats (hosted deployments only)
      if (r.code !== 200) {
        var err = Gas.geminiError_(r.code, r.text);
        log_('gemini http', { backend: 'own', http: r.code, kind: err.kind });   // status + kind only: no key, no body
        if (err.kind === 'invalid_key' || err.kind === 'quota' || err.kind === 'bad_model') Settings.setKeyStatus(err.kind, '');
        throw err;
      }
    }
    var json = JSON.parse(r.text);
    var parts = (((json.candidates || [])[0] || {}).content || {}).parts || [];
    var text = parts.filter(function (p) { return p.text && !p.thought; }).map(function (p) { return p.text; }).join('');
    if (!text && json.promptFeedback && json.promptFeedback.blockReason) {
      throw new Error('GEMINI:blocked:Gemini declined to read this thread (' + json.promptFeedback.blockReason + '). You can fill in the invite by hand.');
    }
    if (backend === 'devapi') {
      var st = Settings.keyStatus();
      if (st.state !== 'ok') Settings.setKeyStatus('ok', '');
    }
    return Core.parseModelJson(text);
  },

  /**
   * Test key: one tiny request. Returns {ok, kind, message}. Does not count toward usage.
   * key/model default to the saved ones.
   */
  testKey: function (key, model) {
    key = String(key || Settings.apiKey()).trim();
    var problem = Core.keyProblem(key);
    if (problem) return { ok: false, kind: 'invalid_key', message: problem };
    var r = Gas.geminiFetch_(key, model || Settings.model(), {
      contents: [{ role: 'user', parts: [{ text: 'Reply with the single word OK.' }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 5 }
    });
    if (r.code === 200) return { ok: true, kind: 'ok', message: 'Key works with ' + (model || Settings.model()) + '.' };
    var e = Gas.geminiError_(r.code, r.text);
    return { ok: false, kind: e.kind, message: e.message.replace(/^GEMINI:[a-z_]+:/, '') };
  },

  // ------------------------------------------------------------ Calendar (advanced service)
  normEvent: function (ev) {
    var allDay = !(ev.start && ev.start.dateTime);
    var emails = (ev.attendees || []).map(function (a) { return (a.email || '').toLowerCase(); });
    if (ev.organizer && ev.organizer.email) emails.push(ev.organizer.email.toLowerCase());
    if (ev.creator && ev.creator.email) emails.push(ev.creator.email.toLowerCase());
    var self = (ev.attendees || []).filter(function (a) { return a.self; })[0];
    return {
      id: ev.id, status: ev.status, allDay: allDay, summary: ev.summary || '(no title)',
      startMs: allDay ? 0 : Date.parse(ev.start.dateTime), endMs: allDay ? 0 : Date.parse(ev.end.dateTime),
      startTz: (ev.start && ev.start.timeZone) || Gas.homeTz(),
      emails: Core.uniq(emails), selfDeclined: !!(self && self.responseStatus === 'declined'),
      htmlLink: ev.htmlLink || '', hangoutLink: ev.hangoutLink || ''
    };
  },

  eventsByThread: function (threadId) {
    var r = Calendar.Events.list(cfg_('CALENDAR_ID'), {
      privateExtendedProperty: 'sourceThreadId=' + threadId, showDeleted: false, maxResults: 20
    });
    return (r.items || []).map(Gas.normEvent);
  },

  eventsBetween: function (fromMs, toMs) {
    var r = Calendar.Events.list(cfg_('CALENDAR_ID'), {
      timeMin: new Date(fromMs).toISOString(), timeMax: new Date(toMs).toISOString(),
      singleEvents: true, orderBy: 'startTime', maxResults: 250, showDeleted: false
    });
    return (r.items || []).map(Gas.normEvent);
  },

  /** Builds the Calendar resource. Meet is requested only for Google Meet; in-person events get a location instead. */
  eventResource: function (d) {
    var meeting = d.meeting || Core.resolveMeeting({ type: 'meet' });
    var ev = {
      summary: d.title,
      description: Core.composeDescription(d.note, meeting),   // no Gmail link: guests can see the description
      start: { dateTime: d.startLocal + ':00', timeZone: d.tz },   // wall clock, NO offset
      end: { dateTime: d.endLocal + ':00', timeZone: d.tz },
      attendees: d.guests.map(function (e) { return { email: e }; }),
      extendedProperties: { private: { sourceThreadId: d.threadId, sourceStartUtc: Core.utcMinute(d.startMs), createdBy: 'meeting-invite-addon', addonVersion: VERSION } },
      reminders: Core.remindersFor(d.reminder !== undefined ? d.reminder : Settings.reminder())
    };
    if (meeting.eventLocation) ev.location = meeting.eventLocation;
    if (meeting.wantsMeet) ev.conferenceData = { createRequest: { requestId: Utilities.getUuid(), conferenceSolutionKey: { type: 'hangoutsMeet' } } };
    return ev;
  },

  writeOpts: function (d) {
    var o = { sendUpdates: 'all' };
    if (!d.meeting || d.meeting.wantsMeet) o.conferenceDataVersion = 1;
    return o;
  },

  /**
   * Creates the event (the ONLY write this add-on makes). Idempotent via a deterministic id.
   * Returns {event, outcome:'created'|'restored'|'existing'}.
   */
  createEvent: function (d) {
    var cal = cfg_('CALENDAR_ID');
    var id = Core.eventIdFor(d.threadId, d.startMs, Gas.sha1Hex);
    var res = Gas.eventResource(d);
    try {
      var ev = Calendar.Events.insert(Object.assign({ id: id }, res), cal, Gas.writeOpts(d));
      return { event: Gas.waitForMeet_(ev, d), outcome: 'created' };
    } catch (err) {
      if (!/already exists|duplicate|409/i.test(String(err && err.message || err))) throw err;
    }
    var old = Calendar.Events.get(cal, id);
    if (old.status !== 'cancelled') return { event: old, outcome: 'existing' };   // genuine double click
    // A previously deleted event keeps its id: restore it and re-invite.
    try {
      var patched = Calendar.Events.patch(Object.assign({ status: 'confirmed' }, res), cal, id, Gas.writeOpts(d));
      return { event: Gas.waitForMeet_(patched, d), outcome: 'restored' };
    } catch (err2) {
      for (var n = 1; n <= 3; n++) {
        try {
          var ev2 = Calendar.Events.insert(Object.assign({ id: id + 'r' + n }, res), cal, Gas.writeOpts(d));
          return { event: Gas.waitForMeet_(ev2, d), outcome: 'created' };
        } catch (err3) {
          if (!/already exists|duplicate|409/i.test(String(err3 && err3.message || err3))) throw err3;
        }
      }
      throw err2;
    }
  },

  waitForMeet_: function (ev, d) {
    if (d.meeting && !d.meeting.wantsMeet) return ev;   // in person: no Meet to wait for
    if (ev.hangoutLink) return ev;
    Utilities.sleep(1200);
    try { return Calendar.Events.get(cfg_('CALENDAR_ID'), ev.id); } catch (e) { return ev; }
  },

  // ------------------------------------------------------------ cache + properties
  cacheGet: function (key) {
    var v = CacheService.getUserCache().get(key);
    return v ? JSON.parse(v) : null;
  },
  cachePut: function (key, obj) {
    try { CacheService.getUserCache().put(key, JSON.stringify(obj), cfg_('CACHE_SECONDS')); } catch (e) {}
  },
  cacheClear: function (key) { CacheService.getUserCache().remove(key); },

  dismissKey_: function (threadId, startMs) { return 'dis:' + threadId + ':' + (startMs ? Core.utcMinute(startMs) : 'any'); },
  isDismissed: function (threadId, startMs) {
    return !!PropertiesService.getUserProperties().getProperty(Gas.dismissKey_(threadId, startMs));
  },
  dismiss: function (threadId, startMs) {
    PropertiesService.getUserProperties().setProperty(Gas.dismissKey_(threadId, startMs), String(Date.now()));
  },
  undismiss: function (threadId, startMs) {
    PropertiesService.getUserProperties().deleteProperty(Gas.dismissKey_(threadId, startMs));
  }
};
