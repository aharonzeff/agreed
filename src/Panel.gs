/**
 * Agreed: first-run setup card and the control panel (card-only, phone-friendly).
 * Reachable from the homepage card, from error cards, and from the add-on's ⋮ menu
 * (universal actions in appsscript.json).
 */
var Panel = {

  STATUS_TEXT: {
    ok: '✅ Works', invalid_key: '❌ Rejected by Google', quota: '⚠ Usage limit reached',
    busy: '⚠ Gemini was busy at the last test', bad_model: '❌ Model not available for this key',
    blocked: '❌ Not available (region or billing)', network: '⚠ Couldn\'t reach Gemini at the last test',
    unknown: '⚠ Last test failed', untested: 'Saved, not tested yet', missing: 'No key yet'
  },

  keyStatusText_: function (st) { return Panel.STATUS_TEXT[st.state] || Panel.STATUS_TEXT.unknown; },

  keyStatusHelp_: function (st) {
    switch (st.state) {
      case 'invalid_key': return 'Google rejected your Gemini key. Tap Change key and paste a fresh one from Google AI Studio.';
      case 'quota': return 'Your key hit its usage limit. Free keys reset over time; turning on billing in Google AI Studio raises the limits.';
      case 'bad_model': return 'The model isn\'t available for your key. Clear the Model field to use the default.';
      default: return '';
    }
  },

  /** "Dec 2, 21:56" in the user's zone, or '' */
  when_: function (ms) { return ms ? Gas.fmt(ms, Gas.homeTz(), "MMM d, HH:mm") : ''; },

  privacyBlurb_: function () {
    if (llmBackend_() === 'hosted') {
      return '<font color="#5f6368">The open thread is sent to Google\'s Gemini API on Agreed\'s paid plan, so Google doesn\'t use it to improve its products. ' +
        'Agreed doesn\'t store your emails; it keeps only a daily count of your free calendar invites under a one-way code made from your address. ' +
        'With your own key, your key is used instead.</font>';
    }
    return '<font color="#5f6368">Your emails go only from your Google account to Google\'s Gemini API, using your own key. ' +
      'Nothing is sent to the author of this add-on, whichever key type you use. ' +
      'What Google may do with that text depends on your key type.</font>';
  },

  /** "02:00" (the user's zone) for a reset instant. */
  resetLocal_: function (ms) { return Gas.fmt(ms, Gas.homeTz(), 'HH:mm'); },

  /** The card to show when nothing is selected: setup only if the AI can't run without a key. */
  firstCard_: function () {
    if (!aiReady_()) return Panel.setupCard();
    return needsConsent_() ? Panel.welcomeCard_() : Cards.homepage();
  },

  /**
   * Hosted mode first run: what Agreed reads, where it goes, what is kept, then one tap to agree.
   * Nothing is sent to Gemini before the tap. r (optional): thread, for the manual-invite button.
   */
  welcomeCard_: function (r) {
    var L = links_(), per = Hosted.perUser();
    var c = CardService.newCardBuilder().setHeader(Cards.header_('Welcome! No setup needed'));
    c.addSection(CardService.newCardSection().addWidget(CardService.newTextParagraph().setText(
      'Agreed reads the email thread you have open, finds the meeting time you agreed on, and prefills a Google Calendar invite. ' +
      'Nothing goes on your calendar until you tap <b>Send invite</b>.<br><br>' +
      'You get <b>' + per + ' free calendar invites a day</b>. No key or account needed.')));
    c.addSection(CardService.newCardSection().setHeader('Before you turn it on')
      .addWidget(CardService.newTextParagraph().setText(
        'When you open a thread with this panel open, Agreed sends its subject and latest messages (up to ' + cfg_('MAX_MESSAGES_TO_LLM') +
        ': senders, recipients, dates and trimmed text), the closing lines of each sender\'s first message (usually a signature, for their time zone), ' +
        'and your address and time zone to <b>Google\'s Gemini API</b> to find the meeting time. ' +
        'It is sent on Agreed\'s paid Gemini plan, so Google doesn\'t use it to train or improve its models.<br><br>' +
        'Agreed doesn\'t store your emails or send them anywhere else. It keeps only a daily count of your free calendar invites, ' +
        'under a one-way code made from your address.'))
      .addWidget(CardService.newButtonSet()
        .addButton(Cards.btn_('Turn on Agreed', 'giveConsent', Cards.recheckParams_(r || {}), true))
        .addButton(Cards.linkBtn_('Privacy policy', L.privacy)))
      .addWidget(CardService.newButtonSet().addButton(Cards.btn_('Use my own Gemini key instead', 'showChangeKey', {}))));
    if (r && r.threadId) {
      c.addSection(CardService.newCardSection().addWidget(CardService.newTextParagraph().setText('Not now? You can still create an invite yourself.'))
        .addWidget(CardService.newButtonSet().addButton(Cards.btn_('Create invite by hand', 'showManualForm', Cards.recheckParams_(r)))));
    }
    return c.build();
  },


  /** Publisher-only stats: today, global cap, and 30 days of daily totals (no ids, no emails). */
  statsCard_: function () {
    var rows = Stats.history(Stats.KEEP_DAYS), t = rows[0];
    var cap = Hosted.globalCap(), per = Hosted.perUser();
    var hostedToday = t.f;
    var c = CardService.newCardBuilder().setHeader(Cards.header_('Usage stats · publisher only'));
    var today = CardService.newCardSection().setHeader('Today (' + Core.dayLabel(t.day) + ', UTC)');
    today.addWidget(Cards.text_('Active users', String(t.a), 'Unique users who used the AI or saved their own key'))
      .addWidget(Cards.text_('AI checks', String(t.f + t.o), t.f + ' free checks · ' + t.o + ' on users\' own keys'))
      .addWidget(Cards.text_('Users who hit the ' + per + '/day free limit', String(t.hl)))
      .addWidget(Cards.text_('Users on their own key', String(t.k), 'Used or saved their own Gemini key today'));
    c.addSection(today);

    var g = CardService.newCardSection().setHeader('Global cap today');
    if (cap <= 0 || per <= 0) {
      g.addWidget(Cards.text_('Free checks', 'Switched off', 'HOSTED_DAILY_GLOBAL_CAP or HOSTED_DAILY_PER_USER is 0'));
    } else {
      var pct = Math.min(100, Math.round(hostedToday * 100 / cap));
      g.addWidget(Cards.text_('Free checks used', hostedToday + ' of ' + cap, pct + '% · ' + Math.max(0, cap - hostedToday) + ' left · resets at midnight UTC'));
    }
    g.addWidget(Cards.text_('Users turned away by the global cap', String(t.g)));
    c.addSection(g);

    var lines = rows.filter(function (r, i) { return i === 0 || r.a || r.f || r.o || r.k || r.g; }).map(function (r) {
      return '<b>' + Core.dayLabel(r.day) + '</b> · ' + r.a + ' users · ' + (r.f + r.o) + ' checks (' + r.f + ' free) · ' +
        r.hl + ' at limit · ' + r.k + ' own key' + (r.g ? ' · ' + r.g + ' hit global cap' : '');
    });
    c.addSection(CardService.newCardSection().setHeader('Last ' + Stats.KEEP_DAYS + ' days (UTC)')
      .addWidget(CardService.newTextParagraph().setText(lines.join('<br>')))
      .addWidget(CardService.newTextParagraph().setText('<font color="#5f6368">Counts only. Users are counted by a one-way code; no email addresses are stored.</font>')));
    c.addSection(CardService.newCardSection().addWidget(CardService.newButtonSet()
      .addButton(Cards.btn_('Refresh', 'refreshUsageStats', {}))));
    return c.build();
  },

  // ---------------------------------------------------------------- key type (informational only)
  /** Radio choice Free / Paid, preselected from the saved type (not chosen = Free). */
  keyTypeInput_: function (fieldName) {
    var cur = Settings.keyType();
    var w = CardService.newSelectionInput().setType(CardService.SelectionInputType.RADIO_BUTTON)
      .setFieldName(fieldName).setTitle('Key type');
    KEY_TYPE_ORDER.forEach(function (t) { w.addItem(KEY_TYPES[t].label, t, t === cur); });
    return w;
  },
  /** One short plain line per option, shown under the choice. */
  keyTypeLines_: function () {
    return CardService.newTextParagraph().setText(KEY_TYPE_ORDER.map(function (t) {
      return '<b>' + KEY_TYPES[t].label + ':</b> ' + KEY_TYPES[t].line;
    }).join('<br>'));
  },
  /** The chosen type for the panel; a free (or unset) type also gets the warning line. */
  keyTypeStatus_: function () {
    var t = Settings.keyType(), out = [];
    out.push(Cards.text_('Key type', KEY_TYPES[t].label, Settings.keyTypeChosen() ? '' : 'Not chosen yet, so treated as a free key'));
    if (t === 'free') out.push(Cards.warn_(KEY_TYPES.free.line));
    else out.push(CardService.newTextParagraph().setText('<font color="#5f6368">' + KEY_TYPES.paid.line + '</font>'));
    return out;
  },

  // ---------------------------------------------------------------- setup (first run / change key)
  /** r (optional): thread result, so a "Create invite by hand" button can be offered. mode: 'setup' | 'change'. */
  setupCard: function (r, mode) {
    mode = mode || 'setup';
    var L = links_();
    var hosted = llmBackend_() !== 'none' && !Settings.hasKey();
    var c = CardService.newCardBuilder().setHeader(Cards.header_(mode === 'change' ? (hosted ? 'Add your own Gemini key' : 'Change Gemini key') : 'Welcome! One-minute setup'));
    if (mode === 'change' && hosted) {
      c.addSection(CardService.newCardSection().addWidget(CardService.newTextParagraph().setText(
        'Optional. With your own key you get <b>unlimited calendar invites</b>, and your key is used instead of the free daily calendar invites. ' +
        'Remove it any time to go back to the free daily calendar invites.')));
    }
    if (mode === 'setup') {
      c.addSection(CardService.newCardSection().addWidget(CardService.newTextParagraph().setText(
        'This add-on reads the open thread, finds the meeting time you agreed on, and prefills a Google Calendar invite.<br><br>' +
        'It uses Google\'s Gemini AI with <b>your own API key</b> (free or paid), so there is no account to create and the add-on\'s author never sees your email.')));
    }
    c.addSection(CardService.newCardSection().setHeader('Step 1 · Get a key')
      .addWidget(CardService.newTextParagraph().setText(
        'Open Google AI Studio, sign in with any Google account, tap <b>Create API key</b>, and copy it. A free key needs no credit card. ' +
        'For a paid key, tap <b>Set up billing</b> next to the key\'s project in AI Studio.'))
      .addWidget(CardService.newButtonSet().addButton(Cards.linkBtn_('Open Google AI Studio ↗', L.aiStudio))
        .addButton(Cards.linkBtn_('About paid keys ↗', L.billing))));
    var s2 = CardService.newCardSection().setHeader('Step 2 · Paste it here')
      .addWidget(CardService.newTextInput().setFieldName('geminiKey').setTitle('Gemini API key')
        .setHint('Usually starts with "AIza". Stored only in your Google account.'))
      .addWidget(Panel.keyTypeInput_('keyType'))
      .addWidget(Panel.keyTypeLines_());
    s2.addWidget(CardService.newButtonSet()
      .addButton(Cards.btn_('Save & test key', 'saveKey', { from: mode }, true)));
    c.addSection(s2);
    var s3 = CardService.newCardSection().setHeader('Privacy')
      .addWidget(CardService.newTextParagraph().setText(Panel.privacyBlurb_()))
      .addWidget(CardService.newButtonSet().addButton(Cards.linkBtn_('Privacy policy', L.privacy)).addButton(Cards.linkBtn_('Help', L.help)));
    c.addSection(s3);
    if (r && r.threadId) {
      c.addSection(CardService.newCardSection().addWidget(CardService.newTextParagraph().setText('Not now? You can still create an invite yourself.'))
        .addWidget(CardService.newButtonSet().addButton(Cards.btn_('Create invite by hand', 'showManualForm', Cards.recheckParams_(r)))));
    }
    return c.build();
  },

  /** Shown after a first-run key is saved and works. */
  readyCard_: function (res) {
    var s = CardService.newCardSection()
      .addWidget(Cards.text_('Gemini key', '✅ ' + Cards.esc_(res.message)));
    Panel.keyTypeStatus_().forEach(function (w) { s.addWidget(w); });
    s      .addWidget(CardService.newTextParagraph().setText(
        'You\'re all set. Open any email thread where you agreed on a time and the invite form appears here.<br><br>' +
        'On your phone: open the thread in the Gmail app, scroll to the bottom, and tap the <b>' + APP_NAME + '</b> icon.'));
    return CardService.newCardBuilder().setHeader(Cards.header_('Setup complete')).addSection(s)
      .setFixedFooter(CardService.newFixedFooter().setPrimaryButton(Cards.btn_('⚙ Control panel', 'openControlPanel', {}, true)))
      .build();
  },

  // ---------------------------------------------------------------- control panel
  controlPanel: function () {
    var L = links_(), st = Settings.keyStatus(), email = Gas.userEmail(), home = Gas.homeTz();
    var c = CardService.newCardBuilder().setHeader(Cards.header_('Control panel · v' + VERSION));

    // Account + version
    c.addSection(CardService.newCardSection().setHeader('Account')
      .addWidget(Cards.text_('Signed in as', Cards.esc_(email || '(unknown account)')))
      .addWidget(Cards.text_('Version', APP_NAME + ' v' + VERSION))
      .addWidget(CardService.newButtonSet().addButton(Cards.linkBtn_('What\'s new', L.changelog))));

    // Gemini key
    var ks = CardService.newCardSection().setHeader('Gemini API key');
    var hostedOn = Hosted.enabled();
    if (!Settings.hasKey() && hostedOn) {
      var q = Hosted.status();
      var cs = Number(Settings.get('mi.aiConsent')) || 0;
      ks.addWidget(Cards.text_('Using', 'Agreed\'s included AI (free)',
        q.left + ' of ' + q.limit + ' free calendar invites left today · resets ' + Panel.resetLocal_(q.resetMs) + ' your time'))
        .addWidget(Cards.text_('Reading threads with AI', cs ? 'On since ' + Panel.when_(cs) : 'Off (not turned on yet)'))
        .addWidget(Cards.text_('Model in use', Cards.esc_(Hosted.model())))
        .addWidget(CardService.newTextParagraph().setText('Want unlimited calendar invites? Add your own Gemini API key. It is used instead of the free daily calendar invites.'))
        .addWidget(CardService.newButtonSet().addButton(Cards.btn_('Add your own key', 'showChangeKey', {}, true))
          .addButton(Cards.linkBtn_('Get a key ↗', L.aiStudio)))
        .addWidget(CardService.newButtonSet().addButton(cs ? Cards.btn_('Turn off AI reading', 'withdrawConsent', {})
          : Cards.btn_('Turn on Agreed', 'giveConsent', {})));
    } else if (Settings.hasKey()) {
      if (hostedOn) ks.addWidget(CardService.newTextParagraph().setText('<font color="#5f6368">Your own key is used every time, so there is no daily limit.</font>'));
      ks.addWidget(Cards.text_('Key', Core.maskKey(Settings.apiKey()), Panel.keyStatusText_(st) + (st.atMs ? ' · tested ' + Panel.when_(st.atMs) : '')));
      var help = Panel.keyStatusHelp_(st);
      if (help) ks.addWidget(Cards.warn_(help));
      ks.addWidget(Cards.text_('Model in use', Cards.esc_(Settings.model()), Settings.get('mi.model') ? 'Custom model' : 'Default model'));
      Panel.keyTypeStatus_().forEach(function (w) { ks.addWidget(w); });
      ks.addWidget(CardService.newButtonSet()
        .addButton(Cards.btn_('Change key', 'showChangeKey', {}))
        .addButton(Cards.btn_('Test key', 'testSavedKey', {}))
        .addButton(Cards.btn_('Remove key', 'removeKey', {})));
    } else {
      ks.addWidget(Cards.text_('Key', 'No key yet', 'The add-on needs your free Gemini key to read threads.'))
        .addWidget(Cards.text_('Model in use', Cards.esc_(Settings.model())))
        .addWidget(CardService.newButtonSet().addButton(Cards.btn_('Add key', 'showChangeKey', {}, true)));
      Panel.keyTypeStatus_().forEach(function (w) { ks.addWidget(w); });
    }
    if (Settings.hasKey() || !hostedOn) {   // key type only matters for the user's own key
      ks.addWidget(Panel.keyTypeInput_('set_keytype'))
        .addWidget(Panel.keyTypeLines_())
        .addWidget(CardService.newButtonSet()
          .addButton(Cards.btn_('Save key type', 'saveKeyType', {}))
          .addButton(Cards.linkBtn_('About paid keys ↗', L.billing)));
    }
    c.addSection(ks);

    // Usage
    c.addSection(CardService.newCardSection().setHeader('Usage')
      .addWidget(Cards.text_('AI uses this month', String(Settings.usageThisMonth()),
        (Settings.hasKey() || !hostedOn ? 'Each use is one Gemini request made with your key.' : 'Each use is one Gemini request (included calendar invites).') +
        ' Opening the same thread again uses the cached result.')));

    // Defaults (one form, one Save button)
    var d = CardService.newCardSection().setHeader('Defaults');
    var dur = CardService.newSelectionInput().setType(CardService.SelectionInputType.DROPDOWN).setFieldName('set_duration').setTitle('Meeting length');
    var cur = Settings.durationMin(), durs = [15, 20, 25, 30, 45, 50, 60, 90, 120];
    if (durs.indexOf(cur) < 0) durs.push(cur);
    durs.sort(function (a, b) { return a - b; }).forEach(function (m) { dur.addItem(m + ' min', String(m), m === cur); });
    d.addWidget(dur);

    var tzIn = CardService.newSelectionInput().setType(CardService.SelectionInputType.DROPDOWN).setFieldName('set_tz').setTitle('Time zone');
    var mode = Settings.tzMode(), calTz = Gas.calendarTz();
    tzIn.addItem('Follow my Google Calendar' + (calTz ? ' (' + calTz.replace(/_/g, ' ') + ')' : ''), 'calendar', mode === 'calendar');
    var zones = (mode !== 'calendar' && TZ_CHOICES.indexOf(mode) < 0) ? [mode].concat(TZ_CHOICES) : TZ_CHOICES;
    zones.forEach(function (z) { tzIn.addItem(z.replace(/_/g, ' '), z, z === mode); });
    d.addWidget(tzIn);

    var rem = CardService.newSelectionInput().setType(CardService.SelectionInputType.DROPDOWN).setFieldName('set_reminder').setTitle('Reminder on new invites');
    var rcur = Settings.reminder();
    [['default', 'My calendar\'s default'], ['none', 'No reminder'], ['5', '5 min before'], ['10', '10 min before'],
      ['15', '15 min before'], ['30', '30 min before'], ['60', '1 hour before'], ['1440', '1 day before']].forEach(function (o) {
      rem.addItem(o[1], o[0], o[0] === rcur);
    });
    d.addWidget(rem);
    d.addWidget(CardService.newTextInput().setFieldName('set_company').setTitle('Your organization (optional)')
      .setHint('Used in titles, e.g. "Acme <> Your org". Leave blank for "Meeting with Acme".').setValue(Settings.company()));
    d.addWidget(CardService.newTextInput().setFieldName('set_addresses').setTitle('Your other email addresses (optional)')
      .setHint('Comma separated. They are never added as guests.').setValue(Settings.otherAddresses().join(', ')));
    d.addWidget(CardService.newTextInput().setFieldName('set_model').setTitle('Model (advanced)')
      .setHint('Blank = default (' + cfg_('GEMINI_MODEL') + ').' + (hostedOn ? ' Used only with your own key.' : '')).setValue(String(Settings.get('mi.model') || '')));
    d.addWidget(CardService.newDecoratedText().setTopLabel('Working time zone now').setText(home.replace(/_/g, ' ')).setWrapText(true));
    d.addWidget(CardService.newButtonSet().addButton(Cards.btn_('Save settings', 'saveSettings', {}, true)));
    c.addSection(d);

    // Publisher only (Script Property OWNER_EMAIL, hosted mode): private usage stats
    if (Stats.isOwner_()) {
      c.addSection(CardService.newCardSection().setHeader('Publisher')
        .addWidget(CardService.newTextParagraph().setText('<font color="#5f6368">Only you see this section.</font>'))
        .addWidget(CardService.newButtonSet().addButton(Cards.btn_('Usage stats (publisher)', 'openUsageStats', {}))));
    }

    // Help & links
    c.addSection(CardService.newCardSection().setHeader('Help & links')
      .addWidget(CardService.newButtonSet()
        .addButton(Cards.linkBtn_('Help', L.help))
        .addButton(Cards.linkBtn_('Privacy', L.privacy))
        .addButton(Cards.linkBtn_('Report a problem', L.issues))
        .addButton(Cards.linkBtn_('Source code', L.repo))));

    // Reset
    c.addSection(CardService.newCardSection().setHeader('Reset')
      .addWidget(CardService.newTextParagraph().setText('Removes your key, defaults, usage count and dismissed threads from this add-on. Calendar events are not touched.'))
      .addWidget(CardService.newButtonSet().addButton(Cards.btn_('Reset all settings…', 'confirmReset', {}))));
    return c.build();
  },

  confirmResetCard_: function () {
    var s = CardService.newCardSection()
      .addWidget(Cards.warn_('Reset everything? This deletes your saved Gemini key, your defaults, your usage count and dismissed threads. You will see the setup card again.'))
      .addWidget(CardService.newButtonSet()
        .addButton(Cards.btn_('Yes, reset everything', 'doReset', { confirm: 'yes' }, true))
        .addButton(Cards.btn_('Cancel', 'cancelNav', {})));
    return CardService.newCardBuilder().setHeader(Cards.header_('Reset all settings')).addSection(s).build();
  }
};

