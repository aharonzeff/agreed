/**
 * Meeting Invite add-on: button handlers.
 * createInvite is the ONLY function that writes anything (one calendar event,
 * with a Google Meet link only when the meeting type is Google Meet (not In person), sendUpdates=all).
 */

function recheck(e) {
  try {
    GmailApp.setCurrentMessageAccessToken(e.gmail.accessToken);
    var ctx = Gas.loadThread(e.gmail.messageId);
    Gas.cacheClear(ctx.cacheKey);
    var p = (e.commonEventObject && e.commonEventObject.parameters) || {};
    if (p.cacheKey && p.cacheKey !== ctx.cacheKey) Gas.cacheClear(p.cacheKey);
    var r = analyze_(ctx, true);
    var toast = r.state === 'error' ? 'Re-check failed: see card' : 'Re-checked ' + ctx.messages.length + ' message(s)';
    return update_(Cards.forResult(r, ctx), toast);
  } catch (err) {
    return update_(Cards.fatal_(err), 'Re-check failed');
  }
}

/** Slot chip: re-renders the card with that offered time prefilled. Writes nothing. */
function selectSlot(e) {
  var p = e.commonEventObject.parameters || {};
  var r = p.cacheKey ? Gas.cacheGet(p.cacheKey) : null;
  if (!r || r.state !== 'proposed' || !r.slots || !r.slots.length) return recheck(e);
  return update_(Cards.proposed_(r, Number(p.i) || 0), null);
}

/** Send invite: reads the form fields and creates the event. */
function createInvite(e) {
  var p = e.commonEventObject.parameters || {};
  var d;
  try {
    d = fromForm_(e, p);
  } catch (err) {
    return notify_(String(err && err.message || err));
  }
  var problems = checkInvite_(d);
  if (problems.length) return notify_(problems.join(' '));
  var out;
  try {
    out = Gas.createEvent(d);
  } catch (err2) {
    return notify_('Could not create the invite: ' + String(err2 && err2.message || err2).slice(0, 200));
  }
  if (p.cacheKey) Gas.cacheClear(p.cacheKey);
  var msg = out.outcome === 'existing' ? 'Already on your calendar' : 'Invite sent to ' + d.guests.length + ' guest(s)';
  return update_(Cards.sent_(out.event, d, out.outcome), msg);
}

/** "Create anyway" (someone else said they'd send it): form from the cached result. */
function showForm(e) {
  var p = e.commonEventObject.parameters || {};
  var r = p.cacheKey ? Gas.cacheGet(p.cacheKey) : null;
  if (!r || !(r.agreed || (r.slots && r.slots[0]))) return showManualForm(e);
  var d = Cards.prefill_(r, r.agreed || r.slots[0]);
  var card = Cards.form_(d, r, 'Create anyway', 'Someone else said they would send the invite. Check before sending a second one.');
  return CardService.newActionResponseBuilder().setNavigation(CardService.newNavigation().pushCard(card)).build();
}

function showManualForm(e) {
  GmailApp.setCurrentMessageAccessToken(e.gmail.accessToken);
  var ctx = Gas.loadThread(e.gmail.messageId);
  var r = { threadId: ctx.threadId, cacheKey: ctx.cacheKey, headerGuests: headerGuests_(ctx, Gas.deps()) };
  var card = Cards.form_(Cards.manualDefaults_(r), r, 'New invite', null);
  return CardService.newActionResponseBuilder().setNavigation(CardService.newNavigation().pushCard(card)).build();
}

function dismiss(e) {
  var p = e.commonEventObject.parameters || {};
  Gas.dismiss(p.threadId, Number(p.startMs));
  if (p.cacheKey) Gas.cacheClear(p.cacheKey);
  return update_(Cards.dismissed_({ threadId: p.threadId, cacheKey: p.cacheKey, slots: [{ startMs: Number(p.startMs) }] }), 'Dismissed');
}

function undismiss(e) {
  var p = e.commonEventObject.parameters || {};
  Gas.undismiss(p.threadId, Number(p.startMs));
  if (p.cacheKey) Gas.cacheClear(p.cacheKey);
  return recheck(e);
}

// ------------------------------------------------------------ helpers
/** Reads Title, Date, Time, Time zone, Duration, Meeting type, Location, Guests, Description from the card. */
function fromForm_(e, p) {
  var f = e.commonEventObject.formInputs || {};
  var str = function (k) {
    return f[k] && f[k].stringInputs && f[k].stringInputs.value && f[k].stringInputs.value.length ? String(f[k].stringInputs.value[0]) : '';
  };
  var date = f.date && f.date.dateInput && f.date.dateInput.msSinceEpoch;
  var time = f.time && f.time.timeInput;
  if (!date) throw new Error('Pick a date.');
  if (!time || time.hours === undefined) throw new Error('Pick a time.');
  var hh = ('0' + Number(time.hours)).slice(-2), mm = ('0' + Number(time.minutes || 0)).slice(-2);
  return finishInvite_({
    threadId: p.threadId, title: str('title').replace(/\s+/g, ' ').trim().slice(0, 200),
    startLocal: Core.dateFromPickerMs(date) + 'T' + hh + ':' + mm,      // wall clock in the selected zone
    tz: Core.normalizeTz(str('tz')) || Gas.homeTz(),
    durationMin: Number(str('dur')) || Settings.durationMin(),
    guests: parseGuests_(str('guests')), note: str('note').trim().slice(0, 1000),
    meeting: Core.resolveMeeting({ type: str('meetingType'), location: str('location') })
  });
}

function finishInvite_(d) {
  d.startMs = Core.zonedToInstant(d.startLocal, d.tz, Gas.offsetMinutes);
  d.endLocal = Core.addMinutesLocal(d.startLocal, d.durationMin).slice(0, 16);
  return d;
}

function parseGuests_(s) {
  return Core.uniq(Core.emails(String(s || '').replace(/[;\s]+/g, ',')));
}

function checkInvite_(d) {
  var out = [];
  if (!d.threadId) out.push('Missing thread.');
  if (!d.title) out.push('Add a title.');
  if (!d.guests.length) out.push('Add at least one guest email.');
  if (d.guests.length > 50) out.push('Too many guests.');
  if (d.meeting && d.meeting.problems) out = out.concat(d.meeting.problems);
  if (!(d.durationMin >= 5 && d.durationMin <= 480)) out.push('Duration must be 5 to 480 minutes.');
  if (isNaN(d.startMs)) out.push('Bad date or time.');
  else if (d.startMs < Date.now() - 5 * 60000) out.push('That time is in the past.');
  return out;
}

function update_(card, text) {
  var b = CardService.newActionResponseBuilder().setNavigation(CardService.newNavigation().updateCard(card));
  if (text) b.setNotification(CardService.newNotification().setText(text));
  return b.build();
}

function notify_(text) {
  return CardService.newActionResponseBuilder().setNotification(CardService.newNotification().setText(text)).build();
}
