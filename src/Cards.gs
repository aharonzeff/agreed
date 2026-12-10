/**
 * Agreed add-on: CardService UI. Kept narrow and tap-friendly for the
 * Gmail mobile app (no wide grids; one action per row).
 */
var Cards = {

  WARN: '#b06000',

  header_: function (subtitle) {
    return CardService.newCardHeader().setTitle(APP_NAME).setSubtitle(subtitle || '');
  },

  btn_: function (text, fn, params, filled) {
    var b = CardService.newTextButton().setText(text).setOnClickAction(
      CardService.newAction().setFunctionName(fn).setParameters(params || {})
        .setLoadIndicator(CardService.LoadIndicator.SPINNER));
    if (filled) b.setTextButtonStyle(CardService.TextButtonStyle.FILLED);
    return b;
  },

  linkBtn_: function (text, url) {
    return CardService.newTextButton().setText(text).setOpenLink(CardService.newOpenLink().setUrl(url));
  },

  text_: function (label, text, bottom) {
    var w = CardService.newDecoratedText().setText(text || ' ').setWrapText(true);
    if (label) w.setTopLabel(label);
    if (bottom) w.setBottomLabel(bottom);
    return w;
  },

  warn_: function (text) {
    return CardService.newTextParagraph().setText('<font color="' + Cards.WARN + '">⚠ ' + text + '</font>');
  },

  recheckParams_: function (r) { return { threadId: r.threadId || '', cacheKey: r.cacheKey || '' }; },

  /** Card with a big Re-check in the footer (states with no Send button). */
  simple_: function (subtitle, sections, r) {
    var c = CardService.newCardBuilder().setHeader(Cards.header_(subtitle));
    sections.forEach(function (s) { c.addSection(s); });
    c.setFixedFooter(CardService.newFixedFooter()
      .setPrimaryButton(Cards.btn_('↻ Re-check thread', 'recheck', Cards.recheckParams_(r), true)));
    return c.build();
  },

  homepage: function () {
    var st = Settings.keyStatus();
    var s = CardService.newCardSection()
      .addWidget(CardService.newTextParagraph().setText(
        'Open an email thread. If a meeting time was agreed or offered, I\'ll prefill a Calendar invite. Choose Google Meet or In person on the form.<br><br>' +
        'Just sent a reply that sets the time? Tap <b>Re-check thread</b> on the thread card.'))
    if (llmBackend_() === 'hosted') {
      var q = Hosted.status();
      s.addWidget(Cards.text_('Free calendar invites', q.left + ' of ' + q.limit + ' left today',
        'No key needed. Resets at ' + Panel.resetLocal_(q.resetMs) + ' your time. Want unlimited? Add your own key in the control panel.'));
      s.addWidget(CardService.newTextParagraph().setText(Panel.privacyBlurb_()));
    } else {
      s.addWidget(Cards.text_('Gemini key', Panel.keyStatusText_(st), 'Checks this month: ' + Settings.usageThisMonth()));
      if (st.state === 'invalid_key' || st.state === 'quota' || st.state === 'bad_model') s.addWidget(Cards.warn_(Panel.keyStatusHelp_(st)));
    }
    return CardService.newCardBuilder().setHeader(Cards.header_('Ready · v' + VERSION)).addSection(s)
      .setFixedFooter(CardService.newFixedFooter().setPrimaryButton(Cards.btn_('⚙ Control panel', 'openControlPanel', {}, true)))
      .build();
  },

  esc_: function (t) { return String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').slice(0, 400); },

  /** Unexpected exception outside analyze_ (e.g. Gmail read failed). Never shown as "Nothing found". */
  fatal_: function (err) {
    var msg = String(err && err.message || err);
    try { console.log('[Agreed] fatal ' + msg.slice(0, 200)); } catch (e) {}
    var s = CardService.newCardSection()
      .addWidget(Cards.warn_('Error: ' + Cards.esc_(msg)))
      .addWidget(CardService.newTextParagraph().setText('Tap Re-check to try again.'));
    return Cards.simple_('Something went wrong', [s], {});
  },

  forResult: function (r, ctx) {
    switch (r.state) {
      case 'agreed': return Cards.agreed_(r);
      case 'proposed': return Cards.proposed_(r, 0);
      case 'otherSender': return Cards.otherSender_(r);
      case 'onCalendar': return Cards.onCalendar_(r);
      case 'rescheduled': return Cards.rescheduled_(r);
      case 'dismissed': return Cards.dismissed_(r);
      case 'cancelled': return Cards.simple_('Cancelled', [CardService.newCardSection()
        .addWidget(CardService.newTextParagraph().setText('The thread says this meeting was cancelled.'))
        .addWidget(Cards.text_('Evidence', r.evidence))], r);
      case 'notConfigured': return Panel.setupCard(r);
      case 'needsConsent': return Panel.welcomeCard_(r);
      case 'error': return Cards.errorForm_(r);
      case 'skipped':
      case 'nothing': return Cards.nothing_(r);
      default: return Cards.fatal_('Unexpected state "' + r.state + '"');
    }
  },

  /** AI call failed: friendly message by kind, a control panel button when the key is the problem, and the manual form. */
  errorForm_: function (r) {
    var kind = r.errorKind || 'unknown';
    var titles = { invalid_key: 'Gemini key problem', quota: 'Gemini usage limit reached', busy: 'Gemini is busy',
      network: 'Couldn\'t reach Gemini', bad_model: 'Model not available', blocked: 'Gemini unavailable',
      limit_user: 'Free calendar invites used up for today', limit_global: 'Free calendar invites paused for today', hosted_down: 'AI temporarily unavailable', billing: 'Gemini billing credits used up' };
    var c = CardService.newCardBuilder().setHeader(Cards.header_(titles[kind] || 'Couldn\'t read this thread'));
    var s = CardService.newCardSection().addWidget(Cards.warn_((kind === 'unknown' ? 'Error: ' : '') + Cards.esc_(r.error || 'Unknown error')));
    if (kind === 'limit_user' || kind === 'limit_global' || kind === 'hosted_down' || kind === 'billing') {
      s.addWidget(CardService.newButtonSet()
        .addButton(Cards.btn_('Add my own key', 'showChangeKey', {}, true))
        .addButton(Cards.btn_('⚙ Control panel', 'openControlPanel', {})));
    } else if (kind === 'invalid_key' || kind === 'bad_model' || kind === 'blocked' || kind === 'quota') {
      s.addWidget(CardService.newButtonSet().addButton(Cards.btn_('⚙ Open control panel', 'openControlPanel', {})));
    }
    s.addWidget(CardService.newTextParagraph().setText('You can still fill in the invite by hand below.'));
    c.addSection(s);
    c.addSection(Cards.formSection_(Cards.manualDefaults_(r), r, null));
    c.setFixedFooter(Cards.footer_(r));
    return c.build();
  },

  nothing_: function (r) {
    var s = CardService.newCardSection()
      .addWidget(CardService.newTextParagraph().setText('No meeting time in this thread.'))
      .addWidget(CardService.newTextParagraph().setText('<font color="#5f6368"><i>Why: ' +
        Cards.esc_(r.why || (r.reason ? 'Pre-filter: ' + r.reason : 'unknown (state ' + r.state + ')')) + '</i></font>'))
      .addWidget(CardService.newTextParagraph().setText('Just sent a reply with a time? Tap <b>Re-check thread</b>.'))
      .addWidget(CardService.newButtonSet().addButton(Cards.btn_('Create invite by hand', 'showManualForm', Cards.recheckParams_(r))));
    return Cards.simple_('Nothing found', [s], r);
  },

  /** Line describing one time, with the interpreted date spelled out. */
  timeWidget_: function (t, label) {
    var bottom = [];
    if (t.dateText) bottom.push('From "' + t.dateText + '"');
    return Cards.text_(label || 'Interpreted as', '<b>' + Gas.describeTime(t.startMs, t.tz) + '</b>', bottom.join(' · '));
  },

  warningsFor_: function (t, r) {
    var out = [];
    if (t.dateNote) out.push(t.dateNote + (t.ambiguous ? ' Please confirm the date.' : ''));
    var c = t.check || {};
    (c.tzWarn || []).forEach(function (ev) {
      out.push('You have "' + ev.summary + '" with the same person at ' + Gas.describeTime(ev.startMs, t.tz) + '. Is the time zone right?');
    });
    (c.titleWarn || []).forEach(function (ev) {
      out.push('Nearby event with a similar title: "' + ev.summary + '" (' + Gas.describeTime(ev.startMs, Gas.homeTz()) + ').');
    });
    var home = Gas.homeTz();
    var h = Number(Gas.fmt(t.startMs, home, 'H'));
    if (h < cfg_('WORKDAY_START_HOUR') || h >= cfg_('WORKDAY_END_HOUR')) out.push('This is ' + Gas.fmt(t.startMs, home, 'HH:mm') + ' your time (' + home.replace(/_/g, ' ') + ').');
    if (r && r.timezoneSource === 'guess') out.push('Time zone was a guess. Check it.');
    return out;
  },

  /** Agreed time: the main card IS the prefilled invite. */
  agreed_: function (r) {
    return Cards.invite_(r, r.agreed, { subtitle: 'Meeting agreed: check and send' });
  },

  /** Offered times: chips at the top switch which slot prefills the form. */
  proposed_: function (r, selectedIdx) {
    var i = Math.max(0, Math.min(Number(selectedIdx) || 0, r.slots.length - 1));
    return Cards.invite_(r, r.slots[i], { subtitle: 'Times offered: pick one, check, send', slotIdx: i });
  },

  /** Short chip label, e.g. "Mon 7 Dec · 9:30 AM". */
  chipLabel_: function (t) { return Gas.fmt(t.startMs, t.tz, "EEE d MMM '·' h:mm a"); },

  /** Prefill data for the form from a result + chosen time. Meeting type defaults to Google Meet. */
  prefill_: function (r, t) {
    return {
      title: r.title, date: t.startLocal.slice(0, 10), hour: Number(t.startLocal.slice(11, 13)),
      minute: Number(t.startLocal.slice(14, 16)), tz: t.tz, durationMin: r.durationMin,
      guests: r.attendees.map(function (a) { return a.email; }), note: '',
      meetingType: r.meetingType || 'meet', location: r.location || ''
    };
  },

  /**
   * The analyzed card: small notes on top, slot chips (if several), then the
   * editable invite form, then one primary Send invite button in the footer.
   */
  invite_: function (r, t, o) {
    var c = CardService.newCardBuilder().setHeader(Cards.header_(o.subtitle));
    // 1. slot chips (only when several times were offered)
    if (r.slots && r.slots.length > 1 && o.slotIdx !== undefined) {
      var chips = CardService.newButtonSet();
      r.slots.forEach(function (s, k) {
        chips.addButton(Cards.btn_((k === o.slotIdx ? '✓ ' : '') + Cards.chipLabel_(s), 'selectSlot',
          { threadId: r.threadId, cacheKey: r.cacheKey, i: String(k) }, k === o.slotIdx));
      });
      c.addSection(CardService.newCardSection().setHeader('Offered times').addWidget(chips));
    }
    // 2. small interpretation + warnings
    var info = CardService.newCardSection();
    info.addWidget(Cards.text_('Interpreted as', Gas.describeTime(t.startMs, t.tz), t.dateText ? 'From "' + t.dateText + '"' : ''));
    Cards.warningsFor_(t, r).concat(r.notes || []).forEach(function (w) { info.addWidget(Cards.warn_(w)); });
    if (r.evidence) info.addWidget(CardService.newTextParagraph().setText('<i>“' + r.evidence + '”</i>'));
    c.addSection(info);
    // 3. the editable invite
    var main = r.agreed || r.slots[0];                  // dismissal is keyed on the main time
    c.addSection(Cards.formSection_(Cards.prefill_(r, t), r, main.startMs));
    c.setFixedFooter(Cards.footer_(r));
    return c.build();
  },

  footer_: function (r) {
    return CardService.newFixedFooter()
      .setPrimaryButton(Cards.btn_('Send invite', 'createInvite', { threadId: r.threadId || '', cacheKey: r.cacheKey || '' }, true))
      .setSecondaryButton(Cards.btn_('↻ Re-check', 'recheck', Cards.recheckParams_(r)));
  },

  /** Editable fields. d: {title,date,hour,minute,tz,durationMin,guests[],note,meetingType,location} */
  formSection_: function (d, r, dismissStartMs) {
    var s = CardService.newCardSection().setHeader('Invite');
    s.addWidget(CardService.newTextInput().setFieldName('title').setTitle('Title').setValue(d.title || ''));
    s.addWidget(CardService.newDatePicker().setFieldName('date').setTitle('Date')
      .setValueInMsSinceEpoch(Core.dateToPickerMs(d.date)));
    s.addWidget(CardService.newTimePicker().setFieldName('time').setTitle('Time (in selected zone)')
      .setHours(d.hour).setMinutes(d.minute));
    var tzIn = CardService.newSelectionInput().setType(CardService.SelectionInputType.DROPDOWN)
      .setFieldName('tz').setTitle('Time zone');
    var zones = TZ_CHOICES.indexOf(d.tz) >= 0 ? TZ_CHOICES : [d.tz].concat(TZ_CHOICES);
    zones.forEach(function (z) { tzIn.addItem(z.replace(/_/g, ' ') + ' (' + Gas.fmt(Date.now(), z, 'z') + ')', z, z === d.tz); });
    s.addWidget(tzIn);
    var durIn = CardService.newSelectionInput().setType(CardService.SelectionInputType.DROPDOWN)
      .setFieldName('dur').setTitle('Duration');
    var durs = [15, 30, 45, 60, 90, 120];
    var dm = Number(d.durationMin) || Settings.durationMin();
    if (durs.indexOf(dm) < 0) durs.push(dm);
    durs.sort(function (a, b) { return a - b; }).forEach(function (m) { durIn.addItem(m + ' min', String(m), m === dm); });
    s.addWidget(durIn);
    var mtIn = CardService.newSelectionInput().setType(CardService.SelectionInputType.DROPDOWN)
      .setFieldName('meetingType').setTitle('Meeting type');
    var mt = d.meetingType || 'meet';
    [['meet', 'Google Meet'], ['in_person', 'In person']].forEach(function (o) {
      mtIn.addItem(o[1], o[0], o[0] === mt);
    });
    s.addWidget(mtIn);
    s.addWidget(CardService.newTextInput().setFieldName('location').setTitle('Location (required for In person)')
      .setHint('Address or place. Shown on the calendar event.').setValue(d.location || ''));
    s.addWidget(CardService.newTextInput().setFieldName('guests').setTitle('Guests (comma separated emails)')
      .setValue((d.guests || []).join(', ')).setMultiline(true));
    s.addWidget(CardService.newTextInput().setFieldName('note').setTitle('Description (optional, guests see it)')
      .setValue(d.note || ''));
    s.addWidget(CardService.newDecoratedText().setText('Google Meet adds a Meet link. In person adds no link; use Location.').setTopLabel('Meeting type').setWrapText(true));
    if (dismissStartMs && r.threadId) {
      s.addWidget(CardService.newButtonSet().addButton(Cards.btn_('Dismiss', 'dismiss',
        { threadId: r.threadId, cacheKey: r.cacheKey || '', startMs: String(dismissStartMs) })));
    }
    return s;
  },

  /** Form card with no analyzed time (manual / not configured / error / create anyway). */
  form_: function (d, r, subtitle, intro) {
    var c = CardService.newCardBuilder().setHeader(Cards.header_(subtitle));
    if (intro) c.addSection(CardService.newCardSection().addWidget(Cards.warn_(intro)));
    c.addSection(Cards.formSection_(d, r, null));
    c.setFixedFooter(Cards.footer_(r));
    return c.build();
  },

  otherSender_: function (r) {
    var s = CardService.newCardSection()
      .addWidget(Cards.timeWidget_(r.agreed, 'Agreed'))
      .addWidget(CardService.newTextParagraph().setText('Someone else said they\'ll send the invite, so there\'s nothing to do.'))
      .addWidget(Cards.text_('Evidence', '“' + (r.evidence || '') + '”'))
      .addWidget(CardService.newButtonSet().addButton(Cards.btn_('Create anyway', 'showForm', Cards.recheckParams_(r))));
    return Cards.simple_('No invite needed', [s], r);
  },

  onCalendar_: function (r) {
    var ev = r.onCalendar;
    var s = CardService.newCardSection()
      .addWidget(Cards.text_('Already on your calendar', '<b>' + ev.summary + '</b>', Gas.describeTime(ev.startMs, ev.startTz || Gas.homeTz())));
    if (ev.htmlLink) s.addWidget(CardService.newButtonSet().addButton(Cards.linkBtn_('Open in Calendar', ev.htmlLink)));
    return Cards.simple_('On calendar', [s], r);
  },

  rescheduled_: function (r) {
    var t = r.agreed || r.slots[0];
    var ev = t.check.reschedule.event;
    var s = CardService.newCardSection()
      .addWidget(Cards.warn_('On calendar at ' + Gas.describeTime(ev.startMs, t.tz) + '; thread now says ' + Gas.describeTime(t.startMs, t.tz) + '.'))
      .addWidget(CardService.newTextParagraph().setText('Update the existing event in Calendar if the time really moved.'));
    if (r.evidence) s.addWidget(Cards.text_('Evidence', '“' + r.evidence + '”'));
    if (ev.htmlLink) s.addWidget(CardService.newButtonSet().addButton(Cards.linkBtn_('Open in Calendar', ev.htmlLink)));
    return Cards.simple_('Time changed?', [s], r);
  },

  dismissed_: function (r) {
    var main = r.agreed || r.slots[0];
    var s = CardService.newCardSection()
      .addWidget(CardService.newTextParagraph().setText('You dismissed this one.'))
      .addWidget(CardService.newButtonSet().addButton(Cards.btn_('Show again', 'undismiss',
        { threadId: r.threadId, cacheKey: r.cacheKey, startMs: String(main.startMs) })));
    return Cards.simple_('Dismissed', [s], r);
  },

  manualDefaults_: function (r) {
    var home = Gas.homeTz();
    var next = Math.ceil((Date.now() + 3600000) / 3600000) * 3600000;
    var local = Gas.fmt(next, home, "yyyy-MM-dd'T'HH:mm");
    var guests = r.headerGuests || [];
    var tt = Core.buildTitle({}, guests.map(function (e) { return { email: e, name: '' }; }), Gas.deps());
    return {
      title: tt.title, date: local.slice(0, 10), hour: Number(local.slice(11, 13)), minute: 0, tz: home,
      durationMin: Settings.durationMin(), guests: guests, note: '',
      meetingType: 'meet', location: ''
    };
  },

  sent_: function (ev, d, outcome) {
    var head = outcome === 'existing' ? 'Already created earlier (no new invite sent)'
      : outcome === 'restored' ? 'Invite restored and sent' : 'Invite sent';
    var s = CardService.newCardSection()
      .addWidget(Cards.text_(head, '<b>' + (ev.summary || d.title) + '</b>', Gas.describeTime(d.startMs, d.tz)))
      .addWidget(Cards.text_('Guests', d.guests.join(', ')));
    var m = d.meeting || Core.resolveMeeting({ type: 'meet' });
    if (m.type === 'in_person') s.addWidget(Cards.text_('In person', m.location));
    else if (m.location) s.addWidget(Cards.text_('Location', m.location));
    var bs = CardService.newButtonSet();
    if (m.type === 'meet' && ev.hangoutLink) bs.addButton(Cards.linkBtn_('Open Meet', ev.hangoutLink));
    if (ev.htmlLink) bs.addButton(Cards.linkBtn_('Open in Calendar', ev.htmlLink));
    s.addWidget(bs);
    if (m.type === 'meet' && !ev.hangoutLink) s.addWidget(CardService.newTextParagraph().setText('The Meet link is still being created; it will appear on the event.'));
    return CardService.newCardBuilder().setHeader(Cards.header_('Done')).addSection(s).build();
  }
};