// ------------------------------------------------------------------ handlers (control panel)
function formStr_(e, k) {
  var f = (e && e.commonEventObject && e.commonEventObject.formInputs) || {};
  return f[k] && f[k].stringInputs && f[k].stringInputs.value && f[k].stringInputs.value.length ? String(f[k].stringInputs.value[0]) : '';
}
function push_(card) { return CardService.newActionResponseBuilder().setNavigation(CardService.newNavigation().pushCard(card)).build(); }

/** Card button: open the control panel on top of the current card. */
function openControlPanel(e) { return push_(Panel.controlPanel()); }

/** ⋮ menu (universal action): open the control panel from anywhere. */
function openControlPanelUniversal(e) {
  return CardService.newUniversalActionResponseBuilder().displayAddOnCards([Panel.controlPanel()]).build();
}

function showChangeKey(e) { return push_(Panel.setupCard(null, 'change')); }

/** Save & test key (first run or change). A key Google rejects is NOT saved. */
function saveKey(e) {
  var p = (e.commonEventObject && e.commonEventObject.parameters) || {};
  var key = formStr_(e, 'geminiKey').replace(/\s+/g, '');
  var problem = Core.keyProblem(key);
  if (problem) return notify_(problem);
  var res = Gas.testKey(key);
  if (!res.ok && (res.kind === 'invalid_key' || res.kind === 'bad_model' || res.kind === 'blocked')) {
    return notify_('Not saved: ' + res.message);
  }
  Settings.set('mi.geminiKey', key);
  Settings.setKeyType(formStr_(e, 'keyType'));
  Settings.setKeyStatus(res.ok ? 'ok' : res.kind, res.message);
  Stats.recordKeySaved();   // publisher stats (hosted deployments only)
  var toast = res.ok ? 'Key saved and working' : 'Key saved. ' + res.message;
  if (p.from === 'change') {
    return CardService.newActionResponseBuilder()
      .setNavigation(CardService.newNavigation().popCard().updateCard(Panel.controlPanel()))
      .setNotification(CardService.newNotification().setText(toast)).build();
  }
  return update_(Panel.readyCard_(res.ok ? res : { message: toast }), toast);
}

