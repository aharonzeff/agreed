/**
 * Agreed: hosted mode (the Google Workspace Marketplace edition).
 *
 * When the deployment's Script Properties hold HOSTED_GEMINI_KEY, users without their own key
 * get a few free AI checks a day on that key. Nothing changes for copies of the template:
 * no HOSTED_GEMINI_KEY, no hosted mode.
 *
 *  - The hosted key is read ONLY from Script Properties (never from code, never shown, never logged).
 *  - A user's own key (UserProperties) always wins; hosted checks are never counted for them.
 *  - Per-user counter: SHA-256 of (salt + email), first 16 hex characters, per UTC day. The email
 *    itself is never stored. Counters live in Script Properties in 32 JSON shards per day plus one
 *    daily total, updated under LockService.getScriptLock() so concurrent users can't overshoot.
 *  - Yesterday's counters are deleted on the first check of a new day.
 *
 * Script Properties (Project Settings > Script properties) for the Marketplace deployment:
 *   HOSTED_GEMINI_KEY          paid Gemini API key (required to turn hosted mode on)
 *   HOSTED_DAILY_PER_USER      free checks per user per day (default 10, 0 = off)
 *   HOSTED_DAILY_GLOBAL_CAP    free checks for everyone per day (default 2000, max 10000, 0 = off)
 *   HOSTED_MODEL               model for hosted checks (default CONFIG.GEMINI_MODEL)
 *   HOSTED_SALT                optional random string mixed into the user hash
 *   OWNER_EMAIL                publisher's Google account: shows the private usage stats (Stats.gs)
 */
