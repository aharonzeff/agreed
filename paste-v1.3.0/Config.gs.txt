/**
 * Agreed for Gmail (public edition): configuration and per-user settings.
 *
 * Every user brings their own free Gemini API key (https://aistudio.google.com/apikey).
 * The key and all preferences live in that user's UserProperties: nothing is shared
 * between users and nothing is sent anywhere except Google's Gemini API.
 *
 * Advanced: any CONFIG value below can be overridden for a whole installation by a
 * Script Property of the same name (Project Settings > Script properties). A user's
 * Gemini key is NEVER read from Script Properties, so it cannot leak into a shared copy.
 *
 * Hosted mode (Marketplace edition, see Hosted.gs): only when the deployment's Script
 * Properties hold HOSTED_GEMINI_KEY, users without a key get free daily checks on it.
 * Copies of the template have no such property, so they behave exactly as before.
 */

/** The one version string. Shown in the control panel and logs; bump it with CHANGELOG.md. */
var VERSION = '1.3.0';
var APP_NAME = 'Agreed';

var CONFIG = {
  GEMINI_MODEL: 'gemini-3.5-flash-lite',   // default model; users can change it in the control panel
  GEMINI_ENDPOINT: 'https://generativelanguage.googleapis.com/v1beta/models/',
  CALENDAR_ID: 'primary',
  DEFAULT_DURATION_MIN: 30,
  AGREED_MIN_CONFIDENCE: 0.7,
  MAX_THREAD_AGE_DAYS: 21,            // pre-filter: skip if the last message is older
  MAX_MESSAGES_TO_LLM: 6,
  MAX_CHARS_PER_MESSAGE: 1500,
  MAX_DAYS_AHEAD: 120,                // ignore extracted times further out than this
  HARD_DUP_PAD_MIN: 30,               // hard duplicate: attendee overlap within [start-30m, end+30m]
  TZ_WARN_WINDOW_HOURS: 12,           // same attendee within +/-12h = timezone warning only
  RESCHEDULE_MIN_DIFF_MIN: 15,        // own event exists but thread time differs by more = banner
  WORKDAY_START_HOUR: 8,              // warn if the meeting is outside 08:00-22:00 in the user's zone
  WORKDAY_END_HOUR: 22,
  CACHE_SECONDS: 21600,               // 6 hours (CacheService maximum)
  CACHE_VERSION: 'p1',                // bump on result-format changes so old cached cards are ignored
  FALLBACK_TZ: 'UTC',                 // only if neither the calendar nor the script has a zone

  // Hosted mode only (ignored unless Script Property HOSTED_GEMINI_KEY is set). Override per deployment
  // with Script Properties of the same name.
  HOSTED_DAILY_PER_USER: 10,          // free AI checks per user per UTC day
  HOSTED_DAILY_GLOBAL_CAP: 2000,      // safety cap: free checks for everyone per UTC day (max 10000)
  HOSTED_MODEL: '',                   // '' = GEMINI_MODEL

  // Links shown in the control panel (GitHub repo and its GitHub Pages site).
  REPO_URL: 'https://github.com/aharonzeff/agreed',
  SITE_URL: 'https://aharonzeff.github.io/agreed/',
  AI_STUDIO_KEY_URL: 'https://aistudio.google.com/apikey',
  BILLING_HELP_URL: 'https://ai.google.dev/gemini-api/docs/billing',
  GEMINI_TERMS_URL: 'https://ai.google.dev/gemini-api/terms'
};

/**
 * Key type the user says they have. Purely informational: the key is sent and used the same
 * way either way; this only drives the privacy notes. Not set = treated as free.
 * Source for the wording: Gemini API Additional Terms, https://ai.google.dev/gemini-api/terms
 * ("Unpaid Services" vs "Paid Services": a key is paid when its Cloud project has active billing).
 */
var KEY_TYPES = {
  free: {
    label: 'Free key',
    line: 'Google may use the email text sent to Gemini to improve its products, and people may review it. Not recommended for work or sensitive email.'
  },
  paid: {
    label: 'Paid key (billing on)',
    line: 'Google doesn\'t use your data to improve its products. Recommended for work email.'
  }
};
var KEY_TYPE_ORDER = ['free', 'paid'];

/** Returns a config value, preferring a Script Property with the same name. */
function cfg_(key) {
  try {
    var v = PropertiesService.getScriptProperties().getProperty(key);
    if (v !== null && v !== '') {
      var d = CONFIG[key];
      if (typeof d === 'number') return Number(v);
      if (typeof d === 'boolean') return v === 'true';
      return v;
    }
  } catch (e) { /* properties unavailable: use constant */ }
  return CONFIG[key];
}

/** Derived links (all built from REPO_URL / SITE_URL so there is one place to edit). */
function links_() {
  var repo = String(cfg_('REPO_URL')).replace(/\/+$/, ''), site = String(cfg_('SITE_URL')).replace(/\/?$/, '/');
  return {
    repo: repo, help: site + '#install', privacy: site + 'privacy.html', faq: site + '#faq',
    issues: repo + '/issues/new?labels=bug&title=' + encodeURIComponent('[v' + VERSION + '] '),
    changelog: repo + '/blob/main/CHANGELOG.md', aiStudio: cfg_('AI_STUDIO_KEY_URL'),
    billing: cfg_('BILLING_HELP_URL'), terms: cfg_('GEMINI_TERMS_URL')
  };
}

/**
 * Per-user settings in UserProperties. Keys are prefixed "mi." so Reset only touches ours
 * (dismissals use "dis:" and are kept unless the user resets everything).
 */