function testSavedKey(e) {
  if (!Settings.hasKey()) return notify_('No key saved yet.');
  var res = Gas.testKey();
  Settings.setKeyStatus(res.ok ? 'ok' : res.kind, res.message);
  return update_(Panel.controlPanel(), res.ok ? 'Key works' : res.message.slice(0, 120));
}

/** Control panel: save the key type the user says they have (informational; the key is used the same way). */
function saveKeyType(e) {
  if (!Settings.setKeyType(formStr_(e, 'set_keytype'))) return notify_('Pick Free key or Paid key.');
  return update_(Panel.controlPanel(), 'Key type saved: ' + KEY_TYPES[Settings.keyType()].label);
}

function removeKey(e) {
  Settings.set('mi.geminiKey', '');
  Settings.set('mi.keyStatus', '');
  return update_(Panel.controlPanel(), Hosted.enabled() ? 'Key removed. Back to the free daily calendar invites' : 'Key removed');
}

function saveSettings(e) {
  var dur = Number(formStr_(e, 'set_duration'));
  var tz = formStr_(e, 'set_tz') || 'calendar';
  var rem = formStr_(e, 'set_reminder') || 'default';
  var model = formStr_(e, 'set_model').trim();
  // only zones the dropdown offers (Utilities.formatDate silently falls back to GMT for unknown ids)
  if (tz !== 'calendar' && TZ_CHOICES.indexOf(tz) < 0 && tz !== Settings.tzMode()) return notify_('Unknown time zone.');
  if (model && !/^[a-z0-9][a-z0-9.\-]{2,60}$/i.test(model)) return notify_('Model names look like "' + cfg_('GEMINI_MODEL') + '".');
  if (!/^(default|none|\d{1,5})$/.test(rem)) rem = 'default';
  Settings.set('mi.durationMin', dur >= 5 && dur <= 480 ? String(dur) : '');
  Settings.set('mi.tzMode', tz === 'calendar' ? '' : tz);
  Settings.set('mi.reminder', rem === 'default' ? '' : rem);
  Settings.set('mi.company', formStr_(e, 'set_company').replace(/[\u0000-\u001f{}]+/g, ' ').trim().slice(0, 60));
  Settings.set('mi.otherAddresses', Core.emails(formStr_(e, 'set_addresses')).slice(0, 10).join(','));
  Settings.setKeyType(formStr_(e, 'set_keytype'));   // the key type radio is on the same card
  var oldModel = String(Settings.get('mi.model') || '');
  Settings.set('mi.model', model);
  if (model !== oldModel) Settings.set('mi.keyStatus', '');
  Gas.homeTz_ = '';
  return update_(Panel.controlPanel(), 'Settings saved');
}

