/**
 * Agreed: private usage stats for the publisher (hosted mode only).
 *
 * Counts, per UTC day, under the same one-way hashed user id as the free-check counters
 * (Hosted.userId_). Emails are never stored or shown.
 *
 *   s.YYYYMMDD.oNN   {hashedId: own-key AI checks that day}      (users on their own key, own-key uses)
 *   s.YYYYMMDD.kNN   {hashedId: 1}  own Gemini key saved that day
 *   s.YYYYMMDD.gNN   {hashedId: 1}  the user hit the global daily cap that day
 *   d.YYYYMMDD       daily summary {a, f, o, hl, k, g} written at day rollover:
 *                    active users, free checks, own-key checks, users at the per-user limit,
 *                    users on their own key, users who hit the global cap
 *
 * The free-check counters q.YYYYMMDD.* (Hosted.gs) are read for "free checks" and "users at the limit".
 * At the first check (or stats view) of a new UTC day, yesterday's per-id counters are folded into
 * d.YYYYMMDD and then deleted, so per-id data never outlives its day; only aggregate summaries
 * are kept, for STATS_KEEP_DAYS (30) days. Writes run under LockService.getScriptLock() and are
 * best effort: stats never block or fail a user's check.
 *
 * Who can see it: only the Google account in the Script Property OWNER_EMAIL, and only in hosted
 * mode. The control panel then shows a "Usage stats (publisher)" button. No OWNER_EMAIL, no view.
 */