var Hosted = {
  KEY_PROP: 'HOSTED_GEMINI_KEY',
  SALT_PROP: 'HOSTED_SALT',
  SHARDS: 32,
  LOCK_MS: 8000,

  props_: function () { return PropertiesService.getScriptProperties(); },

  key_: function () {
    try { return String(Hosted.props_().getProperty(Hosted.KEY_PROP) || '').trim(); } catch (e) { return ''; }
  },

  /** Hosted mode is on when this deployment has a hosted key. */
  enabled: function () { return !!Hosted.key_(); },

  perUser: function () { return Core.clampInt(cfg_('HOSTED_DAILY_PER_USER'), 0, 1000, CONFIG.HOSTED_DAILY_PER_USER); },
  globalCap: function () { return Core.clampInt(cfg_('HOSTED_DAILY_GLOBAL_CAP'), 0, 10000, CONFIG.HOSTED_DAILY_GLOBAL_CAP); },
  model: function () { return String(cfg_('HOSTED_MODEL') || cfg_('GEMINI_MODEL')).trim(); },

  /** One-way id for the signed-in user ('' if Google gives us nothing to count by). */
  userId_: function () {
    var who = Gas.userEmail();
    if (!who) { try { who = 'tmp:' + String(Session.getTemporaryActiveUserKey() || ''); } catch (e) { who = ''; } }
    if (!who || who === 'tmp:') return '';
    var salt = '';
    try { salt = String(Hosted.props_().getProperty(Hosted.SALT_PROP) || ''); } catch (e) {}
    if (!salt) { try { salt = ScriptApp.getScriptId(); } catch (e) { salt = 'agreed'; } }
    var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'agreed-quota|' + salt + '|' + who, Utilities.Charset.UTF_8);
    return Core.hex(bytes).slice(0, 16);
  },

  shardKey_: function (day, uid) { return 'q.' + day + '.s' + Core.quotaShard(uid, Hosted.SHARDS); },
  totalKey_: function (day) { return 'q.' + day + '.all'; },

  readShard_: function (k) {
    try { var o = JSON.parse(Hosted.props_().getProperty(k) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
  },

  /** Folds earlier days' counters into daily stats summaries and deletes them (under the lock, once per day). */
  cleanup_: function (today) {
    try { Stats.rollup_(today); } catch (e) { /* best effort */ }
  },

  /** {used, limit, left, resetMs} for the current user today. No lock: display only. */
  status: function () {
    var now = Date.now(), day = Core.dayKey(now), uid = Hosted.userId_(), limit = Hosted.perUser();
    var used = uid ? Number(Hosted.readShard_(Hosted.shardKey_(day, uid))[uid]) || 0 : 0;
    return { used: used, limit: limit, left: Math.max(0, limit - used), resetMs: Core.nextUtcMidnight(now) };
  },

  /**
   * Reserves one free check for the current user.
   * Returns {ok, reason: ''|'user'|'global'|'off'|'busy'|'noid', left, ticket}. Pass ticket to release() if the call fails.
   */
  reserve: function () {
    var uid = Hosted.userId_();
    if (!uid) return { ok: false, reason: 'noid', left: 0, ticket: null };
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(Hosted.LOCK_MS)) return { ok: false, reason: 'busy', left: 0, ticket: null };
    try {
      var p = Hosted.props_(), day = Core.dayKey(Date.now());
      var tk = Hosted.totalKey_(day), sk = Hosted.shardKey_(day, uid);
      var totalRaw = p.getProperty(tk);
      if (totalRaw === null) Hosted.cleanup_(day);              // first check of the day
      var total = Number(totalRaw) || 0, shard = Hosted.readShard_(sk), used = Number(shard[uid]) || 0;
      var d = Core.quotaDecision(used, total, Hosted.perUser(), Hosted.globalCap());
      if (!d.ok) {
        if (d.reason === 'global') Stats.recordGlobalHit_(day, uid);   // publisher stats only
        return { ok: false, reason: d.reason, left: d.left, ticket: null };
      }
      shard[uid] = used + 1;
      p.setProperty(sk, JSON.stringify(shard));
      p.setProperty(tk, String(total + 1));
      return { ok: true, reason: '', left: d.left, ticket: { day: day, uid: uid } };
    } finally {
      lock.releaseLock();
    }
  },

  /** Gives back a reserved check (the AI call failed, so it shouldn't count). */
  release: function (ticket) {
    if (!ticket || !ticket.uid) return;
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(Hosted.LOCK_MS)) return;
    try {
      var p = Hosted.props_(), sk = Hosted.shardKey_(ticket.day, ticket.uid), tk = Hosted.totalKey_(ticket.day);
      var shard = Hosted.readShard_(sk);
      if (shard[ticket.uid] > 0) {
        shard[ticket.uid] -= 1;
        if (!shard[ticket.uid]) delete shard[ticket.uid];
        p.setProperty(sk, JSON.stringify(shard));
        var total = Number(p.getProperty(tk)) || 0;
        if (total > 0) p.setProperty(tk, String(total - 1));
      }
    } finally {
      lock.releaseLock();
    }
  },

  /** "02:00" in the user's zone for the next reset. */
  resetLocal_: function () {
    try { return Gas.fmt(Core.nextUtcMidnight(Date.now()), Gas.homeTz(), 'HH:mm'); } catch (e) { return ''; }
  },

  /** Error thrown when a free check can't run. kind: limit_user | limit_global | busy. */
  limitError_: function (res) {
    var kind, msg;
    if (res.reason === 'user' || res.reason === 'global' || res.reason === 'off') {
      kind = res.reason === 'global' ? 'limit_global' : 'limit_user';
      msg = Core.limitMessage(res.reason, Hosted.perUser(), Hosted.resetLocal_());
    } else if (res.reason === 'noid') {
      kind = 'limit_user';
      msg = 'Free calendar invites need to know which Google account you\'re using, and Google didn\'t say. Add your own Gemini API key in the control panel to use the AI.';
    } else {
      kind = 'busy';
      msg = 'Lots of people are using Agreed right now. Tap Re-check in a moment.';
    }
    var err = new Error('GEMINI:' + kind + ':' + msg);
    err.kind = kind;
    return err;
  },

  /** Maps a Gemini failure on the hosted key to a message about Agreed (not about the user's key). */
  hostedError_: function (code, text) {
    var c = code === 0 ? { kind: 'network' } : Core.classifyGeminiError(code, text);
    var kind, msg;
    if (c.kind === 'network') { kind = 'network'; msg = 'Couldn\'t reach Google\'s Gemini service. Check your connection and tap Re-check.'; }
    else if (c.kind === 'billing') { kind = 'billing'; msg = 'Agreed\'s included AI can\'t run right now because the Gemini billing credits that pay for it are used up. Trying again won\'t help until they are added. You can add your own Gemini API key in the control panel for unlimited use.'; }
    else if (c.kind === 'busy' || c.kind === 'quota') { kind = 'busy'; msg = 'Google\'s Gemini service is busy right now. Tap Re-check in a moment.'; }
    else if (c.kind === 'unknown') { kind = 'unknown'; msg = 'The AI request failed (HTTP ' + code + '). Tap Re-check to try again.'; }
    else { kind = 'hosted_down'; msg = 'Agreed\'s included AI isn\'t working right now. Try again later, or add your own Gemini API key in the control panel.'; }
    var err = new Error('GEMINI:' + kind + ':' + msg);
    err.kind = kind;
    return err;
  }
};