/**
 * Welcome card "Turn on Agreed": records the user's agreement, then reads the open thread (if any).
 */
function giveConsent(e) {
  Settings.set('mi.aiConsent', String(Date.now()));
  if (e && e.gmail && e.gmail.messageId) return recheck(e);
  return update_(Cards.homepage(), 'Agreed is on');
}

/** Control panel: stop sending threads to Gemini on the hosted key (until turned on again). */
function withdrawConsent(e) {
  Settings.set('mi.aiConsent', '');
  return update_(Panel.controlPanel(), 'AI reading is off. Threads are no longer sent to Gemini.');
}

function confirmReset(e) { return push_(Panel.confirmResetCard_()); }

function doReset(e) {
  var p = (e.commonEventObject && e.commonEventObject.parameters) || {};
  if (p.confirm !== 'yes') return notify_('Not reset.');
  Settings.resetAll();
  try { CacheService.getUserCache().remove('mi.caltz'); } catch (x) {}
  Gas.homeTz_ = '';
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().popToRoot().updateCard(Panel.firstCard_()))
    .setNotification(CardService.newNotification().setText('All settings reset')).build();
}

function cancelNav(e) { return CardService.newActionResponseBuilder().setNavigation(CardService.newNavigation().popCard()).build(); }

/** Publisher only: private usage stats card. Anyone else gets the control panel. */
function openUsageStats(e) {
  if (!Stats.isOwner_()) return update_(Panel.controlPanel(), '');
  return push_(Panel.statsCard_());
}

/** Publisher only: redraw the stats card in place. */
function refreshUsageStats(e) {
  if (!Stats.isOwner_()) return update_(Panel.controlPanel(), '');
  return update_(Panel.statsCard_(), 'Updated');
}