var Stats = {
  SHARDS: 32,
  KEEP_DAYS: 30,
  LOCK_MS: 3000,
  OWNER_PROP: 'OWNER_EMAIL',

  props_: function () { return PropertiesService.getScriptProperties(); },

  shardKey_: function (day, kind, uid) { return 's.' + day + '.' + kind + Core.quotaShard(uid, Stats.SHARDS); },
  summaryKey_: function (day) { return 'd.' + day; },

  readJson_: function (k) {
    try { var o = JSON.parse(Stats.props_().getProperty(k) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
  },

  /** True when the signed-in user is the publisher (OWNER_EMAIL) and this deployment is hosted. */
  isOwner_: function () {
    if (!Hosted.enabled()) return false;
    var owner = '';
    try { owner = String(Stats.props_().getProperty(Stats.OWNER_PROP) || '').trim().toLowerCase(); } catch (e) {}
    if (!owner) return false;
    var me = String(Gas.userEmail() || '').trim().toLowerCase();
    return !!me && me === owner;
  },

  /**
   * Runs fn() while holding the script lock. Returns false (and does nothing) if the lock is busy.
   */
  withLock_: function (fn) {
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(Stats.LOCK_MS)) return false;
    try { fn(); return true; } finally { lock.releaseLock(); }
  },

  /** +1 (or set 1) for uid in the day's shard of the given kind. */
  bump_: function (day, kind, uid, once) {
    var p = Stats.props_(), k = Stats.shardKey_(day, kind, uid), shard = Stats.readJson_(k);
    if (once && shard[uid]) return;
    shard[uid] = (Number(shard[uid]) || 0) + 1;
    p.setProperty(k, JSON.stringify(shard));
  },

  /** A successful AI check on the user's own key (hosted deployments only). */
  recordOwnCheck: function () {
    if (!Hosted.enabled()) return;
    var uid = Hosted.userId_(); if (!uid) return;
    try {
      Stats.withLock_(function () { var day = Core.dayKey(Date.now()); Stats.rollup_(day); Stats.bump_(day, 'o', uid, false); });
    } catch (e) { /* best effort */ }
  },

  /** The user saved their own Gemini key (hosted deployments only). */
  recordKeySaved: function () {
    if (!Hosted.enabled()) return;
    var uid = Hosted.userId_(); if (!uid) return;
    try {
      Stats.withLock_(function () { var day = Core.dayKey(Date.now()); Stats.rollup_(day); Stats.bump_(day, 'k', uid, true); });
    } catch (e) { /* best effort */ }
  },

  /** A free check was refused because the global daily cap was reached. Caller holds the lock. */
  recordGlobalHit_: function (day, uid) {
    try { Stats.bump_(day, 'g', uid, true); } catch (e) { /* best effort */ }
  },

  /** Merges every shard "PREFIX.day.KIND<n>" into one {uid: n} map. */
  mergeShards_: function (keys, re) {
    var out = {};
    keys.forEach(function (k) {
      if (!re.test(k)) return;
      var shard = Stats.readJson_(k);
      Object.keys(shard).forEach(function (id) { out[id] = (Number(out[id]) || 0) + (Number(shard[id]) || 0); });
    });
    return out;
  },

  /** Live summary for a day whose per-id counters still exist. */
  liveSummary_: function (day, keys) {
    var esc = day.replace(/[^0-9]/g, '');
    var hosted = Stats.mergeShards_(keys, new RegExp('^q\\.' + esc + '\\.s\\d+$'));
    var own = Stats.mergeShards_(keys, new RegExp('^s\\.' + esc + '\\.o\\d+$'));
    var gem = Stats.mergeShards_(keys, new RegExp('^s\\.' + esc + '\\.k\\d+$'));
    var glob = Stats.mergeShards_(keys, new RegExp('^s\\.' + esc + '\\.g\\d+$'));
    Object.keys(own).forEach(function (id) { gem[id] = 1; });      // own-key checks imply own key
    var s = Core.statsSummary(hosted, own, gem, Hosted.perUser());
    s.g = Object.keys(glob).filter(function (id) { return glob[id]; }).length;
    return s;
  },

  hasCounters_: function (day, keys) {
    var re = new RegExp('^(?:q\\.' + day + '\\.|s\\.' + day + '\\.)');
    return keys.some(function (k) { return re.test(k); });
  },

  /**
   * Folds every earlier day's per-id counters into d.YYYYMMDD, deletes those counters, and prunes
   * summaries and stats shards older than KEEP_DAYS. Caller holds the script lock.
   */
  rollup_: function (today) {
    var p = Stats.props_(), keys = p.getKeys(), days = {};
    keys.forEach(function (k) {
      var m = /^(?:q|s)\.(\d{8})\./.exec(k);
      if (m && m[1] !== today) days[m[1]] = 1;
    });
    Object.keys(days).forEach(function (day) {
      if (!Core.isExpiredStatsKey(Stats.summaryKey_(day), today, Stats.KEEP_DAYS) && p.getProperty(Stats.summaryKey_(day)) === null) {
        p.setProperty(Stats.summaryKey_(day), JSON.stringify(Stats.liveSummary_(day, keys)));
      }
    });
    keys.forEach(function (k) {
      if (Core.isStaleQuotaKey(k, today)) { p.deleteProperty(k); return; }
      var m = /^s\.(\d{8})\./.exec(k);
      if (m && m[1] !== today) { p.deleteProperty(k); return; }
      if (Core.isExpiredStatsKey(k, today, Stats.KEEP_DAYS)) p.deleteProperty(k);
    });
  },

  /**
   * Last n UTC days (today first): [{day, a, f, o, hl, k, g}]. Read-only apart from the rollover.
   */
  history: function (n) {
    n = n || Stats.KEEP_DAYS;
    var now = Date.now(), today = Core.dayKey(now);
    Stats.withLock_(function () { Stats.rollup_(today); });
    var keys = Stats.props_().getKeys(), out = [];
    for (var i = 0; i < n; i++) {
      var day = Core.dayKeyBefore(now, i), s = null;
      if (day === today || Stats.hasCounters_(day, keys)) s = Stats.liveSummary_(day, keys);
      else {
        var raw = Stats.props_().getProperty(Stats.summaryKey_(day));
        if (raw !== null) { try { s = JSON.parse(raw); } catch (e) { s = null; } }
      }
      s = s || { a: 0, f: 0, o: 0, hl: 0, k: 0, g: 0 };
      out.push({ day: day, a: s.a || 0, f: s.f || 0, o: s.o || 0, hl: s.hl || 0, k: s.k || 0, g: s.g || 0 });
    }
    return out;
  }
};