var SETTINGS_DEFAULTS = {
  'mi.geminiKey': '',
  'mi.keyType': '',               // 'free' | 'paid' | '' (not chosen yet = treated as free)
  'mi.model': '',                 // '' = CONFIG.GEMINI_MODEL
  'mi.durationMin': '',           // '' = CONFIG.DEFAULT_DURATION_MIN
  'mi.tzMode': 'calendar',        // 'calendar' or an IANA zone id
  'mi.reminder': 'default',       // 'default' | 'none' | minutes
  'mi.company': '',               // optional: your organization name, used in titles
  'mi.otherAddresses': '',        // optional: other addresses of yours, comma separated
  'mi.keyStatus': '',             // JSON {state, atMs, detail}
  'mi.aiConsent': ''              // hosted mode: ms when the user tapped "Turn on Agreed" ('' = not yet)
};

var Settings = {
  props_: function () { return PropertiesService.getUserProperties(); },
  get: function (k) {
    var v = Settings.props_().getProperty(k);
    return v === null || v === undefined ? SETTINGS_DEFAULTS[k] : v;
  },
  set: function (k, v) {
    if (v === '' || v === null || v === undefined) Settings.props_().deleteProperty(k);
    else Settings.props_().setProperty(k, String(v));
  },

  apiKey: function () { return String(Settings.get('mi.geminiKey') || '').trim(); },
  hasKey: function () { return !!Settings.apiKey(); },
  /** 'free' or 'paid'. Anything else (including not chosen) counts as free, so the warning shows. */
  keyType: function () { return Settings.get('mi.keyType') === 'paid' ? 'paid' : 'free'; },
  keyTypeChosen: function () { return KEY_TYPE_ORDER.indexOf(String(Settings.get('mi.keyType') || '')) >= 0; },
  /** Saves 'free' or 'paid'; returns false (and saves nothing) for any other value. */
  setKeyType: function (t) {
    t = String(t || '');
    if (KEY_TYPE_ORDER.indexOf(t) < 0) return false;
    Settings.set('mi.keyType', t);
    return true;
  },
  model: function () { return String(Settings.get('mi.model') || cfg_('GEMINI_MODEL')).trim(); },
  durationMin: function () {
    var n = Number(Settings.get('mi.durationMin'));
    return n >= 5 && n <= 480 ? n : cfg_('DEFAULT_DURATION_MIN');
  },
  tzMode: function () { return String(Settings.get('mi.tzMode') || 'calendar'); },
  reminder: function () { return String(Settings.get('mi.reminder') || 'default'); },
  company: function () { return String(Settings.get('mi.company') || '').trim(); },
  otherAddresses: function () { return Core.emails(Settings.get('mi.otherAddresses') || ''); },

  keyStatus: function () {
    try { var s = JSON.parse(Settings.get('mi.keyStatus') || 'null'); if (s && s.state) return s; } catch (e) {}
    return { state: Settings.hasKey() ? 'untested' : 'missing', atMs: 0, detail: '' };
  },
  setKeyStatus: function (state, detail) {
    Settings.set('mi.keyStatus', JSON.stringify({ state: state, atMs: Date.now(), detail: String(detail || '').slice(0, 200) }));
  },

  /** Usage this month (number of AI checks run), stored per user. */
  usageKey_: function (ms) { return 'mi.usage.' + Core.monthKey(ms || Date.now(), 0); },
  usageThisMonth: function () { return Number(Settings.props_().getProperty(Settings.usageKey_())) || 0; },
  bumpUsage: function () {
    var k = Settings.usageKey_();
    try { Settings.props_().setProperty(k, String((Number(Settings.props_().getProperty(k)) || 0) + 1)); } catch (e) {}
  },

  /** Removes every setting this add-on stores for the current user (key, prefs, usage, dismissals). */
  resetAll: function () { Settings.props_().deleteAllProperties(); }
};

/**
 * Which LLM backend is ready: 'devapi' (the user's own key, always first) |
 * 'hosted' (free daily checks on the deployment's key) | 'none'.
 */
function llmBackend_() {
  if (Settings.hasKey()) return 'devapi';
  return Hosted.enabled() ? 'hosted' : 'none';
}

/** True when the add-on can read threads without asking for a key first. */
function aiReady_() { return llmBackend_() !== 'none'; }

/**
 * Hosted mode only: the user hasn't yet agreed (one tap on the welcome card) to threads being
 * sent to Gemini on the deployment's key. Nothing is sent until they do. Users with their own
 * key chose that themselves when they pasted it.
 */
function needsConsent_() { return llmBackend_() === 'hosted' && !Settings.get('mi.aiConsent'); }

/** Common time zones offered in the dropdowns (the extracted / chosen zone is added if missing). */
var TZ_CHOICES = [
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles',
  'America/Anchorage', 'Pacific/Honolulu', 'America/Toronto', 'America/Mexico_City', 'America/Bogota',
  'America/Sao_Paulo', 'America/Argentina/Buenos_Aires', 'Europe/London', 'Europe/Dublin', 'Europe/Lisbon',
  'Europe/Paris', 'Europe/Berlin', 'Europe/Madrid', 'Europe/Rome', 'Europe/Amsterdam', 'Europe/Warsaw',
  'Europe/Athens', 'Europe/Istanbul', 'Africa/Lagos', 'Africa/Johannesburg', 'Africa/Nairobi', 'Africa/Cairo',
  'Asia/Jerusalem', 'Asia/Dubai', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Dhaka', 'Asia/Bangkok',
  'Asia/Singapore', 'Asia/Hong_Kong', 'Asia/Shanghai', 'Asia/Tokyo', 'Asia/Seoul', 'Australia/Perth',
  'Australia/Sydney', 'Pacific/Auckland', 'UTC'
];
