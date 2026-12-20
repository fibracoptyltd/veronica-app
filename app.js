import { SB_URL, SB_KEY, VERSION } from './config.js';
const { createClient } = window.supabase;
const CAP = window.Capacitor;
const NATIVE = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
const PLUG = NATIVE ? CAP.Plugins : {};
const APP_LINK = 'za.co.eastener.veronica://login';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n0 = (v) => (v == null || isNaN(v) ? 'n/a' : Math.round(v).toLocaleString('en-US'));
const n1 = (v) => (v == null || isNaN(v) ? 'n/a' : (+v).toFixed(1));
const n2 = (v) => (v == null || isNaN(v) ? 'n/a' : (+v).toFixed(2));
const ME = 'wanro@eastener.co.za';
const TZ = { timeZone: 'Africa/Johannesburg' };
function note(t, ms) { const el = $('toast'); el.textContent = t; el.style.display = 'block'; clearTimeout(el.t); el.t = setTimeout(() => (el.style.display = 'none'), ms || 3200); }
const compass = (d) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((d % 360) + 360) % 360 / 45) % 8];

/* ---------------- Voice: Kokoro clips only, never the phone's own voice ---------------- */
const bars = $('bars');
bars.innerHTML = Array.from({ length: 14 }, () => '<span></span>').join('');
let tick = null, curAudio = null;
/* Every clip is one mp3 per sentence (audio/parts.json says how many), so she can stop and pick up again.
   Any touch while she talks: she stops at once and remembers the sentence she was on.
   A tap on the core afterwards: "Right. As I was saying..." and she carries on from that sentence. */
let PARTS = {}, queue = [], qi = 0, pending = null, stoppedAt = 0;
fetch('audio/parts.json').then((r) => r.json()).then((j) => (PARTS = j)).catch(() => {});
const clips = (key) => PARTS[key] ? Array.from({ length: PARTS[key] }, (_, i) => key + '_' + (i + 1)) : [key + '_1'];
const speaking = () => !!curAudio && !curAudio.paused && !curAudio.ended;
function talking(on) {
  $('core').classList.toggle('talk', on);
  clearInterval(tick);
  const bs = [...bars.children];
  if (on) tick = setInterval(() => bs.forEach((x) => (x.style.height = 4 + Math.random() * 14 + 'px')), 120);
  else bs.forEach((x) => (x.style.height = '6px'));
}
function playList(list, from = 0) {
  try { if (curAudio) curAudio.pause(); } catch (e) {}
  if (live) { VC()?.stop().catch(() => {}); live = null; }
  queue = list; qi = from; pending = null;
  next();
}
function next() {
  if (qi >= queue.length) { curAudio = null; talking(false); return; }
  const k = queue[qi], a = new Audio(k.startsWith('blob:') ? k : 'audio/' + k + '.mp3');
  curAudio = a; talking(true);
  a.onended = () => { if (curAudio !== a) return; qi++; next(); };
  a.onerror = () => { if (curAudio !== a) return; qi++; next(); };
  a.play().catch(() => { if (curAudio === a) { curAudio = null; talking(false); } });
}
function play(key) { playList(clips(key)); }
/* ---------------- Live voice (2.1.5): Kokoro af_heart on the phone, for answers she has no recording for ---------------- */
const VC = () => (window.Capacitor?.isPluginAvailable?.('Voice') ? window.Capacitor.Plugins.Voice : null);
const VOICE_URL = 'https://github.com/fibracoptyltd/veronica-app/releases/download/voice-1/veronica-voice-1.zip';
let live = null; // { id, parts, i } while she speaks a live answer
let voiceState = 'none';
function splitSentences(t) {
  const out = [];
  t.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).forEach((s) => {
    s = s.trim(); if (!s) return;
    if (s.length <= 180) { out.push(s); return; }
    let b = '';
    s.split(/(?<=[,;:])\s+/).forEach((p) => { if (b && b.length + p.length > 160) { out.push(b); b = ''; } b = b ? b + ' ' + p : p; });
    if (b) out.push(b);
  });
  return out;
}
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ' ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
function words(n) {
  n = Math.floor(n);
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
  if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + words(n % 100) : '');
  for (const [v, w] of [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']])
    if (n >= v) { const r = n % v; return words(n / v) + ' ' + w + (r ? (r < 100 ? ' and ' : ' ') + words(r) : ''); }
  return String(n);
}
function sayNumber(s) {
  const neg = s.startsWith('-'); s = s.replace(/^-/, '').replace(/,/g, '');
  const [a, b] = s.split('.');
  let out = (neg ? 'minus ' : '');
  const n = +a;
  if (!b && a.length === 4 && n >= 1900 && n <= 2099) out += n < 2000 ? words(Math.floor(n / 100)) + ' ' + (n % 100 ? (n % 100 < 10 ? 'oh ' : '') + words(n % 100) : 'hundred') : n % 1000 < 10 ? words(n) : 'twenty ' + words(n % 100);
  else out += words(n);
  if (b) out += ' point ' + b.split('').map((d) => ONES[+d]).join(' ');
  return out;
}
/* Turns the answer on screen into words she can say: no sources, buttons or symbols, numbers and short forms spelt out. */
function speakable(html) {
  const d = document.createElement('div'); d.innerHTML = html;
  d.querySelectorAll('.src, button, script, style').forEach((x) => x.remove());
  let t = d.textContent.replace(/•/g, '. ').replace(/\n+/g, '. ').replace(/[*_#>`]/g, ' ');
  const units = [[/(\d)\s*MWp\b/g, '$1 megawatts peak'], [/(\d)\s*MWac\b/g, '$1 megawatts A C'], [/(\d)\s*MW\b/g, '$1 megawatts'], [/(\d)\s*GW\b/g, '$1 gigawatts'],
    [/(\d)\s*kWh\b/g, '$1 kilowatt hours'], [/(\d)\s*kV\b/g, '$1 kilovolts'], [/(\d)\s*km\b/g, '$1 kilometres'], [/(\d)\s*m\/s\b/g, '$1 metres per second'],
    [/(\d)\s*m\b/g, '$1 metres'], [/(\d)\s*%/g, '$1 percent'], [/(\d)\s*[x×](?=\W|$)/g, '$1 times'], [/\bR\s?(\d[\d,.]*)\s*(million|billion|thousand)?/g, (m, n, w) => n + (w ? ' ' + w : '') + ' rand'],
    [/(\d{1,2}):(\d{2})/g, (m, h, mm) => words(+h) + (+mm ? ' ' + (+mm < 10 ? 'oh ' : '') + words(+mm) : " o'clock")], [/\s+-\s+/g, ', '], [/&/g, ' and '], [/\//g, ' or ']];
  units.forEach(([re, to]) => (t = t.replace(re, to)));
  t = t.replace(/-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?/g, (m) => sayNumber(m));
  t = t.replace(/\b[A-Z]{2,6}s?\b/g, (m) => (m === 'SIR' ? 'Sir' : m.replace(/s$/, '').split('').join(' ') + (m.endsWith('s') && m.length > 2 ? "'s" : '')));
  return t.replace(/\s+([.,!?])/g, '$1').replace(/([.!?])\s*[.]+/g, '$1').replace(/\s+/g, ' ').trim();
}
let liveSeq = 0;
async function speakLive(html, fromIdx = 0) {
  const V = VC(); if (!V) return false;
  if (voiceState !== 'ready') { if (voiceState === 'none') voiceSetup(); return false; }
  const parts = Array.isArray(html) ? html : splitSentences(speakable(html));
  if (!parts.length) return false;
  try { if (curAudio) curAudio.pause(); } catch (e) {} curAudio = null;
  const id = 'a' + ++liveSeq;
  live = { id, parts: parts.slice(fromIdx), i: 0, t: Date.now() };
  talking(true);
  try { await V.speak({ text: live.parts.join(' '), id }); } catch (e) { live = null; talking(false); return false; }
  return true;
}
async function voiceSetup() {
  const V = VC(); if (!V || voiceState === 'busy') return;
  voiceState = 'busy';
  try {
    if (!voiceListeners) {
      voiceListeners = true;
      V.addListener('progress', (e) => { if (e.done) note('My voice is installed, Sir.'); else if (e.pct >= 0) note(`Downloading my voice: ${e.pct}% (once only, about 117 MB)`, 4000); });
      V.addListener('sentence', (e) => { if (live && e.id === live.id) live.i = e.i; });
      V.addListener('start', (e) => { vlog('start', e); if (live && e.id === live.id && live.onStart) { live.onStart(); live.onStart = null; } });
      V.addListener('end', (e) => { vlog('end', { ...e, talk: talkMode }); if (live && e.id === live.id) { live = null; talking(false); convoNext(); } });
      V.addListener('error', (e) => { vlog('error', e); if (live && e.id === live.id) { live = null; talking(false); } });
    }
    let s = await V.status();
    if (!s.installed) { note('Downloading my voice once, about 117 MB. I’ll answer in text until it’s done.', 6000); await V.install({ url: VOICE_URL }); }
    try { const ex = await getFile('voice/private_extra.txt', 'buf', 30); await V.setExtra({ text: new TextDecoder().decode(ex) }); } catch (e) {}
    await V.warm();
    voiceState = 'ready';
  } catch (e) { voiceState = 'none'; vlog('install-failed', { message: String(e.message || e) }); note('My voice download did not finish. I’ll try again next time you open me.'); }
}
let voiceListeners = false;
function vlog(what, e) { try { sb.from('diag').insert({ v: VERSION, data: { voice: what, ...e } }).then(() => {}, () => {}); } catch (x) {} }

function hush() {
  if (live) {
    vlog('hush', { talk: talkMode }); if (live.onStart) { live.onStart(); live.onStart = null; }
    convo = false;
    const left = live.parts.slice(live.i);
    VC()?.stop().catch(() => {});
    live = null; talking(false);
    pending = left.length ? { live: left, at: Date.now() } : null;
    stoppedAt = Date.now();
    if (talkMode) { pending = null; convoNext(); } // in a conversation, a touch while she talks lets him cut in
    return true;
  }
  if (!speaking()) return false;
  const left = queue.slice(qi).filter((k) => !k.startsWith('resume_'));
  try { curAudio.pause(); } catch (e) {}
  curAudio = null; talking(false);
  pending = left.length ? { list: left, at: Date.now() } : null;
  stoppedAt = Date.now();
  return true;
}
// Any touch anywhere while she talks makes her stop straight away.
document.addEventListener('pointerdown', () => hush(), true);
function resumeOrGreet() {
  if (Date.now() - stoppedAt < 800) return; // this same touch just stopped her: stay quiet
  if (pending && Date.now() - pending.at < 30 * 60000) {
    const p = pending;
    if (p.live) { pending = null; playList(clips('resume')); const wait = () => (speaking() ? setTimeout(wait, 150) : speakLive(p.live)); setTimeout(wait, 300); return; }
    playList([...clips('resume'), ...p.list]); return;
  }
  greet(true);
}

/* ---------------- Vault: the sign-in is kept encrypted with your PIN (and fingerprint) ---------------- */
const VK = 'vVault';
const mem = new Map();
let dataKey = null;
const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u)));
const ub64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
const vault = () => { try { return JSON.parse(localStorage.getItem(VK) || 'null'); } catch (e) { return null; } };
const saveVault = (v) => localStorage.setItem(VK, JSON.stringify(v));
async function enc(key, bytes) { const iv = rnd(12); return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)) }; }
async function dec(key, o) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ub64(o.iv) }, key, ub64(o.ct))); }
async function pinKey(pin, salt, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const aesKey = (raw) => crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
let persistT = null;
function persist() {
  if (!dataKey) return;
  clearTimeout(persistT);
  persistT = setTimeout(async () => {
    const v = vault(); if (!v) return;
    v.data = await enc(dataKey, new TextEncoder().encode(JSON.stringify(Object.fromEntries(mem))));
    saveVault(v);
  }, 50);
}
const store = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, val) => { mem.set(k, val); persist(); },
  removeItem: (k) => { mem.delete(k); persist(); },
};
async function setupPin(pin) {
  const raw = rnd(32); dataKey = await aesKey(raw);
  const salt = rnd(16), iter = 310000;
  const v = { salt: b64(salt), iter, wrapPin: await enc(await pinKey(pin, salt, iter), raw), wrapFp: null, tries: 0 };
  v.data = await enc(dataKey, new TextEncoder().encode(JSON.stringify(Object.fromEntries(mem))));
  saveVault(v);
}
async function openWithRaw(raw) {
  dataKey = await aesKey(raw);
  const v = vault();
  const obj = JSON.parse(new TextDecoder().decode(await dec(dataKey, v.data)));
  mem.clear(); Object.entries(obj).forEach(([k, x]) => mem.set(k, x));
  v.tries = 0; saveVault(v);
}
async function unlockPin(pin) {
  const v = vault();
  try { await openWithRaw(await dec(await pinKey(pin, ub64(v.salt), v.iter), v.wrapPin)); return true; }
  catch (e) { v.tries = (v.tries || 0) + 1; saveVault(v); return false; }
}
/* Fingerprint: a passkey on this device. Its secret (PRF) opens the vault, so the fingerprint really is the key. */
/* In the Android app the phone's own fingerprint sensor guards the key (Android Keystore, BiometricPrompt). */
const BIO = 'veronica.eastener';
async function fpAvailable() {
  if (NATIVE) { try { const r = await PLUG.NativeBiometric.isAvailable(); return !!r.isAvailable; } catch (e) { return false; } }
  return !!(window.PublicKeyCredential && navigator.credentials);
}
async function enrolFp() {
  if (NATIVE) {
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', dataKey));
    await PLUG.NativeBiometric.setCredentials({ username: ME, password: b64(raw), server: BIO, accessControl: 2 });
    const v = vault(); v.wrapFp = { native: true }; saveVault(v); return;
  }
  const prfSalt = rnd(32);
  const cred = await navigator.credentials.create({ publicKey: {
    rp: { name: 'Veronica' }, user: { id: rnd(16), name: ME, displayName: 'Wanro' }, challenge: rnd(32),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
    extensions: { prf: { eval: { first: prfSalt } } } } });
  const ext = cred.getClientExtensionResults();
  if (!ext.prf || ext.prf.enabled === false) throw new Error('noprf');
  let first = ext.prf.results && ext.prf.results.first;
  if (!first) first = await fpSecret(new Uint8Array(cred.rawId), prfSalt);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', dataKey));
  const v = vault();
  v.wrapFp = { cred: b64(cred.rawId), salt: b64(prfSalt), w: await enc(await aesKey(new Uint8Array(first).slice(0, 32)), raw) };
  saveVault(v);
}
async function fpSecret(credId, salt) {
  const a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: credId }],
    userVerification: 'required', extensions: { prf: { eval: { first: salt } } } } });
  const r = a.getClientExtensionResults();
  if (!r.prf || !r.prf.results || !r.prf.results.first) throw new Error('noprf');
  return r.prf.results.first;
}
async function unlockFp() {
  const v = vault(), f = v.wrapFp;
  if (f.native) {
    const c = await PLUG.NativeBiometric.getSecureCredentials({ server: BIO, title: 'Veronica', subtitle: 'Identity check', negativeButtonText: 'Use PIN' });
    return openWithRaw(ub64(c.password));
  }
  const first = await fpSecret(ub64(f.cred), ub64(f.salt));
  await openWithRaw(await dec(await aesKey(new Uint8Array(first).slice(0, 32)), f.w));
}

/* ---------------- Supabase ---------------- */
let sb = null;
const makeClient = () => (sb = createClient(SB_URL, SB_KEY, { auth: { storage: store, storageKey: 'vsb', flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }));
const linkInUrl = /access_token=|error_description=/.test(location.hash);

/* ---------------- Start-up and identity check ---------------- */
const STATUS = [['Power core', 'online'], ['Grid map', 'online'], ['Wind and solar atlas', 'online'], ['DFFE watch', 'standing by'], ['Identity check', 'required']];
function boot() {
  $('name').innerHTML = [...'VERONICA'].map((c, i) => `<span style="animation-delay:${2.2 + i * 0.12}s">${c}</span>`).join('');
  $('status').innerHTML = STATUS.map(([a, s], i) => `<div style="animation-delay:${3.1 + i * 0.25}s"><span>${a}</span><b>${s}</b></div>`).join('');
}
$('enter').addEventListener('click', toLogin);
$('skip').addEventListener('click', toLogin);

let pin = '', pinMode = 'unlock', firstPin = '';
const FP = '<svg viewBox="0 0 24 24" fill="none" stroke="#7ff3ff" stroke-width="1.6" stroke-linecap="round"><path d="M6.5 7.5a7 7 0 0 1 11 0M4.5 11a8 8 0 0 1 1-2.5M19.5 11c.3 1.5.3 3 0 4.5M8 20c-1.2-2-1.8-4-1.5-6.5a5.5 5.5 0 0 1 11 0c.2 1.6 0 3-.4 4.5M10.5 21c-1-2-1.5-4.2-1-7a2.5 2.5 0 0 1 5 .3c.2 2-.3 4-1 5.7M12 14v2.5c0 1.5-.3 3-1 4.5"/></svg>';
function drawPad() {
  const fpOn = pinMode === 'unlock' && vault()?.wrapFp;
  $('pad').innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'fp', '0', 'del'].map((k) =>
    k === 'fp' ? `<button type="button" class="fp" data-k="fp" aria-label="Fingerprint"${fpOn ? '' : ' disabled'}>${fpOn ? FP : ''}</button>` :
    k === 'del' ? '<button type="button" data-k="del" aria-label="Delete" style="font-size:20px">&#9003;</button>' :
    `<button type="button" data-k="${k}">${k}</button>`).join('');
}
const pins = () => [...$('pins').children].forEach((d, i) => d.classList.toggle('on', i < pin.length));
const lockmsg = (t, cls) => { const m = $('lockmsg'); m.className = 'lockmsg' + (cls ? ' ' + cls : ''); m.textContent = t; };
function showPin(mode, msg) {
  pinMode = mode; pin = ''; pins(); drawPad();
  $('lockpin').hidden = false; $('lockmail').hidden = true;
  lockmsg(msg);
}
function showMail(msg, sub, btn = true) {
  $('lockpin').hidden = true; $('lockmail').hidden = false;
  $('mailmsg').textContent = msg; $('mailnote').textContent = sub || '';
  $('sendlink').hidden = !btn;
}
async function toLogin() {
  $('boot').classList.add('gone'); $('skip').style.display = 'none';
  const l = $('login'); l.classList.remove('gone'); l.setAttribute('aria-hidden', 'false');
  if (linkInUrl) {
    const err = new URLSearchParams(location.hash.slice(1)).get('error_description');
    const { data } = await sb.auth.getSession();
    history.replaceState(null, '', location.pathname);
    if (err || !data.session) { showMail('That sign-in link did not work.', (err ? err + '. ' : '') + 'Links work once and expire after one hour. Ask for a new one.'); return; }
    if (data.session.user.email !== ME) { await sb.auth.signOut(); showMail('Only Wanro can use Veronica.', ''); return; }
    showPin('new1', 'Signed in. Choose a 4 digit PIN');
    return;
  }
  const v = vault();
  if (v && v.wrapPin) { showPin('unlock', v.wrapFp ? 'Enter your PIN or use your fingerprint' : 'Enter your PIN'); if (v.wrapFp) setTimeout(tryFp, 400); }
  else showMail('This device is not signed in yet.', 'The link goes to wanro@eastener.co.za. Open the email on this device and tap the link.');
}
$('sendlink').addEventListener('click', async () => {
  const b = $('sendlink'); b.disabled = true;
  if (!sb) makeClient();
  const { error } = await sb.auth.signInWithOtp({ email: ME, options: { shouldCreateUser: false, emailRedirectTo: NATIVE ? APP_LINK : location.origin + location.pathname } });
  b.disabled = false;
  if (error) { showMail('The link could not be sent.', /rate|seconds|limit/i.test(error.message) ? 'Too many links asked for. Wait a few minutes, then try again.' : error.message); return; }
  play('signin');
  showMail('Link sent to wanro@eastener.co.za', 'Open the email "Your Magic Link" from Supabase Auth on this device and tap "Log In". It works once, within one hour.', false);
});
/* Android app: the email's Log In button opens Veronica directly with the sign-in inside the link. */
/* Widget buttons open Veronica with a link like za.co.eastener.veronica://go/npfs. The action waits until you are unlocked. */
let widgetGo = null, unlocked = false;
function runGo() {
  const w = widgetGo; widgetGo = null; if (!w) return;
  const at = (n) => pages.findIndex((p) => p.dataset.name.startsWith(n));
  if (w === 'map') goTo(at('Map'));
  else if (w === 'dash') goTo(at('Dash'));
  else if (w === 'npfs') $('qaHere').click();
}
async function nativeLink(url) {
  if (!url || !url.startsWith('za.co.eastener.veronica://')) return;
  if (url.startsWith('za.co.eastener.veronica://go/')) { widgetGo = url.split('/go/')[1].split(/[?#]/)[0]; if (unlocked) runGo(); return; }
  const q = new URLSearchParams((url.split('#')[1] || url.split('?')[1] || ''));
  $('boot').classList.add('gone'); $('skip').style.display = 'none';
  const l = $('login'); l.classList.remove('gone'); l.setAttribute('aria-hidden', 'false');
  if (q.get('error_description') || !q.get('access_token')) { showMail('That sign-in link did not work.', (q.get('error_description') || '') + '. Links work once and expire after one hour. Ask for a new one.'); return; }
  mem.clear(); dataKey = null;
  if (!sb) makeClient();
  const { data, error } = await sb.auth.setSession({ access_token: q.get('access_token'), refresh_token: q.get('refresh_token') });
  if (error || !data.session) { showMail('That sign-in link did not work.', error ? error.message : 'Ask for a new one.'); return; }
  if (data.session.user.email !== ME) { await sb.auth.signOut(); showMail('Only Wanro can use Veronica.', ''); return; }
  showPin('new1', 'Signed in. Choose a 4 digit PIN');
}
if (NATIVE && PLUG.App) {
  PLUG.App.addListener('appUrlOpen', (e) => nativeLink(e.url));
  PLUG.App.getLaunchUrl().then((r) => r && r.url && nativeLink(r.url)).catch(() => {});
}
async function tryFp() {
  const b = $('pad').querySelector('.fp'); if (!b || b.disabled) return;
  b.classList.add('scan'); lockmsg('Touch the fingerprint sensor');
  try { await unlockFp(); b.classList.remove('scan'); granted(); }
  catch (e) { b.classList.remove('scan'); lockmsg('Fingerprint not read. Use your PIN, or tap the fingerprint again.'); }
}
$('pad').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const k = b.dataset.k;
  if (k === 'fp') return tryFp();
  if (k === 'del') { pin = pin.slice(0, -1); pins(); return; }
  if (pin.length >= 4) return;
  pin += k; pins();
  if (pin.length < 4) return;
  if (pinMode === 'new1') { firstPin = pin; showPin('new2', 'Type the same PIN again'); return; }
  if (pinMode === 'new2') {
    if (pin !== firstPin) { showPin('new1', 'The two PINs differ. Choose a 4 digit PIN'); return; }
    await setupPin(pin); play('pinset');
    offerFp(); return;
  }
  lockmsg('Checking');
  if (await unlockPin(pin)) return granted();
  const t = vault().tries;
  if (t >= 5) { forget(true); showMail('Five wrong PINs. This device was signed out to keep your data safe.', 'Ask for a new sign-in link.'); return; }
  showPin('unlock', `Wrong PIN. ${5 - t} tries left`); lockmsg(`Wrong PIN. ${5 - t} tries left`, 'bad');
});
async function offerFp() {
  if (!(await fpAvailable())) return granted();
  $('lockpin').hidden = true; $('lockmail').hidden = false;
  $('mailmsg').textContent = 'PIN saved. Add your fingerprint too?';
  $('mailnote').innerHTML = '<span style="display:flex;gap:8px;justify-content:center"><button class="btn fill" id="fpyes" type="button">Add fingerprint</button><button class="btn" id="fpno" type="button">Not now</button></span>';
  $('sendlink').hidden = true;
  $('fpno').onclick = granted;
  $('fpyes').onclick = async () => {
    $('mailmsg').textContent = 'Follow the fingerprint prompt';
    try { await enrolFp(); play('fpset'); note('Fingerprint saved'); setTimeout(granted, 900); }
    catch (e) { $('mailmsg').textContent = e.message === 'noprf' ? 'This browser cannot use the fingerprint as a key. Your PIN works.' : 'Fingerprint not added. Your PIN works.'; setTimeout(granted, 2600); }
  };
}
/* Weak signal must never stop her or wipe the sign-in. Every network wait has a time limit,
   and when the network fails she carries on with what is stored on this phone. */
const withTO = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
async function granted() {
  lockmsg('Access granted.', 'ok');
  if (!sb) makeClient();
  let ses = null, netErr = !navigator.onLine;
  try {
    const { data, error } = await withTO(sb.auth.getSession(), 6000);
    ses = data && data.session;
    if (error && (error.name === 'AuthRetryableFetchError' || /fetch|network|timeout|load failed/i.test(error.message || ''))) netErr = true;
  } catch (e) { netErr = true; }
  if (!ses && !netErr) { forget(true); showMail('Your sign-in has expired.', 'Ask for a new sign-in link.'); return; }
  if (!ses) setTimeout(() => note("Weak signal. I'm working from what's stored on this phone.", 6000), 1200);
  setTimeout(() => { $('login').classList.add('gone'); $('login').setAttribute('aria-hidden', 'true'); goTo(0, true); unlocked = true; setTimeout(loadProjects, 1500); if (widgetGo) { startApp(); runGo(); } else { greet(); startApp(); } }, 700);
}
function forget(keepScreen) {
  localStorage.removeItem(VK); mem.clear(); dataKey = null;
  try { caches.delete('v-layers'); } catch (e) {}
  if (NATIVE) PLUG.NativeBiometric?.deleteCredentials({ server: BIO }).catch(() => {});
  if (!keepScreen) location.reload();
}
function lockNow() { mem.clear(); dataKey = null; location.reload(); }
$('lockbtn').addEventListener('click', lockNow);
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (dataKey && hiddenAt && Date.now() - hiddenAt > 10 * 60e3) lockNow();
});

/* ---------------- Pages (swipe left and right) ---------------- */
const pager = $('pager');
const pages = [...pager.querySelectorAll('.page')];
$('nav').innerHTML = '<button class="arr" type="button" id="prev" aria-label="Previous page">&#8249;</button>' +
  pages.map((p, i) => `<button class="pg dot" type="button" data-p="${i}" aria-label="${p.dataset.name}" title="${p.dataset.name}"></button>`).join('') +
  '<button class="arr" type="button" id="next" aria-label="Next page">&#8250;</button>';
let cur = 0;
const pageIdx = (name) => pages.findIndex((p) => p.dataset.name === name);
/* On the map every touch moves the map. To change page from the map, swipe from the thin glowing strip at the left or right edge. */
document.querySelectorAll('.edge').forEach((el) => {
  let x0 = null;
  el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; e.stopPropagation(); }, { passive: true });
  el.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });
  el.addEventListener('touchend', (e) => {
    if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; e.stopPropagation();
    if (Math.abs(dx) > 30) goTo(cur + (dx < 0 ? 1 : -1));
  });
});
let goingTo = 0; // 2.1.20: while a page change slides, the scroll watcher leaves the page number alone, so fast arrow clicks never lose a page
function goTo(i, instant) {
  goingTo = Date.now();
  cur = Math.max(0, Math.min(pages.length - 1, i));
  pager.scrollTo({ left: pages[cur].offsetLeft - pager.offsetLeft, behavior: instant ? 'auto' : 'smooth' });
  mark();
}
function mark() {
  $('nav').querySelectorAll('.pg').forEach((b, i) => b.setAttribute('aria-current', i === cur));
  document.querySelectorAll('.pcarr').forEach((b) => { b.disabled = b.dataset.dir === '1' ? cur >= pages.length - 1 : cur <= 0; });
  const n = pages[cur].dataset.name;
  $('pgname').textContent = `${pages[cur].dataset.title || n}  ·  ${cur + 1} of ${pages.length}`;
  if (n === 'Map' || pages[cur + 1]?.dataset.name === 'Map' && innerWidth >= 900) ensureMap();
  // On the map page every touch belongs to the map. Pages still change with the bottom bar (tap or swipe on it).
  pager.style.overflowX = ['Map', 'Resource', 'Suggestions'].includes(n) ? 'hidden' : '';
  if (n === 'Suggestions') ensureSug();
  // Pause the home page animations when it is off screen, so other pages scroll smoothly
  document.body.classList.toggle('offhome', n !== 'Veronica');
  document.querySelectorAll('#pHome svg').forEach((s) => { try { n === 'Veronica' ? s.unpauseAnimations() : s.pauseAnimations(); } catch (e) {} });
  if (n === 'Dashboard' && !dall && !dloc) { const c = lastCheck(); dashFor(c ? c.lat : -34.05, c ? c.lon : 24.91); }
  if (n === 'Resource') ensureRes();
  if (n === 'Health') runHealth();
}
pager.addEventListener('scroll', () => {
  clearTimeout(pager.t);
  if (Date.now() - goingTo < 900) return;
  pager.t = setTimeout(() => {
    const x = pager.scrollLeft; let best = 0, d = 1e9;
    pages.forEach((p, i) => { const dd = Math.abs(p.offsetLeft - pager.offsetLeft - x); if (dd < d) { d = dd; best = i; } });
    if (best !== cur) { cur = best; mark(); }
  }, 80);
});
$('nav').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'prev') goTo(cur - 1); else if (b.id === 'next') goTo(cur + 1); else goTo(+b.dataset.p);
});
let sx = null;
$('nav').addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
$('nav').addEventListener('touchend', (e) => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) goTo(cur + (dx < 0 ? 1 : -1)); sx = null; });
/* 2.1.18 PC: arrow keys and Page Up / Page Down always change page, also on the maps (the maps keep mouse drag and their + and - buttons).
   Caught first, so a map never takes the arrow keys. */
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input, textarea, select, [contenteditable="true"]') || !$('login').classList.contains('gone')) return;
  const d = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
  if (!d) return;
  e.preventDefault(); e.stopPropagation(); goTo(cur + d);
}, true);
/* 2.1.18 PC: clear page arrows on the left and right screen edges. Shown only with a mouse, so the phone stays as it is. */
['-1', '1'].forEach((d) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'pcarr ' + (d === '1' ? 'next' : 'prev'); b.dataset.dir = d;
  b.setAttribute('aria-label', d === '1' ? 'Next page' : 'Previous page'); b.innerHTML = d === '1' ? '&#8250;' : '&#8249;';
  ['pointerdown', 'mousedown', 'wheel', 'dblclick'].forEach((t) => b.addEventListener(t, (e) => e.stopPropagation()));
  b.addEventListener('click', (e) => { e.stopPropagation(); goTo(cur + +d); });
  b.disabled = d === '1' ? cur >= pages.length - 1 : cur <= 0;
  document.body.appendChild(b);
});
document.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) goTo(pageIdx(b.dataset.go)); });
const BRIEF = { Veronica: 'b_home', Map: 'b_map', Dashboard: 'b_dash', Projects: 'b_proj', Resource: 'b_map', Suggestions: 'b_map', Health: 'b_health' };
$('brief').addEventListener('click', () => play(BRIEF[pages[cur].dataset.name]));

/* ---------------- Home ---------------- */
const sastHour = () => +new Date().toLocaleString('en-ZA', { ...TZ, hour: '2-digit', hour12: false });
/* Her spoken update after the greeting: built every night on the office PC from her real duty log
   and data, recorded in her own voice, kept in private storage (report/). */
let REPORT = null;
async function loadReport() {
  if (REPORT) return REPORT;
  try {
    const r = await getFile('report/report.json', 'json', 0.1);
    const urls = [];
    for (const f of r.files) urls.push(URL.createObjectURL(new Blob([await getFile(f, 'buf', 30)], { type: 'audio/mpeg' })));
    REPORT = { text: r.text, urls };
  } catch (e) { REPORT = null; }
  return REPORT;
}
function greet(fromCore) {
  const h = sastHour(), key = h < 12 ? 'gm' : h < 18 ? 'ga' : 'ge';
  const day = new Date().toLocaleDateString('en-ZA', TZ);
  const first = localStorage.getItem('vGreet') !== day;
  if (!first && !fromCore) return;
  localStorage.setItem('vGreet', day);
  $('say').textContent = { gm: 'Good morning', ga: 'Good afternoon', ge: 'Good evening' }[key] + ", Sir. I'm online and ready to go.";
  const list = clips(key), t0 = Date.now();
  playList(list);
  loadReport().then((r) => {
    if (!r || queue !== list || stoppedAt > t0) return; // interrupted or something else is talking
    list.push(...r.urls);
    if (!curAudio) next(); // the greeting already finished: carry straight on
  });
}
$('core').addEventListener('click', resumeOrGreet);
function online() { const on = navigator.onLine; $('netdot').classList.toggle('off', !on); $('nettxt').textContent = on ? 'online' : 'offline'; }
addEventListener('online', online); addEventListener('offline', online); online();
$('today').textContent = new Date().toLocaleDateString('en-ZA', { ...TZ, weekday: 'short', day: 'numeric', month: 'short' });
function renderKpis() {
  const c = lastCheck();
  const k = c ? [[n1(c.wind[150]?.avg), 'Wind 150 m, m/s'], [n0(c.solar?.PVOUT), 'Solar kWh per kWp'], [c.rep?.dx_subs?.[0] ? n0(c.rep.dx_subs[0].km) : 'n/a', 'Grid km, Dx 66 kV+'], [c.rep?.dffe ? c.rep.dffe.count : 'n/a', 'DFFE apps 25 km']]
    : [['Tap', 'NPFS-CL for wind'], ['Tap', 'NPFS-CL for solar'], ['Tap', 'NPFS-CL for grid'], ['Tap', 'NPFS-CL for DFFE']];
  const hot = c && c.rep?.gcca && spare(c.rep.gcca) === 0 ? 2 : -1;
  $('kpis').innerHTML = k.map(([v, t], i) => `<div class="kpi${i === hot ? ' hot' : ''}"><b>${esc(v)}</b><span>${esc(t)}</span></div>`).join('');
  $('reply').textContent = c ? `Last check: ${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}, ${placeText(c.rep) || 'place unknown'}, ${new Date(c.at).toLocaleString('en-ZA', { ...TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.` : 'No study yet. Tap NPFS-CL for where you stand, or tap any spot on the map and then NPFS-MP.';
}
let deferredInstall = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; $('qaInstall').hidden = false; });
$('qaInstall').addEventListener('click', async () => { if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; $('qaInstall').hidden = true; });

/* ---------------- Private layer files (only Wanro's login can read them), cached on this device ---------------- */
async function getFile(name, kind = 'json', maxDays = 7) {
  const cache = await caches.open('v-layers'), key = new Request('https://veronica.local/layers/' + name + (name.startsWith('tiles/') ? '' : '?v=' + VERSION));
  const hit = await cache.match(key);
  const fresh = hit && Date.now() - +(hit.headers.get('x-at') || 0) < maxDays * 864e5;
  if (hit && (fresh || !navigator.onLine)) return kind === 'json' ? hit.json() : hit.arrayBuffer();
  try {
    const { data, error } = await withTO(sb.storage.from('layers').download(name), hit ? 8000 : 25000);
    if (error) throw error;
    const buf = await data.arrayBuffer();
    await cache.put(key, new Response(buf, { headers: { 'x-at': String(Date.now()) } }));
    return kind === 'json' ? JSON.parse(new TextDecoder().decode(buf)) : buf;
  } catch (e) {
    if (hit) return kind === 'json' ? hit.json() : hit.arrayBuffer();
    throw e;
  }
}

/* ---------------- Wind and solar from the stored atlas grids ---------------- */
const LAYERS_RG = ['wind100_avg', 'wind100_best', 'wind100_weakest', 'wind150_avg', 'wind150_best', 'wind150_weakest', 'wind200_avg', 'wind200_best', 'wind200_weakest', 'GHI', 'PVOUT', 'OPTA'];
function pack(get) {
  const o = { wind: {}, solar: {} };
  [100, 150, 200].forEach((h) => { const b = LAYERS_RG.indexOf(`wind${h}_avg`); o.wind[h] = { avg: get(b) / 100, best: get(b + 1) / 100, weakest: get(b + 2) / 100 }; });
  o.solar = { GHI: get(9), PVOUT: get(10), OPTA: get(11) };
  return o;
}
async function resourceAt(lat, lon) {
  const T = Math.floor(-lat), L = Math.floor(lon);
  try {
    const a = new Uint16Array(await getFile(`tiles/r_${T}_${L}.bin`, 'bin', 365));
    const r = Math.min(99, Math.floor((-T - lat) * 100 + 1e-9)), c = Math.min(99, Math.floor((lon - L) * 100 + 1e-9));
    const o = pack((i) => a[i * 10000 + r * 100 + c]); o.res = '1 km grid'; return o.wind[150].avg ? o : null;
  } catch (e) {
    const h = await getFile('resource_grid.json', 'json', 365), a = new Uint16Array(await getFile('resource_grid.bin', 'bin', 365));
    const r = Math.floor((h.north - lat) / h.step), c = Math.floor((lon - h.west) / h.step);
    if (r < 0 || c < 0 || r >= h.ny || c >= h.nx) return null;
    const o = pack((i) => a[i * h.nx * h.ny + r * h.nx + c]); o.res = '5 km offline grid'; return o.wind[150].avg ? o : null;
  }
}

/* ---------------- Map ---------------- */
let map = null, mapReady = null, provs = null, reeaById = new Map();
const LAY = [['tx', 'NTCSA', '#4fb4d1'], ['dx', 'Eskom', '#ffb547'], ['gcca', 'GCCA', '#3ddc84'], ['env', 'DFFE', '#b48cff'], ['prot', 'Parks', '#7bd389'], ['redz', 'REDZ', '#ff9adf'], ['mine', 'Mine', '#ffffff']];
const on = JSON.parse(localStorage.getItem('vLayers') || '{"tx":1,"dx":1,"gcca":0,"env":1,"prot":0,"redz":0}');
if (on.mine === undefined) on.mine = 1;
const GROUPS = { mine: ['mine-fill', 'mine-line', 'mine-pt', 'mine-lab'], tx: ['tx-lines', 'tx-subs', 'tx-lab', 'tx-linelab'], dx: ['dx-lines', 'dx-subs', 'dx-lab', 'dx-linelab'], gcca: ['gcca-fill', 'gcca-line', 'gcca-lab'], env: ['reea-fill', 'reea-pts'], prot: ['prot-fill', 'prot-line'], redz: ['redz-fill', 'redz-line', 'redz-lab'] };
const TECH = { 'Solar PV': '#ffd84d', Wind: '#b48cff', 'Wind and Solar PV': '#ff9adf', CSP: '#ff7a59', 'CSP and PV': '#ff7a59' };
/* All three maps share one button row, one Key and one set of grid layers, so they look and work the same. */
function drawLayerBtns() { const h = LAY.map(([k, t, c]) => `<button type="button" class="lay" data-l="${k}" style="--c:${c}" aria-pressed="${!!on[k]}">${t}</button>`).join(''); document.querySelectorAll('.gridlay').forEach((el) => (el.innerHTML = h)); drawLegend(); }
/* The colour key explains only the layers that are switched on. */
const sw = (c, kind = 'dot') => `<i class="sw ${kind}" style="--c:${c}"></i>`;
const KEY = {
  tx: ['NTCSA transmission (Tx)', [[sw('#4fb4d1', 'line thick'), '400 kV and higher'], [sw('#4fb4d1', 'line'), 'Below 400 kV'], [sw('#4fb4d1', 'line faint'), 'Planned, not built yet'], [sw('#4fb4d1', 'ring'), 'Tx substation']]],
  dx: ['Eskom distribution (Dx)', [[sw('#ffb547', 'line'), 'Dx line'], [sw('#ffb547', 'line faint'), 'Planned or not in service'], [sw('#ffb547', 'ring'), 'Dx substation (zoom in to see)']]],
  gcca: ['GCCA grid capacity, spare MW', [[sw('#3ddc84', 'box'), '100 MW or more spare'], [sw('#ffb547', 'box'), '1 to 99 MW spare'], [sw('#ff5a4e', 'box'), 'No spare capacity'], [sw('#5a6b75', 'box'), 'Not in the GCCA table']]],
  env: ['DFFE applications', [[sw('#b48cff'), 'Wind'], [sw('#ffd84d'), 'Solar PV'], [sw('#ff9adf'), 'Wind and solar'], [sw('#7fa3b0'), 'Other (CSP, hydro, biomass)'], [sw('#b48cff', 'ring'), 'Hollow: refused, lapsed or withdrawn'], [sw('#b48cff', 'box'), 'Shaded area: project footprint (zoom in)']]],
  prot: ['Parks: protected areas', [[sw('#7bd389', 'box'), 'National park, nature reserve or other protected area']]],
  redz: ['REDZ', [[sw('#ff9adf', 'line dash'), 'Renewable Energy Development Zone']]],
  mine: ['Mine: EastEner projects (private)', [[sw('#ffffff', 'box'), 'Project area'], [sw('#ffffff', 'line'), 'Planned line or route'], [sw('#ffffff'), 'Point: substation, turbine or feature']]],
};
function drawLegend() {
  const ks = LAY.map(([k]) => k).filter((k) => on[k]);
  const h = ks.length ? ks.map((k) => `<b>${KEY[k][0]}</b>` + KEY[k][1].map(([i, t]) => `<div>${i}${t}</div>`).join('')).join('') : '<div>Switch on a layer to see its colours.</div>';
  document.querySelectorAll('.legend').forEach((el) => (el.innerHTML = h));
}
document.querySelectorAll('.keybtn').forEach((k) => k.addEventListener('click', () => { const l = k.parentElement.querySelector('.legend'); l.hidden = !l.hidden; k.setAttribute('aria-expanded', String(!l.hidden)); }));
drawLayerBtns();
document.querySelectorAll('.gridlay').forEach((g) => g.addEventListener('click', (e) => {
  const b = e.target.closest('[data-l]'); if (!b) return;
  on[b.dataset.l] = on[b.dataset.l] ? 0 : 1; localStorage.setItem('vLayers', JSON.stringify(on)); drawLayerBtns(); applyVis();
}));
function applyVis() { [map, typeof rmap !== 'undefined' ? rmap : null, typeof smap !== 'undefined' ? smap : null].forEach((m) => { if (!m || !m.getLayer('tx-lines')) return; Object.entries(GROUPS).forEach(([k, ids]) => ids.forEach((id) => m.getLayer(id) && m.setLayoutProperty(id, 'visibility', on[k] ? 'visible' : 'none'))); }); }
/* Problems with the map are written to a small log that the Health page shows. */
function mapLog(t) {
  const l = JSON.parse(localStorage.getItem('vMapLog') || '[]');
  const msg = String(t).slice(0, 300), now = new Date().toLocaleTimeString('en-ZA', { ...TZ, hour: '2-digit', minute: '2-digit' });
  const m = l[0] && l[0].match(/^(\S+) (?:\((\d+)x\) )?(.*)$/);
  if (m && m[3] === msg) l[0] = now + ' (' + ((+m[2] || 1) + 1) + 'x) ' + msg; else l.unshift(now + ' ' + msg);
  localStorage.setItem('vMapLog', JSON.stringify(l.slice(0, 20)));
  try { dnote('LOG ' + msg); setTimeout(() => dflush(true), 50); } catch (e) {}
}
let lastHere = null, mapObserver = null;
/* Map diagnostics. While the map page is open, a short record of touches, drawing and stalls goes every 10 seconds to
   Wanro's private log (table diag, insert only). It holds no place names or figures, only what the map engine is doing. */
const D = { ev: {}, long: 0, longMax: 0, renders: 0, notes: [] };
function dnote(x) { D.notes.push(Math.round(performance.now() / 100) / 10 + ' ' + x); if (D.notes.length > 60) D.notes.shift(); }
function activeNames() { try { return (map.handlers || map._handlers)._handlers.filter((x) => x.handler.isActive()).map((x) => x.handlerName).join('+'); } catch (e) { return '?'; } }
['touchstart', 'touchmove', 'touchend', 'touchcancel', 'pointercancel'].forEach((t) => document.addEventListener(t, (e) => {
  D.ev[t] = (D.ev[t] || 0) + 1;
  if (t !== 'touchmove') dnote(t + (e.touches ? ' f' + e.touches.length : '') + (e.target.closest && e.target.closest('#mapbox') ? ' map' : ' off') + (map ? ' act:' + (activeNames() || '-') : ''));
}, { capture: true, passive: true }));
try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { D.long++; D.longMax = Math.max(D.longMax, Math.round(e.duration)); if (e.duration > 250) dnote('slow ' + Math.round(e.duration) + 'ms'); })).observe({ entryTypes: ['longtask'] }); } catch (e) {}
let dLast = 0;
async function dflush(force) {
  if (!sb || !unlocked || (!force && pages[cur]?.dataset.name !== 'Map')) return;
  if (!D.notes.length && !force) return;
  const snap = { ...D, ev: { ...D.ev }, notes: D.notes.slice(), z: map ? +map.getZoom().toFixed(2) : null, moving: map ? map.isMoving() : null, act: map ? activeNames() : null,
    sinceDraw: map ? Math.round(performance.now() - lastRender) : null, log: JSON.parse(localStorage.getItem('vMapLog') || '[]').slice(0, 5),
    dpr: devicePixelRatio, w: innerWidth, h: innerHeight, mem: navigator.deviceMemory || null, ua: navigator.userAgent.slice(0, 160) };
  D.ev = {}; D.long = 0; D.longMax = 0; D.renders = 0; D.notes = [];
  try { await sb.from('diag').insert({ v: VERSION, data: snap }); } catch (e) {}
}
setInterval(() => { if (map) dnote('tick z' + map.getZoom().toFixed(1) + (map.isMoving() ? ' moving' : '') + ' act:' + (activeNames() || '-') + ' draw-' + Math.round(performance.now() - lastRender) + 'ms'); }, 2000);
setInterval(() => dflush(false), 10000);
let lastRender = 0, rebuilding = false;
/* Throws the frozen map away and draws a fresh one on the same spot. */
let lastRebuild = 0;
function rebuildMap(why) {
  if (!map || rebuilding) return;
  // Never rebuild more than once every 10 seconds, so a fault can never turn into an endless loop.
  if (Date.now() - lastRebuild < 10000) { mapLog(why + ', rebuild skipped (one just happened)'); return; }
  rebuilding = true; lastRebuild = Date.now(); mapLog(why + ', map rebuilt');
  let v = null; try { v = { center: map.getCenter(), zoom: map.getZoom() }; } catch (e) {}
  const old = map; old._vGone = true; map = null; mapReady = null;
  // Removing the old map frees its graphics memory on purpose. That must not count as a fault.
  setTimeout(() => { try { old.remove(); } catch (x) {} rebuilding = false; ensureMap(v); }, 200);
}
/* The map says it is moving but has drawn nothing for a while: its drawing has stalled. */
function drawingStalled(ms) { try { return !!(map && map.isMoving() && performance.now() - lastRender > ms); } catch (e) { return false; } }
function gestureStuck() { try { const h = map && (map.handlers || map._handlers); return !!(h && h.isActive()); } catch (e) { return false; } }
function unstick(why) {
  if (!map) return;
  const h = map.handlers || map._handlers;
  let names = '', busy = false;
  try { names = h._handlers.filter((x) => x.handler.isActive()).map((x) => x.handlerName).join('+'); busy = !!h._updatingCamera; } catch (e) {}
  try {
    // Full reset of every gesture in the map engine, including the "busy moving the camera" flag
    // that stays on for good if anything goes wrong in the middle of a zoom.
    h._updatingCamera = false;
    h.stop(false);
    map.stop();
    ['touchZoomRotate', 'dragPan', 'doubleClickZoom', 'scrollZoom', 'boxZoom', 'keyboard', 'touchPitch'].forEach((k) => { const x = map[k]; if (x && x.isEnabled()) { x.disable(); x.enable(); } });
  } catch (e) { mapLog('reset failed: ' + e.message); }
  mapLog('touch reset (' + why + ') ' + (names || 'none') + (busy ? ' busy flag' : ''));
  // If the engine still thinks a gesture is running, start the map afresh on the same spot.
  setTimeout(() => { if (gestureStuck()) rebuildMap('reset did not clear it'); }, 300);
}
// Any error inside the app goes into the map log, so a freeze shows its cause on the Health page.
window.addEventListener('error', (e) => mapLog('error: ' + (e.message || '') + ' at ' + String(e.error?.stack || '').split('\n').slice(1, 4).map((x) => x.trim().replace(/https?:\/\/[^ )]*\//, '')).join(' < ')));
window.addEventListener('unhandledrejection', (e) => mapLog('error: ' + (e.reason?.message || e.reason || '')));
/* ---------------- 3D terrain and slope (2.1.20, Wanro 19 Dec 2026) ----------------
   Free AWS Open Data Terrain Tiles (Mapzen terrarium, mostly SRTM about 30 m in South Africa). No Google, no account, no card.
   Two fingers sliding up tilts into 3D, sliding down flattens it. A light hillshade shows ridges even when flat.
   The 3D ground is switched on only while the map is tilted, so the flat map costs the phone no more than before. */
const DEM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const DEM_ATTR = 'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles</a> (Mapzen, AWS Open Data: SRTM, GMTED2010, ETOPO1)';
function addTerrain(m) {
  try {
    m.addSource('dem', { type: 'raster-dem', tiles: [DEM_URL], encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: DEM_ATTR });
    m.addSource('dem-hs', { type: 'raster-dem', tiles: [DEM_URL], encoding: 'terrarium', tileSize: 256, maxzoom: 12, attribution: DEM_ATTR });
    const first = m.getStyle().layers.find((l) => l.type === 'symbol')?.id;
    m.addLayer({ id: 'hills', type: 'hillshade', source: 'dem-hs', paint: { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#000000', 'hillshade-highlight-color': '#4a7080', 'hillshade-accent-color': '#000000' } }, first);
  } catch (e) { mapLog('terrain: ' + e.message); return; }
  if (location.hostname === '127.0.0.1') (window.__vm = window.__vm || {})[m.getContainer().id] = m; // local test server only
  // 2.1.22: sky above the horizon when tilted far down, like Google Earth
  try { m.setSky({ 'sky-color': '#16324d', 'horizon-color': '#5d8fb8', 'fog-color': '#0b1620', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.5, 'fog-ground-blend': 0.6, 'atmosphere-blend': 0.8 }); } catch (e) { mapLog('sky: ' + e.message); }
  const sync = () => {
    try { const on = m.getPitch() > 2; if (on && !m.getTerrain()) m.setTerrain({ source: 'dem', exaggeration: 1.5 }); else if (!on && m.getTerrain()) m.setTerrain(null); } catch (e) { mapLog('terrain: ' + e.message); }
  };
  m.on('pitch', () => { if (m.getPitch() > 2 && !m.getTerrain()) sync(); });
  m.on('pitchend', sync);
  // 3D or 2D button on every device, under the compass on the right edge. The compass (top right) shows the heading
  // and a tap on it snaps back to north and flat.
  class Tilt {
    onAdd(mm) {
      const d = document.createElement('div'); d.className = 'maplibregl-ctrl maplibregl-ctrl-group tiltctl';
      d.innerHTML = '<button type="button" class="newx" aria-pressed="false" title="Flip between tilted 3D and flat 2D. Two fingers sliding up tilts, twisting turns, pinching zooms. On PC: right-drag or Ctrl and drag." aria-label="Flip between 3D and 2D">3D</button>';
      const b = d.firstChild;
      const show = () => { const on = mm.getPitch() > 2; b.textContent = on ? '2D' : '3D'; b.setAttribute('aria-pressed', String(on)); };
      b.addEventListener('click', () => mm.easeTo({ pitch: mm.getPitch() > 2 ? 0 : 70, duration: 800 }));
      mm.on('pitchend', show); mm.on('pitch', show);
      // Satellite photo (Esri World Imagery), under every Veronica layer. Wanro types his own free Esri key in once per device.
      const s = document.createElement('button'); s.type = 'button'; s.className = 'newx satbtn'; s.textContent = 'SAT';
      s.title = 'Satellite photo on or off'; s.setAttribute('aria-label', 'Satellite photo on or off'); s.setAttribute('aria-pressed', 'false');
      d.appendChild(s);
      const paint = () => s.setAttribute('aria-pressed', String(satOn(mm)));
      s.addEventListener('click', () => {
        if (!satKey()) {
          const k = (prompt('Satellite needs your free Esri key. Paste it here once. It is kept only on this device.') || '').trim();
          if (!k) return;
          localStorage.setItem('veronica.esriKey', k);
        }
        localStorage.setItem('veronica.sat', satOn(mm) ? '0' : '1');
        satApply(mm); paint();
      });
      mm.on('veronica-sat', paint);
      return d;
    }
    onRemove() {}
  }
  m.addControl(new Tilt(), 'top-right');
  satWatch(m);
  // Two fingers exactly like Google Earth, all at once in one movement:
  // slide up tilts towards the horizon, slide down flattens, twist turns the map, pinch zooms.
  try { m.touchZoomRotate.disable(); m.touchPitch.disable(); } catch (e) {}
  const c = m.getCanvasContainer();
  let g = null;
  const two = (ev) => {
    const r = c.getBoundingClientRect(), a = ev.touches[0], b = ev.touches[1];
    const ax = a.clientX - r.left, ay = a.clientY - r.top, bx = b.clientX - r.left, by = b.clientY - r.top;
    return { cx: (ax + bx) / 2, cy: (ay + by) / 2, d: Math.hypot(bx - ax, by - ay), ang: Math.atan2(by - ay, bx - ax) * 180 / Math.PI };
  };
  c.addEventListener('touchstart', (ev) => {
    if (ev.touches.length !== 2) { if (ev.touches.length > 2) g = null; return; }
    const s = two(ev); let around = null; try { around = m.unproject([s.cx, s.cy]); } catch (e) {}
    g = { s, z: m.getZoom(), b: m.getBearing(), p: m.getPitch(), around, zon: false, ron: false, pon: false, dz: 0, db: 0, dp: 0 };
    m.dragPan.disable();
  }, { capture: true, passive: true });
  c.addEventListener('touchmove', (ev) => {
    if (!g || ev.touches.length !== 2) return;
    ev.preventDefault();
    const n = two(ev);
    let da = n.ang - g.s.ang; while (da > 180) da -= 360; while (da < -180) da += 360;
    const dd = n.d - g.s.d, dy = g.s.cy - n.cy;
    // Small dead zones so a pure tilt does not wobble the heading, then each one follows the fingers freely.
    if (!g.ron && Math.abs(da) > 6) { g.ron = true; g.db = da; }
    if (!g.zon && Math.abs(dd) > 14) { g.zon = true; g.dz = Math.log2(n.d / g.s.d); }
    if (!g.pon && Math.abs(dy) > 10) { g.pon = true; g.dp = dy; }
    const cam = {
      zoom: g.zon ? g.z + Math.log2(n.d / g.s.d) - g.dz : g.z,
      bearing: g.ron ? g.b - (da - g.db) : g.b,
      pitch: g.pon ? Math.max(0, Math.min(85, g.p + (dy - g.dp) * 0.3)) : g.p,
      duration: 0
    };
    if (g.zon && g.around) cam.around = g.around;
    m.easeTo(cam);
  }, { capture: true, passive: false });
  const end = (ev) => { if (!g || ev.touches.length >= 2) return; g = null; m.dragPan.enable(); };
  c.addEventListener('touchend', end, { capture: true, passive: true });
  c.addEventListener('touchcancel', end, { capture: true, passive: true });
  if (!matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  // PC: right-drag or Ctrl and drag. Up and down tilts, left and right turns the map. Plain drag still moves the map.
  let y0 = null, p0 = 0, x0 = 0, b0 = 0;
  c.addEventListener('contextmenu', (e) => e.preventDefault());
  c.addEventListener('mousedown', (e) => {
    if (!(e.button === 2 || (e.button === 0 && e.ctrlKey))) return;
    y0 = e.clientY; x0 = e.clientX; p0 = m.getPitch(); b0 = m.getBearing(); m.dragPan.disable(); e.preventDefault(); e.stopPropagation();
  }, true);
  window.addEventListener('mousemove', (e) => { if (y0 !== null) m.jumpTo({ pitch: Math.max(0, Math.min(85, p0 + (y0 - e.clientY) * 0.35)), bearing: b0 + (e.clientX - x0) * 0.4 }); });
  window.addEventListener('mouseup', () => { if (y0 === null) return; y0 = null; m.dragPan.enable(); });
}
/* Satellite photo (2.1.23). Esri World Imagery with Wanro's own free ArcGIS Location Platform key (no card).
   The key is kept only in this device's storage, never in the public code. Drawn under the hillshade and all Veronica layers. */
const SAT_ATTR = 'Powered by <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a>. Imagery: Esri, Maxar, Earthstar Geographics, and the GIS User Community';
function satKey() { return localStorage.getItem('veronica.esriKey') || ''; }
function satOn(m) { try { return !!m.getLayer('sat') && m.getLayoutProperty('sat', 'visibility') !== 'none'; } catch (e) { return false; } }
function satApply(m) {
  const want = localStorage.getItem('veronica.sat') === '1' && !!satKey();
  try {
    if (want && !m.getSource('sat')) {
      m.addSource('sat', { type: 'raster', tileSize: 256, maxzoom: 19, attribution: SAT_ATTR,
        tiles: ['https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=' + encodeURIComponent(satKey())] });
      const before = m.getLayer('hills') ? 'hills' : m.getStyle().layers.find((l) => l.type === 'symbol')?.id;
      m.addLayer({ id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-fade-duration': 0 } }, before);
    }
    if (m.getLayer('sat')) m.setLayoutProperty('sat', 'visibility', want ? 'visible' : 'none');
    if (m.getLayer('hills')) m.setPaintProperty('hills', 'hillshade-exaggeration', want ? 0.12 : 0.35);
  } catch (e) { mapLog('satellite: ' + e.message); }
  m.fire('veronica-sat');
}
let satWarned = 0, satChecking = false;
// Esri answers a bad or expired key with a normal page that holds an error message instead of a photo,
// so on any satellite tile error one test tile is fetched and read to see if the key itself was refused.
async function satCheckKey() {
  if (satChecking || Date.now() - satWarned < 15000 || !satKey()) return;
  satChecking = true;
  try {
    const r = await fetch('https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/0/0/0?token=' + encodeURIComponent(satKey()), { cache: 'no-store' });
    const ct = r.headers.get('content-type') || '';
    let bad = r.status === 401 || r.status === 403;
    if (!bad && ct.includes('json')) { const j = await r.json().catch(() => ({})); bad = [401, 403, 498, 499].includes(j?.error?.code); mapLog('satellite key check: ' + (j?.error?.message || ct)); }
    if (bad) {
      satWarned = Date.now();
      localStorage.removeItem('veronica.esriKey'); localStorage.setItem('veronica.sat', '0');
      [map, rmap, smap].forEach((x) => { if (x && x.getStyle) { try { if (x.getLayer('sat')) x.removeLayer('sat'); if (x.getSource('sat')) x.removeSource('sat'); } catch (e) {} satApply(x); } });
      note('Esri did not accept the satellite key. Tap SAT to paste it again.', 6000);
    }
  } catch (e) { mapLog('satellite key check failed: ' + e.message); }
  satChecking = false;
}
function satWatch(m) {
  m.on('error', (e) => {
    if (e.sourceId !== 'sat') return;
    mapLog('satellite tile error ' + (e.error?.status || e.error?.message || ''));
    satCheckKey();
  });
  satApply(m);
}/* Height, slope and the way the ground faces at a point: read straight from the elevation tiles at zoom 12
   (cells of about 33 m in South Africa), the 3 by 3 cells around the point, Horn's method. A desktop estimate, not a survey. */
const demTiles = new Map();
function demTile(z, x, y) {
  const k = z + '/' + x + '/' + y;
  if (!demTiles.has(k)) {
    if (demTiles.size > 40) demTiles.delete(demTiles.keys().next().value);
    demTiles.set(k, fetch(DEM_URL.replace('{z}', z).replace('{x}', x).replace('{y}', y))
      .then((r) => { if (!r.ok) throw new Error('terrain tile ' + r.status); return r.blob(); })
      .then((b) => createImageBitmap(b))
      .then((bm) => { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0); return g.getImageData(0, 0, 256, 256).data; })
      .catch((e) => { demTiles.delete(k); throw e; }));
  }
  return demTiles.get(k);
}
async function elevPx(z, gx, gy) {
  const x = Math.floor(gx / 256), y = Math.floor(gy / 256), d = await demTile(z, x, y), i = ((gy - y * 256) * 256 + (gx - x * 256)) * 4;
  return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768;
}
async function terrainAt(lat, lon, z = 12) {
  const n = 2 ** z * 256, s = Math.sin((lat * Math.PI) / 180);
  const gx = Math.floor(((lon + 180) / 360) * n), gy = Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n);
  const [a, b, c, d, e, f, g, h, i] = await Promise.all([-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => elevPx(z, gx + dx, gy + dy))));
  const px = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / n; // metres per cell
  const dzdx = (c + 2 * f + i - (a + 2 * d + g)) / (8 * px); // rise to the east
  const dzdy = (g + 2 * h + i - (a + 2 * b + c)) / (8 * px); // rise to the south
  const slope = 100 * Math.hypot(dzdx, dzdy);
  const aspect = ((Math.atan2(-dzdx, dzdy) * 180) / Math.PI + 360) % 360; // the downhill way: the way the slope faces
  if (e < -500 || e > 4000) throw new Error('no height data');
  return { h: e, slope, aspect };
}
const faceName = (deg) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(deg / 45) % 8];
function terrHTML(t, inCard) {
  if (!t) return '<span class="note">No height data here</span>';
  const k = t.slope > 10 ? 'r' : t.slope >= 5 ? 'a' : 'g';
  return `${inCard ? '' : '<span class="newtag">NEW</span>'}Height <b>${n0(t.h)}</b> m above sea level. Slope <b class="sl ${k}">${n1(t.slope)}%</b>${t.slope < 0.5 ? ', flat' : `, faces ${faceName(t.aspect)}`}${inCard ? ' <i>Desktop estimate, not a survey. Terrain Tiles, about 30 m</i>' : '<br><span class="src">Desktop estimate, not a survey. Terrain Tiles on AWS, about 30 m</span>'}`;
}
async function terrLine(el, lat, lon) {
  el.querySelector('.terr')?.remove();
  const d = document.createElement('div'); d.className = 'terr'; d.innerHTML = '<span class="note">Height and slope: checking</span>';
  const b = el.querySelector('.npfs'); if (b) el.insertBefore(d, b); else el.appendChild(d);
  const t = await terrainAt(lat, lon).catch(() => null);
  if (d.isConnected) d.innerHTML = terrHTML(t);
}
function ensureMap(view) {
  if (mapReady) return mapReady;
  mapReady = new Promise((resolve) => {
    map = new maplibregl.Map({ container: 'map', style: 'https://tiles.openfreemap.org/styles/dark', center: view?.center || [24.6, -29.2], zoom: view?.zoom ?? 4.3,
      attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, maxPitch: 85, fadeDuration: 0,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2), maxTileCacheSize: 200 });
    map.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }), 'top-right');
    map.on('load', async () => { readableNames(map); addTerrain(map); try { await addData(); } catch (e) { mapLog('layers: ' + e.message); } resolve(map); });
    map.on('click', (e) => onMapClick(e));
    map.on('moveend', provTag);
    map.on('error', (e) => mapLog('map: ' + (e.error?.message || 'unknown')));
    // Phones sometimes drop the map's graphics memory. Rebuild the map where it was instead of leaving it frozen.
    const me = map; map.getCanvas().addEventListener('webglcontextlost', (ev) => { if (me._vGone || me !== map) return; ev.preventDefault(); rebuildMap('graphics memory lost'); });
    map.on('render', () => { lastRender = performance.now(); D.renders++; });
    map.on('movestart', () => dnote('movestart')); map.on('moveend', () => dnote('moveend z' + map.getZoom().toFixed(1)));
    map.on('resize', () => dnote('resize')); map.on('webglcontextrestored', () => dnote('gl restored'));
    dnote('map created');
    if (!mapObserver) {
      mapObserver = new ResizeObserver(() => map && map.resize()); mapObserver.observe($('mapbox'));
      // Android sometimes swallows the "finger lifted" signal. The map then thinks a pinch never ended and ignores
      // every new touch. When a new touch starts while the map still believes an old gesture is running, clear it.
    }
  });
  return mapReady;
}
async function addData(m = map) {
  const main = m === map;
  if (main) $('maploading').hidden = false;
  const names = ['projects', 'provinces', 'gcca_zones', 'redz', 'protected_areas', 'reea_areas', 'reea_points', 'grid_lines', 'grid_subs'];
  const got = {};
  await Promise.all(names.map(async (n) => { try { got[n] = await getFile(n + '.geojson'); } catch (e) { got[n] = { type: 'FeatureCollection', features: [] }; note('Could not load ' + n + '. ' + (navigator.onLine ? '' : 'No signal.')); } }));
  if (main || !provs) provs = got.provinces;
  if (main || !reeaById.size) got.reea_points.features.forEach((f) => reeaById.set(f.properties.id, f));
  Object.entries(got).forEach(([n, d]) => m.addSource(n, { type: 'geojson', data: d }));
  const tl = (id, type, source, paint, extra = {}) => m.addLayer({ id, type, source, paint, ...extra });
  const zoomW = (a, b) => ['interpolate', ['linear'], ['zoom'], 4, a, 10, b];
  tl('prov-line', 'line', 'provinces', { 'line-color': '#3a7690', 'line-width': 1, 'line-dasharray': [3, 2] });
  tl('gcca-fill', 'fill', 'gcca_zones', { 'fill-color': ['case', ['==', ['get', 'spare_mw'], null], '#5a6b75', ['<=', ['get', 'spare_mw'], 0], '#ff5a4e', ['<', ['get', 'spare_mw'], 100], '#ffb547', '#3ddc84'], 'fill-opacity': 0.16 });
  tl('gcca-line', 'line', 'gcca_zones', { 'line-color': '#3ddc84', 'line-opacity': 0.35, 'line-width': 0.8 });
  tl('redz-fill', 'fill', 'redz', { 'fill-color': '#ff9adf', 'fill-opacity': 0.1 });
  tl('redz-line', 'line', 'redz', { 'line-color': '#ff9adf', 'line-width': 1.5, 'line-dasharray': [2, 2] });
  tl('prot-fill', 'fill', 'protected_areas', { 'fill-color': '#7bd389', 'fill-opacity': 0.18 });
  tl('prot-line', 'line', 'protected_areas', { 'line-color': '#7bd389', 'line-width': 0.8, 'line-opacity': 0.6 });
  tl('reea-fill', 'fill', 'reea_areas', { 'fill-color': ['match', ['get', 'technology'], 'Wind', '#b48cff', 'Solar PV', '#ffd84d', '#ff9adf'], 'fill-opacity': 0.22, 'fill-outline-color': '#b48cff' }, { minzoom: 8 });
  tl('dx-lines', 'line', 'grid_lines', { 'line-color': '#ffb547', 'line-width': zoomW(0.6, 2), 'line-opacity': ['case', ['==', ['get', 'status'], 'commissioned'], 0.9, 0.45] }, { filter: ['==', ['get', 'network'], 'Dx'] });
  tl('tx-lines', 'line', 'grid_lines', { 'line-color': '#4fb4d1', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, ['case', ['>=', ['get', 'kv'], 400], 1.6, 1], 10, ['case', ['>=', ['get', 'kv'], 400], 4, 2.5]], 'line-opacity': ['case', ['==', ['get', 'status'], 'commissioned'], 1, 0.45] }, { filter: ['==', ['get', 'network'], 'Tx'] });
  tl('reea-pts', 'circle', 'reea_points', { 'circle-radius': zoomW(2.5, 6), 'circle-color': ['match', ['get', 'status'], ['Approved', 'In process'], ['match', ['get', 'technology'], 'Wind', '#b48cff', 'Solar PV', '#ffd84d', 'Wind and Solar PV', '#ff9adf', '#7fa3b0'], 'rgba(0,0,0,0)'], 'circle-stroke-color': ['match', ['get', 'technology'], 'Wind', '#b48cff', 'Solar PV', '#ffd84d', '#7fa3b0'], 'circle-stroke-width': 1 });
  tl('dx-subs', 'circle', 'grid_subs', { 'circle-radius': zoomW(1.5, 5), 'circle-color': '#04070c', 'circle-stroke-color': '#ffb547', 'circle-stroke-width': 1.5 }, { filter: ['==', ['get', 'network'], 'Dx'], minzoom: 6 });
  tl('tx-subs', 'circle', 'grid_subs', { 'circle-radius': zoomW(3, 7), 'circle-color': '#04070c', 'circle-stroke-color': '#4fb4d1', 'circle-stroke-width': 2 }, { filter: ['all', ['==', ['get', 'network'], 'Tx'], ['!=', ['get', 'kind'], 'Generation Power Station']] });
  // Same rule as every map: crisp black outline, and labels grow as you zoom in
  const txt = { 'text-color': '#cfe9ef', 'text-halo-color': '#000000', 'text-halo-width': 2.2, 'text-halo-blur': 0 };
  const zs = (s) => ['interpolate', ['linear'], ['zoom'], 6, s, 9, s + 2, 12, s + 4, 15, s + 6];
  const font = ['Noto Sans Regular'];
  tl('tx-lab', 'symbol', 'grid_subs', { ...txt, 'text-color': '#8fd3e6' }, { filter: ['==', ['get', 'network'], 'Tx'], minzoom: 7, layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': zs(12), 'text-offset': [0.8, 0], 'text-anchor': 'left' } });
  tl('dx-lab', 'symbol', 'grid_subs', { ...txt, 'text-color': '#ffd28a' }, { filter: ['==', ['get', 'network'], 'Dx'], minzoom: 9.5, layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': zs(11.5), 'text-offset': [0.8, 0], 'text-anchor': 'left' } });
  const lineLab = { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': font, 'text-size': zs(12), 'symbol-spacing': 350, 'text-max-angle': 60, 'text-keep-upright': true, 'text-offset': [0, -0.8] };
  tl('tx-linelab', 'symbol', 'grid_lines', { ...txt, 'text-color': '#8fd3e6' }, { filter: ['==', ['get', 'network'], 'Tx'], minzoom: 7, layout: lineLab });
  tl('dx-linelab', 'symbol', 'grid_lines', { ...txt, 'text-color': '#ffd28a' }, { filter: ['all', ['==', ['get', 'network'], 'Dx'], ['!=', ['get', 'name'], 'Unnamed line']], minzoom: 9.5, layout: lineLab });
  tl('gcca-lab', 'symbol', 'gcca_zones', { ...txt, 'text-color': '#9fe8bd' }, { minzoom: 6, layout: { 'text-field': ['concat', ['get', 'substation'], '\n', ['case', ['==', ['get', 'spare_mw'], null], 'no GCCA row', ['concat', ['to-string', ['get', 'spare_mw']], ' MW spare']]], 'text-font': font, 'text-size': zs(12) } });
  tl('redz-lab', 'symbol', 'redz', { ...txt, 'text-color': '#ffc2ec' }, { layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': zs(12) } });
  // EastEner's own projects, in white, on top of everything else. Private to Wanro's login.
  const poly = ['==', ['geometry-type'], 'Polygon'];
  tl('mine-fill', 'fill', 'projects', { 'fill-color': '#ffffff', 'fill-opacity': 0.12 }, { filter: poly });
  tl('mine-line', 'line', 'projects', { 'line-color': '#ffffff', 'line-width': zoomW(1.2, 2.5), 'line-opacity': 0.9 }, { filter: ['!=', ['geometry-type'], 'Point'] });
  tl('mine-pt', 'circle', 'projects', { 'circle-radius': zoomW(2.5, 5), 'circle-color': '#ffffff', 'circle-stroke-color': '#04070c', 'circle-stroke-width': 1 }, { filter: ['==', ['geometry-type'], 'Point'], minzoom: 7 });
  tl('mine-lab', 'symbol', 'projects', { ...txt, 'text-color': '#ffffff' }, { filter: poly, minzoom: 6, layout: { 'text-field': ['step', ['zoom'], ['get', 'project'], 11, ['get', 'part']], 'text-font': font, 'text-size': zs(13), 'text-optional': true } });
  m.addSource('here', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  tl('here-fill', 'fill', 'here', { 'fill-color': '#29d6f0', 'fill-opacity': 0.08 }, { filter: ['==', ['geometry-type'], 'Polygon'] });
  tl('here-line', 'line', 'here', { 'line-color': '#7ff3ff', 'line-width': 1.5, 'line-dasharray': [3, 2] }, { filter: ['==', ['geometry-type'], 'Polygon'] });
  tl('here-pt', 'circle', 'here', { 'circle-radius': 6, 'circle-color': '#7ff3ff', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 }, { filter: ['==', ['geometry-type'], 'Point'] });
  applyVis();
  // Pointer cursor on a PC only. On the phone these hover checks ran a feature search on every touch, which can crash the map engine.
  if (!NATIVE) ['reea-pts', 'tx-subs', 'dx-subs', 'tx-lines', 'dx-lines', 'reea-fill', 'gcca-fill', 'prot-fill', 'redz-fill'].forEach((id) => {
    m.on('mouseenter', id, () => (m.getCanvas().style.cursor = 'pointer')); m.on('mouseleave', id, () => (m.getCanvas().style.cursor = ''));
  });
  if (main) $('maploading').hidden = true;
  if (lastHere) m.getSource('here').setData({ type: 'FeatureCollection', features: [circle(lastHere[0], lastHere[1], 10), { type: 'Feature', geometry: { type: 'Point', coordinates: [lastHere[1], lastHere[0]] }, properties: {} }] });
  if (main) provTag();
}
function inRing(pt, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; }
function provinceAt(lon, lat) {
  if (!provs) return '';
  // Province outlines come in several shapes (one polygon, many polygons, or a mixed collection). Read them all safely.
  const polysOf = (g) => !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : g.type === 'GeometryCollection' ? (g.geometries || []).flatMap(polysOf) : [];
  for (const f of provs.features || []) { try { if (polysOf(f.geometry).some((p) => p && p[0] && inRing([lon, lat], p[0]))) return f.properties.name; } catch (e) {} }
  return '';
}
function provTag() { try { if (!map) return; const c = map.getCenter(); $('provtag').textContent = map.getZoom() > 5 ? provinceAt(c.lng, c.lat) : ''; } catch (e) {} }
const pop = $('pop');
function showPop(title, html, actions, el = pop) {
  el.innerHTML = `<button type="button" class="x" aria-label="Close">&times;</button><b>${esc(title)}</b><div style="white-space:pre-line">${html}</div>${actions || ''}`;
  el.style.display = 'block';
}
pop.addEventListener('click', (e) => {
  if (e.target.closest('.x')) pop.style.display = 'none';
  const ck = e.target.closest('[data-check]'); if (ck) { pop.style.display = 'none'; const [la, lo] = ck.dataset.check.split(',').map(Number); check(la, lo, 'Checked spot'); }
});
const checkBtn = (lat, lon) => `<button type="button" class="btn sm npfs" data-check="${lat},${lon}" title="New project feasibility study, map point">NPFS-MP<small class="sub">Feasibility study of this map point</small></button>`;
function onMapClick(e, m = map, el = pop, fallback = true) {
  const ids = ['reea-pts', 'tx-subs', 'dx-subs', 'tx-lines', 'dx-lines', 'reea-fill', 'redz-fill', 'prot-fill', 'gcca-fill'].filter((id) => m.getLayer(id) && m.getLayoutProperty(id, 'visibility') !== 'none');
  const box = [[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]];
  let fs = [];
  try { fs = m.queryRenderedFeatures(box, { layers: ids }); } catch (err) { mapLog('tap search failed: ' + err.message); }
  const lat = +e.lngLat.lat.toFixed(5), lon = +e.lngLat.lng.toFixed(5);
  // 2.1.20: every card also gets height, slope and which way the ground faces
  const popT = (t, h, a, e2) => { showPop(t, h, a, e2); terrLine(e2, lat, lon); };
  const byL = (l) => fs.find((f) => f.layer.id === l);
  let f;
  if ((f = byL('reea-pts') || byL('reea-fill'))) {
    const p = reeaById.get(f.properties.id)?.properties || f.properties;
    return popT(shortTitle(p.title || 'DFFE application'), `Applicant: ${esc(p.applicant || 'not stated')}\n${esc(p.technology || 'Technology not stated')}, ${p.mw ? n0(p.mw) + ' MW' : 'capacity not stated'}, ${esc(p.status || '')}\n${esc(p.local_mun || '')}${p.province ? ', ' + esc(p.province) : ''}\nDFFE reference ${esc(p.dffe_ref || '')}\n<span class="src">DFFE REEA 2025 Q3</span>`, checkBtn(lat, lon), el);
  }
  if ((f = byL('tx-subs') || byL('dx-subs'))) { const p = f.properties; return popT(p.name || 'Substation', `${p.network === 'Tx' ? 'NTCSA transmission' : 'Eskom distribution'}, ${p.kv ? n0(p.kv) + ' kV' : 'voltage not stated'}\n${esc(p.kind || '')}, ${esc(p.status || '')}\n<span class="src">Eskom grid file (private), vintage unknown</span>`, checkBtn(lat, lon), el); }
  if ((f = byL('tx-lines') || byL('dx-lines'))) { const p = f.properties; return popT(p.name || 'Line', `${p.network === 'Tx' ? 'NTCSA transmission' : 'Eskom distribution'}, ${p.kv ? n0(p.kv) + ' kV' : 'voltage not stated'}, ${esc(p.status || '')}\n<span class="src">Eskom grid file (private), vintage unknown</span>`, checkBtn(lat, lon), el); }
  if ((f = byL('redz-fill'))) return popT('REDZ: ' + f.properties.name, `Renewable Energy Development Zone, phase ${f.properties.phase}`, checkBtn(lat, lon), el);
  if ((f = byL('prot-fill'))) return popT(f.properties.name || 'Protected area', esc(f.properties.site_type || ''), checkBtn(lat, lon), el);
  if ((f = byL('gcca-fill'))) { const p = f.properties; return popT('GCCA zone: ' + p.substation, gccaText(p), checkBtn(lat, lon), el); }
  if (fallback) popT(`${lat.toFixed(5)}, ${lon.toFixed(5)}`, esc(provinceAt(lon, lat) || ''), checkBtn(lat, lon), el);
  return false;
}
function gccaText(p) {
  if (p.spare_mw == null || p.spare_mw === 'null') return 'No capacity row in the GCCA 2025 table for this zone.';
  const q = p.pressure != null && p.pressure !== 'null' ? `\nQueue: ${n0(p.queue_mw)} MW of approved DFFE projects, ${(+p.pressure).toFixed(1)} times the spare capacity. Realistic share for a new project: about ${n0(+p.spare_mw / (1 + Math.max(0, +p.pressure)))} MW` : '';
  const rw = p.rows && p.rows !== 'null' ? `\nThis zone has several rows: ${esc(p.rows)}. The figure above is the best one` : '';
  return `Spare: ${n0(p.spare_mw)} MW (lowest of the four limits)${rw}\nSubstation ${n0(p.sub_mw)} MW, substation area ${n0(p.subarea_mw)} MW, local area ${n0(p.local_mw)} MW, supply area ${n0(p.supply_mw)} MW${q}\n<span class="src">NTCSA GCCA 2025, 31 October 2025. Queue from DFFE REEA 2025 Q3, amendments and grid line applications left out</span>`;
}
function shortTitle(t) {
  t = String(t).replace(/\s+/g, ' ').trim().replace(/\.$/, '');
  t = t.replace(/^(the )?(proposed )?(establishment|development|construction) of (the |a |an )?/i, '').replace(/^(the )?proposed /i, '');
  t = t.charAt(0).toUpperCase() + t.slice(1);
  const m = t.search(/(\s(within|near|on a site|on the farm|on farm|on portion|on the remainder|located|situated|in the|at|\()|,|\s-)/i);
  if (m >= 12) t = t.slice(0, m);
  if (t.length > 60) t = t.slice(0, 60).replace(/\s\S*$/, '') + '...';
  return t.replace(/[ ,.-]+$/, '');
}
function circle(lat, lon, km) {
  const pts = []; for (let i = 0; i <= 64; i++) { const a = (i / 64) * 2 * Math.PI; pts.push([lon + (km / (111.32 * Math.cos((lat * Math.PI) / 180))) * Math.sin(a), lat + (km / 111.32) * Math.cos(a)]); }
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [pts] }, properties: {} };
}
async function showHere(lat, lon) {
  lastHere = [lat, lon];
  await ensureMap();
  map.getSource('here').setData({ type: 'FeatureCollection', features: [circle(lat, lon, 10), { type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: {} }] });
  map.resize();
  map.fitBounds([[lon - 0.25, lat - 0.2], [lon + 0.25, lat + 0.2]], { padding: 20, duration: 900 });
}

/* ---------------- Site check card ---------------- */
let card = null, hgt = +(localStorage.getItem('vHgt') || 150);
// Binding capacity is the lowest of all four NTCSA limits, including the substation area limit.
const spare = (g) => (g && g.substation_limit_mw != null ? Math.min(+g.substation_limit_mw || 0, +g.substation_area_limit_mw || 0, +g.local_area_limit_mw || 0, +g.supply_area_limit_mw || 0) : null);
const placeText = (r) => r?.place ? [r.place.local_mun, r.place.district, r.place.province].filter(Boolean).join(', ') : '';
function lastCheck() { try { return JSON.parse(store.getItem('v_last') || 'null'); } catch (e) { return null; } }
async function hereNow() {
  goTo(pageIdx('Map'));
  play('locating'); $('vsay').textContent = 'Getting your location';
  if (!navigator.geolocation) { play('nogps'); $('vsay').textContent = 'This device gives no location.'; return; }
  navigator.geolocation.getCurrentPosition(
    (p) => check(+p.coords.latitude.toFixed(5), +p.coords.longitude.toFixed(5), 'Site where I stand', Math.round(p.coords.accuracy)),
    () => { play('nogps'); $('vsay').textContent = "I can't get your location. Check that location is on for this app."; },
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
}
document.querySelectorAll('.here.npfs').forEach((b) => b.addEventListener('click', hereNow));
$('qaHere').addEventListener('click', hereNow);
async function check(lat, lon, title, acc) {
  goTo(pageIdx('Map'));
  if (title !== 'Site where I stand') play('checking');
  card = { lat, lon, title, acc, at: Date.now(), wind: null, solar: null, rep: null, loading: true };
  renderCard(); showHere(lat, lon);
  const res = await resourceAt(lat, lon).catch(() => null);
  if (res) { card.wind = res.wind; card.solar = res.solar; card.res = res.res; }
  card.queue = await queueAt(lat, lon).catch(() => null);
  card.terr = await terrainAt(lat, lon).catch(() => null);
  renderCard();
  if (navigator.onLine) {
    const { data, error } = await sb.rpc('site_report', { lat, lon, radius_km: 25 });
    if (!error) card.rep = data; else card.err = error.message;
  } else { card.err = 'offline'; play('offline'); }
  card.loading = false; renderCard();
  if (card.rep) { store.setItem('v_last', JSON.stringify(card)); renderKpis(); dashFor(card.lat, card.lon); play('ready'); }
  $('vsay').textContent = '';
}
function tlEnv(r) {
  const out = [];
  const pa = r.protected || [];
  const inside = pa.filter((x) => +x.km === 0), near = pa.filter((x) => +x.km > 0 && +x.km <= 5);
  out.push(inside.length ? ['r', `Inside ${inside.map((x) => x.name + ' (' + (x.site_type || '') + ')').join(', ')}`] : near.length ? ['a', `Protected area ${n1(near[0].km)} km away: ${near[0].name}`] : pa.length ? ['g', `Nearest protected area ${n1(pa[0].km)} km: ${pa[0].name}`] : ['g', 'No protected area within 10 km']);
  out.push(r.redz?.length ? ['g', `Inside REDZ: ${r.redz.map((z) => z.name).join(', ')}`] : ['a', 'Not inside a REDZ (full environmental process applies)']);
  const d = r.dffe || {};
  out.push([d.count > 10 ? 'a' : 'g', `${d.count || 0} DFFE applications within 25 km, ${n0(d.approved_mw)} MW approved`]);
  return out;
}
function renderCard() {
  const c = card; if (!c) return;
  const w = c.wind?.[hgt], s = c.solar, r = c.rep;
  const g = r?.gcca, sp = spare(g);
  const gl = sp == null ? 'a' : sp <= 0 ? 'r' : sp < 100 ? 'a' : 'g';
  const loading = '<span class="note">checking</span>';
  $('sheet').innerHTML = `
    <div class="sh-top"><b>${esc(c.title)}</b><span class="sh-btns"><button type="button" class="x" id="shmin" aria-label="Shrink card">&#8964;</button><button type="button" class="x" id="shx" aria-label="Close">&times;</button></span></div>
    <div class="sh-body">
    <div class="sh-gps">${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}${c.acc ? ` <span class="src">GPS within ${n0(c.acc)} m</span>` : ''}</div>
    <div class="sh-big">${r ? esc(placeText(r)) : c.loading ? loading : ''}</div>
    <div class="sh-big"><span class="src">Farm name and number: the cadastre lookup comes in the next build step</span></div>
    <div class="sh-row"><span>Wind, 10 km circle</span><span class="hg">${[100, 150, 200].map((v) => `<button type="button" data-h="${v}" aria-pressed="${v === hgt}">${v} m</button>`).join('')}</span></div>
    <div class="sh-big">${w ? `<b>${n1(w.avg)}</b> m/s average, best ${n1(w.best)}, weakest ${n1(w.weakest)} <i>Global Wind Atlas 4, ${esc(c.res)}</i>` : c.loading ? loading : '<span class="note">No wind figure here (outside South Africa or no data)</span>'}</div>
    <div class="sh-row"><span>Solar</span></div>
    <div class="sh-big">${s && s.GHI ? `<b>${n0(s.GHI)}</b> kWh/m² a year, ${n0(s.PVOUT)} kWh per kWp, tilt ${n0(s.OPTA)}° <i>Global Solar Atlas, 2019 data. PVGIS check comes later</i>` : c.loading ? loading : '<span class="note">No solar figure here</span>'}</div>
    <div class="sh-row"><span><span class="newtag">NEW</span>Ground</span></div>
    <div class="sh-big">${c.terr ? terrHTML(c.terr, true) : c.loading ? loading : '<span class="note">No height data here</span>'}</div>
    <div class="sh-row"><span>Grid</span></div>
    <div class="sh-big">${r ? `
      <span class="tl ${gl}"></span>${g ? `GCCA zone ${esc(g.zone)}: <b>${n0(sp)}</b> MW spare <i>GCCA 2025</i>` : 'Outside the GCCA zones'}<br>${(r?.gcca_rows || []).length > 1 ? `Rows in this zone: ${r.gcca_rows.map((x) => `${esc(x.name)} ${esc(x.transformation || '')} kV ${n0(x.binding_mw)} MW`).join(', ')}<br>` : ''}${c.queue && c.queue.pressure != null ? `Queue: ${n0(c.queue.queue_mw)} MW approved DFFE projects, <b>${(+c.queue.pressure).toFixed(1)}x</b> the spare <i>REEA 2025 Q3</i><br>` : ''}
      ${r.tx_subs?.[0] ? `Tx ${esc(r.tx_subs[0].name)}, ${n0(r.tx_subs[0].kv)} kV: ${n1(r.tx_subs[0].km)} km ${compass(r.tx_subs[0].deg)}<br>` : ''}
      ${r.dx_subs?.[0] ? `Dx ${esc(r.dx_subs[0].name)}, ${n0(r.dx_subs[0].kv)} kV: ${n1(r.dx_subs[0].km)} km ${compass(r.dx_subs[0].deg)}<br>` : ''}
      ${r.lines?.[0] ? `Line ${esc(r.lines[0].name)}: ${n1(r.lines[0].km)} km` : ''} <i>Eskom grid file, private</i>`
      : c.loading ? loading : `<span class="note">${c.err === 'offline' ? 'Needs signal' : 'Could not reach the database. ' + esc(c.err || '')}</span>`}</div>
    <div class="sh-row"><span>Environmental screening</span></div>
    <div class="sh-big">${r ? tlEnv(r).map(([k, t]) => `<div><span class="tl ${k}"></span>${esc(t)}</div>`).join('') + '<i>DFFE SAPAD and SACAD 2025 Q3, REDZ, REEA 2025 Q3. A first screen only, not the DFFE screening tool report.</i>' : c.loading ? loading : '<span class="note">Needs signal</span>'}</div>
    <div class="sh-row"><span>Share this</span></div>
    <div class="share"><button type="button" id="shnative">Share to any app</button><a id="shwa" target="_blank" rel="noopener">WhatsApp</a><a id="shmail" target="_blank" rel="noopener">Email</a><button type="button" id="shcopy">Copy</button></div>
    <i class="src">Shared text leaves out the private Eskom grid details.</i>
    </div>`;
  const t = shareText(); $('shwa').href = 'https://wa.me/?text=' + encodeURIComponent(t);
  $('shmail').href = `mailto:?subject=${encodeURIComponent('Veronica site check')}&body=${encodeURIComponent(t)}`;
  $('sheet').classList.add('open');
}
function shareText() {
  const c = card, w = c.wind?.[hgt], s = c.solar, r = c.rep, g = r?.gcca;
  return [`Site check (Veronica)`, `GPS: ${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}`, r ? `Place: ${placeText(r)}` : '', `Map: https://maps.google.com/?q=${c.lat.toFixed(5)},${c.lon.toFixed(5)}`,
    w ? `Wind at ${hgt} m, 10 km circle: ${n1(w.avg)} m/s average, best ${n1(w.best)}, weakest ${n1(w.weakest)} (Global Wind Atlas 4, DTU)` : '',
    s && s.GHI ? `Solar: ${n0(s.GHI)} kWh/m2 a year, ${n0(s.PVOUT)} kWh per kWp, tilt ${n0(s.OPTA)} degrees (Global Solar Atlas)` : '',
    c.terr ? `Ground: ${n0(c.terr.h)} m above sea level, slope ${n1(c.terr.slope)} percent${c.terr.slope < 0.5 ? ', flat' : ', faces ' + faceName(c.terr.aspect)} (desktop estimate, not a survey)` : '',
    g ? `Grid capacity (NTCSA GCCA 2025): ${g.zone} zone, ${n0(spare(g))} MW spare` : '',
    r?.dffe ? `DFFE applications within 25 km: ${r.dffe.count}` : ''].filter(Boolean).join('\n');
}
$('sheet').addEventListener('click', (e) => {
  if (e.target.id === 'shx') { $('sheet').classList.remove('open'); map?.getSource('here')?.setData({ type: 'FeatureCollection', features: [] }); }
  if (e.target.id === 'shmin' || e.target.closest('.sh-top b')) $('sheet').classList.toggle('min');
  const hb = e.target.closest('[data-h]'); if (hb) { hgt = +hb.dataset.h; localStorage.setItem('vHgt', hgt); renderCard(); }
  if (e.target.id === 'shcopy' || e.target.id === 'shnative') {
    const txt = shareText();
    const copy = () => navigator.clipboard.writeText(txt).then(() => note('Copied. Paste it into WhatsApp, SMS or email.'), () => note('Copy was blocked.'));
    if (e.target.id === 'shnative' && navigator.share) navigator.share({ title: 'Veronica site check', text: txt }).catch(() => {}); else copy();
  }
});

/* ---------------- Dashboard ---------------- */
/* Whole country, every project, in layers from EIA application down to operational (Wanro, 16 Dec 2026).
   DFFE REEA gives the EIA and EA stages. The programme register (pipeline.json) gives award, build and operational.
   Note: operational covers only the programme projects in the register, not every plant ever built. */
const DGRP = [['Wind', '#b48cff'], ['Solar', '#ffd84d'], ['Battery', '#3ddc84'], ['Wind and solar', '#ff9adf'], ['Other', '#7fa3b0']];
// 2.1.19: plain stage names and what each one means (Wanro, 17 Dec 2026). [number, button, heading, meaning, short button for the phone]
const STG = [
  [1, 'EIA', 'Applied, EIA in process', 'EIA: an environmental study is lodged with DFFE and not decided yet. The earliest stage.', 'EIA'],
  [2, 'EA', 'Approved, EA granted', 'EA: DFFE granted environmental approval. No bid win or power buyer yet.', 'EA'],
  [3, 'Awarded', 'Awarded, not built yet', 'Awarded: won a government bid round or signed a private power buyer. Not funded or built yet.', 'Award'],
  [4, 'Construction', 'Under construction', 'Construction: funding is closed and the plant is being built now.', 'Constr.'],
  [5, 'Operational', 'Operational', 'Operational: built and producing power.', 'Running'],
  [6, 'Stopped', 'Stopped', 'Stopped: refused, withdrawn, approval lapsed, or the bid award fell away.', 'Stopped']];
const STG_ALL = 'All stages. Tap a stage to see what it means. Nearest first, tap a project to see it on the map.';
/* Programme names in plain words */
function progText(p) {
  const s = String(p || '').trim(), bw = (s.match(/BW\s?([\d.]+)/i) || [])[1];
  if (/^REIPPPP/i.test(s)) return `Government renewables round${bw ? ' ' + bw : ''}`;
  if (/^BESIPPPP/i.test(s)) return `Government battery round${bw ? ' ' + bw : ''}`;
  if (/^RMIPPPP/i.test(s)) return 'Government emergency power round';
  if (/^(GAS|Gas IPP|GIPPPP)/i.test(s)) return 'Government gas round';
  if (/wheeling/i.test(s)) return 'Private, sells power to a business over the grid';
  if (/^Private/i.test(s)) return 'Private project';
  if (/^Eskom/i.test(s)) return 'Eskom';
  return s;
}
function statusText(s) {
  return ({ 'COD': 'operating', 'Partial COD': 'partly operating', 'Preferred bidder': 'won its bid', 'Bid submitted': 'bid submitted', 'Development': 'in development',
    'Commercial close': 'contracts signed', 'Financial close': 'funded, being built', 'Construction': 'being built', 'Not closed': 'award fell away', 'UNVERIFIED': 'status not confirmed' })[s] || s;
}
let dloc = null, dall = null, dsel = store.getItem('v_dgrp') || 'All', dstg = +(store.getItem('v_dstg') || 0);
const stageOf = (s) => (s === 'In process' ? 1 : s === 'Approved' ? 2 : 6);
function kmDeg(la1, lo1, la2, lo2) {
  const r = Math.PI / 180, y = Math.sin((lo2 - lo1) * r) * Math.cos(la2 * r), x = Math.cos(la1 * r) * Math.sin(la2 * r) - Math.sin(la1 * r) * Math.cos(la2 * r) * Math.cos((lo2 - lo1) * r);
  const a = Math.sin(((la2 - la1) * r) / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(((lo2 - lo1) * r) / 2) ** 2;
  return [Math.round(12742 * Math.asin(Math.sqrt(a))), (Math.atan2(y, x) / r + 360) % 360];
}
async function dashFor(lat, lon) {
  dloc = { lat, lon };
  $('dloc').textContent = `${lat.toFixed(4)}, ${lon.toFixed(4)}, all of South Africa. Loading`;
  let [{ data: r, error }, all, pipe, ops] = await Promise.all([sb.rpc('site_report', { lat, lon, radius_km: 1 }), sb.rpc('dffe_all', { lat, lon }), getFile('pipeline.json', 'json', 1).catch(() => []), getFile('operational.json', 'json', 1).catch(() => [])]);
  // 2.1.19: every plant already operating in South Africa (bid rounds 1 to 4, Eskom and the rest), unless the register already has it
  const nk = (s) => String(s).toLowerCase().replace(/\(.*?\)|\b(wind|solar|pv|farm|energy|facility|project|wef|sef|park|power|plant|the)\b|[^a-z0-9]/g, '');
  const have = new Set((pipe || []).map((p) => nk(p.title)));
  pipe = (pipe || []).concat((ops || []).filter((o) => !have.has(nk(o.title))));
  if (error || all.error) { $('dloc').textContent = 'Could not reach the database. ' + (error || all.error).message; return; }
  dall = (all.data || []).map((p) => ({ ...p, stage: stageOf(p.status), src: 'dffe' }))
    .concat((pipe || []).map((p, i) => { const [km, deg] = p.lat == null ? [null, 0] : kmDeg(lat, lon, p.lat, p.lon); return { ...p, id: 'p' + i, km, deg, src: 'prog' }; }));
  const g = r.gcca, sp = spare(g);
  $('dloc').textContent = `${lat.toFixed(4)}, ${lon.toFixed(4)}, ${placeText(r)}. Every project in South Africa, by stage, nearest first`;
  $('dk').dataset.g = `<div><b class="${sp === 0 ? 'full' : ''}">${g ? (sp === 0 ? 'Full' : n0(sp)) : 'n/a'}</b><span>${g ? 'MW spare, ' + esc(g.zone) : 'Outside GCCA zones'}</span></div>`;
  drawDash();
}
const ladder = (n) => `<span class="lad" title="${STG[n - 1][2]}">${n === 6 ? '<i class="x"></i>' : [1, 2, 3, 4, 5].map((k) => `<i class="${k <= n ? 'f' : ''}"></i>`).join('')}<em>${STG[n - 1][1]}</em></span>`;
function drawDash() {
  if (!dall) return;
  const T = dsel === 'All' ? dall : dall.filter((p) => p.grp === dsel);
  const cnt = {}; dall.forEach((p) => { cnt[p.grp] = (cnt[p.grp] || 0) + 1; });
  const sc = {}; T.forEach((p) => { sc[p.stage] = (sc[p.stage] || 0) + 1; });
  $('dchips').innerHTML = `<button type="button" data-g="All" aria-pressed="${dsel === 'All'}">All ${dall.length}</button>` + DGRP.filter(([k]) => cnt[k]).map(([k, c]) => `<button type="button" data-g="${k}" style="--c:${c}" aria-pressed="${dsel === k}"><i></i>${k === 'Wind and solar' ? 'Hybrid' : k} ${cnt[k]}</button>`).join('');
  $('dstage').innerHTML = `<button type="button" data-s="0" aria-pressed="${dstg === 0}">All<br>${T.length}</button>` + STG.map(([n, k, , , sh]) => `<button type="button" data-s="${n}" aria-pressed="${dstg === n}"><span class="lg">${k}</span><span class="sh">${sh}</span><br>${sc[n] || 0}</button>`).join('');
  $('dhint').textContent = dstg ? STG[dstg - 1][3] : STG_ALL;
  $('sbar').innerHTML = DGRP.filter(([k]) => cnt[k]).map(([k, c]) => `<i style="width:${(100 * cnt[k]) / dall.length}%;background:${c}"></i>`).join('');
  const L = dstg ? T.filter((p) => p.stage === dstg) : T;
  const mw = L.reduce((a, p) => a + (p.stage >= 2 && p.stage <= 5 ? +p.mw || 0 : 0), 0);
  $('dk').innerHTML = ($('dk').dataset.g || '') + `<div><b>${n0(L.length)}</b><span>Projects in this view</span></div><div><b>${n0(mw)}</b><span>MW approved or further</span></div><div><b>${n0(L.filter((p) => p.stage === 1).length)}</b><span>Still in EIA</span></div>`;
  const col = Object.fromEntries(DGRP);
  const row = (p) => `<button type="button" ${p.src === 'prog' ? `data-pi="${p.id}"` : `data-ri="${p.id}"`} data-ll="${p.lat},${p.lon}" style="--c:${col[p.grp]}"><b>${esc(p.src === 'prog' ? p.title : shortTitle(p.title))}</b><em>${p.km == null ? 'place<br>unknown' : n0(p.km) + ' km ' + compass(p.deg)}</em><span>${ladder(p.stage)}${esc(p.technology || 'Technology not stated')}, ${p.mw ? n0(p.mw) + ' MW' : 'MW not stated'}, ${esc(p.src === 'prog' ? progText(p.programme) + ', ' + statusText(p.status) + (p.cod && p.stage === 5 ? ' since ' + p.cod : '') : p.status)}</span></button>`;
  const order = (A) => A.sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9)).map(row).join('');
  const html = (dstg ? [STG[dstg - 1]] : STG).map(([n, , name]) => { const S = L.filter((p) => p.stage === n); return S.length ? `<h4 class="stg">${n === 6 ? '' : n + '. '}${name}<small>${S.length}</small></h4>` + order(S) : ''; }).join('');
  const nr = $('near'); nr.innerHTML = html || '<p class="note">No projects in this group.</p>'; nr.scrollTop = 0;
}
$('dchips').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (!b) return; dsel = b.dataset.g; store.setItem('v_dgrp', dsel); drawDash(); });
$('dstage').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (!b) return; dstg = +b.dataset.s; store.setItem('v_dstg', dstg); drawDash(); });
$('near').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-ri],[data-pi]'); if (!b) return;
  const pp = b.dataset.pi ? dall.find((x) => x.id === b.dataset.pi) : null;
  if (pp && pp.lat == null) return note(pp.title + ': the register gives no place for it yet');
  const [la, lo] = b.dataset.ll.split(',').map(Number);
  on.env = 1; drawLayerBtns(); goTo(pageIdx('Map'));
  await ensureMap(); applyVis(); map.resize();
  map.flyTo({ center: [lo, la], zoom: 11 });
  if (pp) return showPop(pp.title, `${esc(pp.programme)}, ${esc(pp.technology)}, ${pp.mw ? n0(pp.mw) + ' MW' : 'MW not stated'}\nStage: ${STG[pp.stage - 1][2]} (${esc(pp.status)})\n${esc(pp.note || '')}\nDeveloper: ${esc(pp.developer || 'not stated')}\nPlaced ${esc(pp.where)}\n<span class="src">Programme register, October to December 2026</span>`, checkBtn(la, lo));
  const p = reeaById.get(+b.dataset.ri)?.properties;
  if (p) showPop(shortTitle(p.title), `Applicant: ${esc(p.applicant || 'not stated')}\n${esc(p.technology || '')}, ${p.mw ? n0(p.mw) + ' MW' : 'capacity not stated'}, ${esc(p.status)}\nDFFE reference ${esc(p.dffe_ref)}`, checkBtn(la, lo));
});

/* ---------------- Health ---------------- */
const SOURCES = [
  ['Eskom grid (NTCSA and Distribution lines and substations)', 'Private file received, dated 25 June 2025. True vintage unknown. Never shared.'],
  ['Grid capacity', 'NTCSA GCCA 2025, update of 31 October 2025'],
  ['DFFE applications', 'DFFE REEA 2025 Q3'],
  ['Protected areas', 'DFFE SAPAD and SACAD 2025 Q3'],
  ['REDZ', 'DFFE REDZ phase 1 (2018) and phase 2 (2021)'],
  ['Boundaries', 'Municipal Demarcation Board 2018'],
  ['Wind', 'Data obtained from the Global Wind Atlas version 4.0, a free, web-based application developed, owned and operated by the Technical University of Denmark (DTU), released in partnership with the World Bank Group, using data provided by Vortex, with funding from ESMAP. globalwindatlas.info. CC BY 4.0'],
  ['Solar', 'Global Solar Atlas 2.0, a free, web-based application developed and operated by Solargis on behalf of the World Bank Group, funded by ESMAP. globalsolaratlas.info. CC BY 4.0. Country data 2019.'],
  ['Base map', 'OpenFreeMap, OpenMapTiles, OpenStreetMap contributors'],
];
let healthBusy = false;
async function runHealth() {
  if (healthBusy || !sb) return; healthBusy = true;
  const rows = [];
  const row = (ok, t, s) => rows.push(`<div class="hrow"><span class="tl ${ok}"></span><b>${esc(t)}</b><span>${esc(s)}</span></div>`);
  const draw = () => ($('hlist').innerHTML = rows.join(''));
  const { data: ses } = await sb.auth.getSession();
  row(ses.session ? 'g' : 'r', 'Signed in', ses.session ? ses.session.user.email : 'Not signed in');
  const v = vault(); row('g', 'Unlock', v?.wrapFp ? 'PIN and fingerprint' : 'PIN only. Add fingerprint below.');
  row(navigator.onLine ? 'g' : 'a', 'Signal', navigator.onLine ? 'Online' : 'Offline. Wind and solar still work for areas already opened.');
  draw();
  const t0 = performance.now();
  const { error } = navigator.onLine ? await sb.rpc('site_report', { lat: -34.05, lon: 24.91, radius_km: 1 }) : { error: { message: 'offline' } };
  row(error ? 'r' : 'g', 'Database', error ? error.message : `Answered in ${n0(performance.now() - t0)} milliseconds`);
  try {
    const cache = await caches.open('v-layers'), keys = await cache.keys();
    const tiles = keys.filter((k) => k.url.includes('/tiles/')).length;
    row(keys.length ? 'g' : 'a', 'Data on this device', `${keys.length - tiles} map layers and ${tiles} wind and solar tiles stored`);
  } catch (e) { row('a', 'Data on this device', 'Storage not available'); }
  const ml = JSON.parse(localStorage.getItem('vMapLog') || '[]');
  row(ml.length ? 'a' : 'g', 'Map problems', ml.length ? ml.join('. ') : 'None recorded');
  row('g', 'App version', VERSION + (navigator.serviceWorker?.controller ? ', works offline' : ''));
  SOURCES.forEach(([a, b]) => row('g', a, b));
  draw(); healthBusy = false;
  if (!v?.wrapFp && await fpAvailable()) $('hlist').insertAdjacentHTML('afterbegin', '<button type="button" class="btn sm" id="hfp">Add fingerprint</button>');
}
$('hrun').addEventListener('click', runHealth);
$('hlist').addEventListener('click', async (e) => {
  if (e.target.id !== 'hfp') return;
  try { await enrolFp(); play('fpset'); note('Fingerprint saved'); runHealth(); }
  catch (x) { note(x.message === 'noprf' ? 'This browser cannot use the fingerprint as a key. The PIN stays.' : 'Fingerprint not added.', 5000); }
});
$('hreload').addEventListener('click', async () => { await caches.delete('v-layers'); note('Map data cleared. Reloading.'); setTimeout(() => location.reload(), 900); });
// No sign-out button: too easy to hit by accident. A lost phone is signed out from the server side instead.

/* ---------------- Start ---------------- */
function startApp() { startHome().catch(() => {}); renderKpis(); const c = lastCheck(); if (c) dashFor(c.lat, c.lon); checkUpdate(); }
/* While a finger is on the map, the page swipe stays still so pinch and pan go to the map only. */
/* Tells you when a newer install file is on the download page. */
async function checkUpdate() {
  if (!NATIVE || !navigator.onLine) return;
  try {
    const t = (await (await fetch('https://fibracoptyltd.github.io/veronica-app/download/version.txt', { cache: 'no-store' })).text()).trim().split(' ')[0];
    const n = (v) => v.split('.').map(Number).reduce((a, x) => a * 1000 + x, 0);
    if (t && n(t) > n(VERSION)) $('reply').insertAdjacentHTML('afterend', `<a class="upd" href="https://fibracoptyltd.github.io/veronica-app/download/" target="_blank" rel="noopener">Update available: version ${esc(t)}. Tap to download</a>`);
  } catch (e) {}
}
if (!NATIVE && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if (linkInUrl) makeClient();
boot();
if (linkInUrl) setTimeout(toLogin, 300);

/* Projects page: Wanro's EastEner projects from his own KMZs (private file). Tap one and the map flies to it. */
let PROJ = [];
async function loadProjects() {
  if (!sb || !unlocked) return;
  try { PROJ = await getFile('projects.json', 'json', 1); } catch (e) { return; }
  if (!provs) try { provs = await getFile('provinces.geojson'); } catch (e) {}
  PROJ.sort((a, b) => a.name.localeCompare(b.name));
  $('eplist').innerHTML = PROJ.map((x, i) => `<button type="button" class="ep" data-i="${i}"><b>${x.name}</b><span>${x.who ? x.who + ', ' : ''}${provinceAt((x.bbox[0] + x.bbox[2]) / 2, (x.bbox[1] + x.bbox[3]) / 2) || 'outside South Africa'}</span><small>${x.parts} shape${x.parts === 1 ? '' : 's'}</small></button>`).join('');
  $('eplcount').textContent = PROJ.length + ' projects';
}
$('eplist').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-i]'); if (!b) return;
  const x = PROJ[+b.dataset.i]; goTo(pageIdx('Map'));
  const m = await ensureMap(); if (!on.mine) { on.mine = 1; localStorage.setItem('vLayers', JSON.stringify(on)); drawLayerBtns(); applyVis(); }
  setTimeout(() => m.fitBounds([[x.bbox[0], x.bbox[1]], [x.bbox[2], x.bbox[3]]], { padding: 40, maxZoom: 13, duration: 1200 }), 350);
});

/* ---------------- Resource map: where the sun and the wind are best ----------------
   Coloured from the Global Solar Atlas and Global Wind Atlas grid already stored for the site card (5 km cells). */
const RAMP = {
  solar: { unit: 'kWh per kWp a year', stops: [[1500, '#1b2a6b'], [1650, '#1f8a9c'], [1750, '#7fd36b'], [1850, '#ffd84d'], [1930, '#ff8c1a'], [2000, '#d7191c']] },
  wind: { unit: 'm/s average', stops: [[4.5, '#1b2a6b'], [5.5, '#1f8a9c'], [6.5, '#7fd36b'], [7.5, '#ffd84d'], [8.5, '#ff8c1a'], [9.5, '#d7191c']] },
};
let rmap = null, rReady = null, rGrid = null;
const rSet = JSON.parse(localStorage.getItem('vRes') || '{"k":"solar","h":150}');
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function rampAt(stops, v) {
  if (v <= stops[0][0]) return hex(stops[0][1]);
  for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) { const [a, ca] = stops[i - 1], [b, cb] = stops[i], t = (v - a) / (b - a), x = hex(ca), y = hex(cb); return x.map((q, j) => Math.round(q + (y[j] - q) * t)); }
  return hex(stops[stops.length - 1][1]);
}
const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
function resImage() {
  const { h, a } = rGrid, li = rSet.k === 'solar' ? LAYERS_RG.indexOf('PVOUT') : LAYERS_RG.indexOf(`wind${rSet.h}_avg`), sc = rSet.k === 'solar' ? 1 : 0.01;
  const stops = RAMP[rSet.k].stops, W = h.nx, H = h.ny * 2, N = h.north, S = h.north - h.ny * h.step;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d'), img = cx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    // Rows are placed by Web Mercator so the colours sit exactly under the right places on the map.
    const m = mercY(N) + ((mercY(S) - mercY(N)) * (y + 0.5)) / H, lat = (Math.atan(Math.exp(m)) * 360) / Math.PI - 90;
    const r = Math.min(h.ny - 1, Math.max(0, Math.floor((N - lat) / h.step)));
    for (let x = 0; x < W; x++) {
      const v = a[li * h.nx * h.ny + r * h.nx + x], o = (y * W + x) * 4;
      if (!v) { img.data[o + 3] = 0; continue; }
      const c = rampAt(stops, v * sc); img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
    }
  }
  cx.putImageData(img, 0, 0); return cv.toDataURL();
}
function drawRes() {
  document.querySelectorAll('#rkind .rk').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === rSet.k)));
  $('hubs').hidden = rSet.k !== 'wind';
  document.querySelectorAll('#hubs button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.h === rSet.h)));
  const R = RAMP[rSet.k], fmt = (v) => (rSet.k === 'solar' ? n0(v) : v.toFixed(1));
  $('rbar').innerHTML = `<b>${rSet.k === 'solar' ? 'Solar yield' : 'Wind at ' + rSet.h + ' m'}</b><i style="background:linear-gradient(90deg,${R.stops.map((s) => s[1]).join(',')})"></i><span><em>${fmt(R.stops[0][0])}</em><em>${fmt(R.stops[R.stops.length - 1][0])}</em></span><small>${R.unit}</small>`;
  if (rmap && rGrid && rmap.getSource('res')) rmap.getSource('res').updateImage({ url: resImage(), coordinates: resCorners() });
}
const resCorners = () => { const h = rGrid.h, E = h.west + h.nx * h.step, S = h.north - h.ny * h.step; return [[h.west, h.north], [E, h.north], [E, S], [h.west, S]]; };
/* Every map: the base map's own names in white with a crisp black outline, towns bigger, so they read over any colour or dot. */
function readableNames(m) {
  for (const l of m.getStyle().layers) {
    if (l.type !== 'symbol' || !l['source-layer']) continue;
    try {
      m.setPaintProperty(l.id, 'text-color', l['source-layer'] === 'place' ? '#ffffff' : '#d9e6ec'); m.setPaintProperty(l.id, 'text-halo-color', '#000000');
      m.setPaintProperty(l.id, 'text-halo-width', 2.2); m.setPaintProperty(l.id, 'text-halo-blur', 0);
      if (l['source-layer'] === 'place') m.setLayoutProperty(l.id, 'text-size', ['interpolate', ['linear'], ['zoom'], 4, 12, 7, 14, 10, 16, 13, 18]);
    } catch (_) {}
  }
}
function ensureRes() {
  if (rReady) return rReady;
  drawRes();
  rReady = new Promise((resolve) => {
    rmap = new maplibregl.Map({ container: 'rmap', style: 'https://tiles.openfreemap.org/styles/dark', bounds: [[16.4, -34.9], [32.9, -22.1]], fitBoundsOptions: { padding: 8 }, attributionControl: { compact: true },
      dragRotate: false, pitchWithRotate: false, maxPitch: 85, fadeDuration: 0, pixelRatio: Math.min(window.devicePixelRatio || 1, 2), maxTileCacheSize: 100 });
    rmap.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }), 'top-right');
    rmap.on('error', (e) => mapLog('resource map: ' + (e.error?.message || 'unknown')));
    new ResizeObserver(() => rmap && rmap.resize()).observe($('rbox'));
    rmap.on('load', async () => {
      addTerrain(rmap);
      rmap.resize(); rmap.fitBounds([[16.4, -34.9], [32.9, -22.1]], { padding: 8, duration: 0 });
      try {
        const h = await getFile('resource_grid.json', 'json', 365), a = new Uint16Array(await getFile('resource_grid.bin', 'bin', 365)); rGrid = { h, a };
        const firstLabel = rmap.getStyle().layers.find((l) => l.type === 'symbol')?.id;
        rmap.addSource('res', { type: 'image', url: resImage(), coordinates: resCorners() });
        rmap.addLayer({ id: 'res', type: 'raster', source: 'res', paint: { 'raster-opacity': 0.72, 'raster-resampling': 'linear', 'raster-fade-duration': 0 } }, firstLabel);
        readableNames(rmap);
      } catch (e) { mapLog('resource map: ' + e.message); note('Could not load the wind and solar grid.'); }
      try { await addData(rmap); } catch (e) { mapLog('resource map layers: ' + e.message); }
      resolve(rmap);
    });
    rmap.on('click', async (e) => {
      if (onMapClick(e, rmap, $('rpop'), false) !== false) return;
      const lat = +e.lngLat.lat.toFixed(5), lon = +e.lngLat.lng.toFixed(5), p = $('rpop');
      const r = await resourceAt(lat, lon).catch(() => null);
      const t = !r ? 'No wind or solar figure here.' : rSet.k === 'solar' ? `Solar: <b>${n0(r.solar.PVOUT)}</b> kWh per kWp a year\nSunshine ${n0(r.solar.GHI)} kWh/m² a year, best tilt ${r.solar.OPTA}°` : `Wind at ${rSet.h} m: <b>${r.wind[rSet.h].avg.toFixed(1)}</b> m/s average\nBest ${r.wind[rSet.h].best.toFixed(1)}, weakest ${r.wind[rSet.h].weakest.toFixed(1)}`;
      p.innerHTML = `<button type="button" class="x" aria-label="Close">&times;</button><b>${lat}, ${lon}</b><div style="white-space:pre-line">${t}\n<span class="src">${rSet.k === 'solar' ? 'Global Solar Atlas' : 'Global Wind Atlas 4'}, ${r ? r.res : ''}</span></div>${checkBtn(lat, lon)}`;
      p.style.display = 'block'; terrLine(p, lat, lon);
    });
  });
  return rReady;
}
$('rkind').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; rSet.k = b.dataset.k; localStorage.setItem('vRes', JSON.stringify(rSet)); drawRes(); });
$('hubs').addEventListener('click', (e) => { const b = e.target.closest('[data-h]'); if (!b) return; rSet.h = +b.dataset.h; localStorage.setItem('vRes', JSON.stringify(rSet)); drawRes(); });
$('rpop').addEventListener('click', (e) => {
  const p = $('rpop'); if (e.target.closest('.x')) { p.style.display = 'none'; return; }
  const ck = e.target.closest('[data-check]'); if (ck) { p.style.display = 'none'; const [la, lo] = ck.dataset.check.split(',').map(Number); check(la, lo, 'Checked spot'); }
});

/* ---------------- Suggestions map: Veronica's top 20 solar, wind and battery spots ----------------
   Scored on Wanro's rules: spare grid within 100 km counts, distance to the grid does not, and 10 km clear of parks. */
const SUGC = { solar: '#ffd84d', wind: '#b48cff', bess: '#3ddc84' };
const SUGN = { solar: 'Solar PV', wind: 'Wind', bess: 'Battery storage (BESS)' };
let smap = null, sReady = null;
const sOn = JSON.parse(localStorage.getItem('vSug') || '{"solar":1,"wind":1,"bess":1}');
function drawSug() {
  document.querySelectorAll('#skind .sk').forEach((b) => b.setAttribute('aria-pressed', String(!!sOn[b.dataset.k])));
  if (smap && smap.getLayer('sug-pt')) { const f = ['in', ['get', 'kind'], ['literal', Object.keys(sOn).filter((k) => sOn[k])]]; ['sug-pt', 'sug-num'].forEach((l) => smap.setFilter(l, f)); }
}
function ensureSug() {
  if (sReady) return sReady;
  drawSug();
  sReady = new Promise((resolve) => {
    smap = new maplibregl.Map({ container: 'smap', style: 'https://tiles.openfreemap.org/styles/dark', bounds: [[16.4, -34.9], [32.9, -22.1]], fitBoundsOptions: { padding: 8 },
      attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, maxPitch: 85, fadeDuration: 0, pixelRatio: Math.min(window.devicePixelRatio || 1, 2), maxTileCacheSize: 100 });
    smap.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }), 'top-right');
    smap.on('error', (e) => mapLog('suggestions map: ' + (e.error?.message || 'unknown')));
    new ResizeObserver(() => smap && smap.resize()).observe($('sbox'));
    smap.on('load', async () => {
      addTerrain(smap);
      smap.resize(); smap.fitBounds([[16.4, -34.9], [32.9, -22.1]], { padding: 8, duration: 0 });
      readableNames(smap);
      try {
        const d = await getFile('suggestions.geojson', 'json', 1);
        $('sleg').innerHTML = `<b>Veronica's top 20 of each</b><span>${Object.keys(SUGC).map((k) => `<em><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${SUGC[k]};border:1px solid #000;margin-right:3px"></i>${k === 'bess' ? 'Battery' : k[0].toUpperCase() + k.slice(1)}</em>`).join('')}</span><small>Spare grid within 100 km, 10 km clear of parks. Scored ${esc(d.made || '')}.</small>`;
        try { await addData(smap); } catch (e) { mapLog('suggestions map layers: ' + e.message); }
        smap.addSource('sug', { type: 'geojson', data: d });
        // Open zoomed in on the area the dots cover, so they spread out and the town names show
        const xs = d.features.map((f) => f.geometry.coordinates[0]), ys = d.features.map((f) => f.geometry.coordinates[1]);
        if (xs.length) smap.fitBounds([[Math.min(...xs) - 0.4, Math.min(...ys) - 0.4], [Math.max(...xs) + 0.4, Math.max(...ys) + 0.4]], { padding: { top: 20, bottom: 110, left: 20, right: 20 }, duration: 0 });
        smap.addLayer({ id: 'sug-pt', type: 'circle', source: 'sug', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 6.5, 6, 8.5, 9, 13], 'circle-color': ['match', ['get', 'kind'], 'solar', SUGC.solar, 'wind', SUGC.wind, SUGC.bess], 'circle-opacity': 0.9, 'circle-stroke-color': '#000000', 'circle-stroke-width': 1.2 } });
        smap.addLayer({ id: 'sug-num', type: 'symbol', source: 'sug', layout: { 'text-field': ['to-string', ['get', 'rank']], 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 8.5, 6, 10, 9, 12], 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': '#03121a' } });
        drawSug();
      } catch (e) { mapLog('suggestions: ' + e.message); note('Could not load the suggestions.'); }
      resolve(smap);
    });
    smap.on('click', (e) => {
      let f = null; try { f = smap.queryRenderedFeatures([[e.point.x - 12, e.point.y - 12], [e.point.x + 12, e.point.y + 12]], { layers: ['sug-pt'] })[0]; } catch (x) {}
      const p = $('spop'); if (!f) { onMapClick(e, smap, p, true); return; } // 2.1.20: any point gets a card with height and slope
      const q = f.properties, [lo, la] = f.geometry.coordinates.map((v) => +v.toFixed(5));
      p.innerHTML = `<button type="button" class="x" aria-label="Close">&times;</button><b>${esc(q.title)}</b><div style="white-space:pre-line">${SUGN[q.kind]}, score ${q.score} out of 100\n${esc(q.why)}\n${la}, ${lo}\n<span class="src">A desktop pointer, not a study. Run NPFS-MP to check land, grid and environment.</span></div>${checkBtn(la, lo)}`;
      p.style.display = 'block'; terrLine(p, la, lo);
    });
  });
  return sReady;
}
$('skind').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; sOn[b.dataset.k] = sOn[b.dataset.k] ? 0 : 1; localStorage.setItem('vSug', JSON.stringify(sOn)); drawSug(); });
$('spop').addEventListener('click', (e) => {
  const p = $('spop'); if (e.target.closest('.x')) { p.style.display = 'none'; return; }
  const ck = e.target.closest('[data-check]'); if (ck) { p.style.display = 'none'; const [la, lo] = ck.dataset.check.split(',').map(Number); check(la, lo, 'Checked spot'); }
});

/* Queue pressure for a point: the GCCA zone it falls in, with approved DFFE megawatts queuing behind it. */
async function queueAt(lat, lon) {
  const z = await getFile('gcca_zones.geojson');
  const polys = (g) => !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  for (const f of z.features || []) if (polys(f.geometry).some((p) => p && p[0] && inRing([lon, lat], p[0]))) return f.properties;
  return null;
}

/* ---------------- Talk to Veronica (2.0.4) ----------------
   She answers from her own private data: GCCA zones with queue pressure, your projects, the suggestions, DFFE counts and the watch dates.
   No Claude brain yet (that needs Wanro's yes on cost). She never speaks with the phone's voice: answers are text, her voice stays Kokoro clips. */
let BRIEF2 = null, ZONES = null, SUGS = null;
const chatLog = () => { try { return JSON.parse(store.getItem('v_chat') || '[]'); } catch (e) { return []; } };
function say2(who, html, keep = true) {
  const m = document.createElement('div'); m.className = 'msg ' + who; m.innerHTML = html; $('msgs').append(m); $('msgs').scrollTop = 1e9;
  if (keep) { const L = chatLog(); L.push([who, html]); store.setItem('v_chat', JSON.stringify(L.slice(-40))); }
  return m;
}
const titleCase = (s) => String(s || '').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/ Mts\b/, '');
const daysTo = (d) => Math.ceil((new Date(d + 'T00:00:00+02:00') - Date.now()) / 864e5);
const fmtD = (d) => new Date(d + 'T12:00:00+02:00').toLocaleDateString('en-ZA', { ...TZ, day: 'numeric', month: 'long', year: 'numeric' });
async function homeData() {
  if (!BRIEF2) BRIEF2 = await getFile('brief.json', 'json', 1).catch(() => null);
  if (!ZONES) ZONES = await getFile('gcca_zones.geojson').then((z) => z.features.map((f) => f.properties).filter((p) => p.spare_mw != null && p.spare_mw !== 'null')).catch(() => null);
  if (!SUGS) SUGS = await getFile('suggestions.geojson', 'json', 1).then((z) => z.features).catch(() => null);
}
async function startHome() {
  earsInit().catch(() => {});
  voiceSetup();
  await homeData(); hudFill();
  if (BRIEF2?.tick) { const items = BRIEF2.tick.map((k) => `<span class="${k.c}" data-ask="${esc(k.q)}">${esc(k.t)} <b>${esc(k.v)}</b></span>`).join(''); $('tk').innerHTML = items + items; }
  const day = new Date().toLocaleDateString('en-ZA', TZ);
  $('msgs').innerHTML = ''; chatLog().slice(-12).forEach(([w, h]) => say2(w, h, false));
  if (store.getItem('v_chatday') !== day) { store.setItem('v_chatday', day); say2('v', morningBrief()); }
}
function morningBrief() {
  const h = sastHour(), hi = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const due = (BRIEF2?.watch || []).filter((w) => new Date(w.from) <= new Date() && daysTo(w.d) >= -7).map((w) => `\u2022 ${esc(w.t)}: ${fmtD(w.d)}, ${daysTo(w.d)} days`);
  const next = (BRIEF2?.watch || []).filter((w) => daysTo(w.d) >= 0).sort((a, b) => a.d.localeCompare(b.d))[0];
  const c = lastCheck();
  return `${hi}, Sir. ${due.length ? 'Alerts today:\n' + due.join('\n') : next ? `Nothing urgent. Next watch date: ${esc(next.t)}, ${fmtD(next.d)}, in ${daysTo(next.d)} days.` : 'Nothing urgent today.'}`
    + (c ? `\nLast study: ${placeText(c.rep) || c.lat.toFixed(4) + ', ' + c.lon.toFixed(4)}.` : '')
    + `\nAsk me about a substation, a project, the best spots, or your watch dates.`;
}
function zoneLine(p) {
  const sp = +p.spare_mw, q = p.pressure != null && p.pressure !== 'null' ? +p.pressure : null;
  return `<b>${esc(titleCase(p.substation))}</b>: ${sp === 0 ? '<b style="color:var(--hot)">full, 0 MW spare</b>' : n0(sp) + ' MW spare'}${q != null ? `, queue ${q.toFixed(1)} times (${n0(p.queue_mw)} MW approved DFFE projects), realistic share about ${n0(sp / (1 + Math.max(0, q)))} MW` : ''}.\nLimits: substation ${n0(p.sub_mw)}, substation area ${n0(p.subarea_mw)}, local area ${n0(p.local_mw)}, supply area ${n0(p.supply_mw)} MW.`;
}
async function answer(q, spoken) {
  const s = q.toLowerCase(), src = (t) => `<span class="src">${t}</span>`;
  await homeData();
  const short = s.split(/\s+/).length <= 7;
  if (short && /\b(npfs|feasibility|study here|where am i|my location)\b/.test(s)) { hereNow(); return 'Running a new project feasibility study where you stand. The map is opening.'; }
  for (const [w, pg] of [['dashboard', 'Dashboard'], ['resource', 'Resource'], ['suggestion', 'Suggestions'], ['project', 'Projects'], ['health', 'Health'], ['map', 'Map']])
    if (short && new RegExp('\\b(open|show|go to)\\b.*' + w).test(s)) { goTo(pageIdx(pg)); return `Opening ${pg}.`; }
  // 2.1.5: anything spoken, or any real question, goes to her brain with the field data. The quick fixed answers are for short typed look-ups.
  // 2.1.16: a spoken hello gets a short hello straight back, not a long brain answer
  if (spoken && s.split(/\s+/).length <= 4 && /^(hey veronica |hello veronica |hi veronica )?(hi|hello|hey|morning|good (morning|afternoon|evening))\b/.test(s)) return 'Hello, Sir. What can I do for you?';
  if (spoken || !short) return brain(q);
  if (/\b(watch|deadline|dates?|alerts?|expir)/.test(s) && BRIEF2?.watch) return 'Your watch dates:\n' + BRIEF2.watch.map((w) => `\u2022 ${esc(w.t)}: ${fmtD(w.d)}, ${daysTo(w.d) >= 0 ? 'in ' + daysTo(w.d) + ' days' : 'passed'}`).join('\n');
  const kind = /solar|pv/.test(s) ? 'solar' : /wind/.test(s) ? 'wind' : /batter|bess|storage/.test(s) ? 'bess' : null;
  if (kind && /\b(best|top|suggest|where|spots?|sites?)\b/.test(s) && SUGS) {
    const L = SUGS.filter((f) => f.properties.kind === kind).sort((a, b) => a.properties.rank - b.properties.rank).slice(0, 3);
    return `My top ${kind === 'bess' ? 'battery' : kind} spots:\n` + L.map((f) => `<b>${esc(f.properties.title)}</b> (score ${f.properties.score}): ${esc(f.properties.why)}`).join('\n\n') + `\n<button type="button" data-go="Suggestions">Show on the Suggestions map</button>` + src('Desk study pointers from GCCA 2025, DFFE REEA 2025 Q3 and the resource atlas, not studies');
  }
  if (BRIEF2?.facts) for (const [k, v] of Object.entries(BRIEF2.facts)) if (s.includes(k) || (k === 'battery' && /\b(bess|storage|bw4)\b/.test(s))) return esc(v);
  if (/\b(queue|pressure|crowded|oversubscribed)\b/.test(s) && ZONES) return 'Most crowded zones that still show spare capacity:\n' + ZONES.filter((p) => +p.spare_mw > 0 && p.pressure != null && p.pressure !== 'null').sort((a, b) => b.pressure - a.pressure).slice(0, 6).map((p) => `\u2022 ${esc(titleCase(p.substation))}: ${n0(p.spare_mw)} MW spare, queue ${(+p.pressure).toFixed(1)} times`).join('\n') + src('GCCA 2025 and DFFE REEA 2025 Q3');
  if (/\b(most|biggest|largest|spare)\b/.test(s) && /\b(capacity|spare|grid)\b/.test(s) && ZONES) return `South Africa as a whole: about ${n0(saSpare(false))} MW spare, with shared local and supply area limits counted once. After the approved DFFE queue takes its share, about ${n0(saSpare(true))} MW is realistically open.\n\nBiggest spare grid capacity:\n` + [...ZONES].sort((a, b) => b.spare_mw - a.spare_mw).slice(0, 8).map((p) => `\u2022 ${esc(titleCase(p.substation))}: ${n0(p.spare_mw)} MW${p.pressure ? ', queue ' + (+p.pressure).toFixed(1) + ' times' : ''}`).join('\n') + src('GCCA 2025, lowest of the four limits');
  const z = ZONES && ZONES.find((p) => { const n = titleCase(p.substation).split(/[ (]/)[0].toLowerCase(); return n.length > 3 && new RegExp('\\b' + n + '\\b').test(s); });
  if (z) return zoneLine(z) + src('NTCSA GCCA 2025 (31 October 2025). Queue from DFFE REEA 2025 Q3');
  const pj = (PROJ || []).find((p) => s.includes(p.name.toLowerCase().split(/[ (,]/)[0]) && p.name.split(/[ (,]/)[0].length > 3);
  if (pj) return `<b>${esc(pj.name)}</b>${pj.who ? ', with ' + esc(pj.who) : ''}, ${provinceAt((pj.bbox[0] + pj.bbox[2]) / 2, (pj.bbox[1] + pj.bbox[3]) / 2) || 'outside South Africa'}, ${pj.parts} mapped shape${pj.parts === 1 ? '' : 's'}.\n<button type="button" data-go="Projects">Open Projects</button>`;
  if (/\b(how many|count|number of)\b/.test(s)) {
    if (!dall) await dashFor(-34.05, 24.91);
    const g = /wind/.test(s) ? 'Wind' : /solar|pv/.test(s) ? 'Solar' : /batter|bess|storage/.test(s) ? 'Battery' : null, L = g ? dall.filter((p) => p.grp === g) : dall;
    const ap = L.filter((p) => p.status === 'Approved');
    return `${g ? g + ' ' : ''}DFFE applications in South Africa: <b>${n0(L.length)}</b>. Approved: ${n0(ap.length)}, at least ${n0(ap.reduce((a, p) => a + (+p.mw || 0), 0))} MW. Still in process: ${L.filter((p) => p.status === 'In process').length}.` + src('DFFE REEA 2025 Q3, repeat amendments and grid line applications left out');
  }
  if (/^(hi|hello|hey|morning|good (morning|afternoon|evening))\b/.test(s)) return morningBrief();
  return brain(q);
}
/* 2.1.5: what the brain knows about where Wanro is. A site check from the last 30 minutes is used as it is.
   Otherwise she quietly takes a fresh GPS fix and runs the same site report as NPFS-CL, without leaving the page. */
let ctxCache = null;
async function fieldContext() {
  const pack = (c, fresh) => {
    const o = { where: fresh ? 'where Wanro is standing now' : `site checked ${Math.round((Date.now() - c.at) / 60000)} minutes ago (${c.title || ''})`,
      lat: c.lat, lon: c.lon, gps_accuracy_m: c.acc || null, place: placeText(c.rep) || null,
      wind_150m: c.wind?.[150] || null, solar: c.solar || null, queue: c.queue || null, site_report: c.rep || null };
    let s = JSON.stringify(o);
    if (s.length > 9000) { if (o.site_report) delete o.site_report.dffe_list; s = JSON.stringify(o).slice(0, 9000); }
    return s;
  };
  const c = lastCheck();
  if (c && c.rep && Date.now() - (c.at || 0) < 30 * 60000) return pack(c, false);
  if (ctxCache && Date.now() - ctxCache.at < 10 * 60000) return ctxCache.s; // 2.1.15: one site look-up per 10 minutes
  try {
    const p = await new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: false, timeout: 4000, maximumAge: 600000 }) : no());
    const lat = +p.coords.latitude.toFixed(5), lon = +p.coords.longitude.toFixed(5);
    const [rep, res, queue] = await Promise.all([
      withTO(sb.rpc('site_report', { lat, lon, radius_km: 25 }), 6000).then((r) => r.data).catch(() => null),
      resourceAt(lat, lon).catch(() => null), queueAt(lat, lon).catch(() => null)]);
    const s = pack({ lat, lon, acc: Math.round(p.coords.accuracy), at: Date.now(), rep, wind: res?.wind, solar: res?.solar, queue }, true);
    ctxCache = { s, at: Date.now() }; return s;
  } catch (e) {
    return c ? pack(c, false) : '';
  }
}
/* Her brain: Claude, through the private 'brain' function in Supabase. The key never touches this phone. */
async function brain(q) {
  if (!navigator.onLine) return "I need signal to think that one through, Sir. Ask me again when you have a connection.";
  const strip = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const history = chatLog().slice(-9, -1).map(([w, h]) => ({ role: w === 'me' ? 'user' : 'assistant', content: strip(h) })).filter((m) => m.content);
  const t0 = Date.now(), context = await fieldContext(), t1 = Date.now();
  try {
    const { data, error } = await withTO(sb.functions.invoke('brain', { body: { q, history, context } }), 60000);
    vlog('brain', { ctx_ms: t1 - t0, brain_ms: Date.now() - t1, ok: !error && !!data?.answer }); // 2.1.15: where the waiting goes
    if (error) throw error;
    if (data?.answer) return esc(data.answer);
    if (data?.error === 'nokey') return "My brain isn't connected yet, Sir. The Claude key still has to be saved in Supabase.";
    if (data?.error === 'badkey') return "My brain is not connected yet, Sir. The Claude key saved in Supabase is wrong and needs to be pasted again.";
    if (data?.error === 'busy') return "Claude is busy right now, Sir. Ask me again in a minute.";
    return "I couldn't think that through just now, Sir. " + esc(data?.detail || data?.error || '');
  } catch (e) {
    return e.message === 'timeout' ? "That took too long on this signal, Sir. Ask me again in a moment." : "I couldn't reach my brain just now, Sir. " + esc(e.message || e);
  }
}
/* 2.1.5 conversation: when Wanro spoke, she answers out loud and then listens again by herself,
   so they can talk back and forth. It ends when he says nothing for a few seconds, says "thanks" or "that's all", or touches the screen. */
let convo = false;
async function ask(q, spoken) {
  q = (q || '').trim(); if (!q) { convo = false; return; }
  if (spoken && /^(thanks?|thank you|that'?s all|stop|bye|goodbye|cheers)\b.{0,20}$/i.test(q)) { convo = false; endTalk(); say2('me', esc(q)); say2('v', 'Any time, Sir.'); speakLive('Any time, Sir.'); return; }
  convo = !!spoken;
  vlog('asked', { text: q.slice(0, 300), spoken: !!spoken }); // the words only, never audio, so Claude can follow his tests
  say2('me', esc(q)); const w = say2('v', '', false); w.classList.add('wait');
  let a; try { a = await answer(q, spoken); } catch (e) { a = 'Something went wrong while I looked that up: ' + esc(e.message || e); }
  if (!spoken) { w.remove(); say2('v', a); return; }
  // 2.1.16: spoken answers show their text when her voice starts, so text and voice arrive together
  for (let i = 0; i < 60 && voiceState !== 'ready'; i++) { if (voiceState === 'none') voiceSetup(); await new Promise((r) => setTimeout(r, 500)); }
  let shown = false; const show = () => { if (!shown) { shown = true; w.remove(); say2('v', a); } };
  const ok = await speakLive(a);
  if (ok && live) { live.onStart = show; setTimeout(show, 25000); } else show();
  if (!ok) { if (voiceState === 'busy') note('My voice is still downloading, Sir. I’ll speak as soon as it’s ready.'); convo = false; convoNext(); }
}
// 2.1.7: Wanro wants her to answer only when he says her name, so she no longer listens again by herself after an answer.
// 2.1.14: talk button. While it is on, she listens again by herself after every answer, like the Claude app.
// It ends when he taps the talk button, says "thanks" or "that's all", or says nothing for 7 seconds.
let talkMode = false;
function convoNext() { if (talkMode && !micOn) setTimeout(() => { if (talkMode && !live && !micOn) $('mic').click(); }, 300); }
function endTalk(msg) { talkMode = false; $('talk').classList.remove('on'); if (msg) say2('v', msg, false); }
$('talk').addEventListener('click', () => {
  if (talkMode) { endTalk(); if (micOn) window.Capacitor?.Plugins?.Speech?.stop?.().catch(() => {}); return; }
  talkMode = true; $('talk').classList.add('on'); vlog('talk', { on: true });
  if (!micOn) $('mic').click();
});

/* National spare, counted properly (fault 2, 17 Dec 2026). Substations in one local area share the local limit,
   and local areas in one supply area share the supply limit, so a plain sum counts the same megawatts many times.
   With queue = true, each substation first keeps only its realistic share, spare / (1 + queue pressure). */
function saSpare(queue) {
  if (!ZONES) return null;
  const f = (v) => (v == null || v === 'null' || v === '' ? Infinity : +v), best = {};
  ZONES.forEach((p) => { if (!best[p.substation] || +p.spare_mw > +best[p.substation].spare_mw) best[p.substation] = p; });
  const sa = {};
  Object.values(best).forEach((p) => {
    const pr = queue && p.pressure != null && p.pressure !== 'null' ? Math.max(0, +p.pressure) : 0;
    const s = (sa[p.supplyarea] ||= { cap: Infinity, la: {} }); s.cap = Math.min(s.cap, f(p.supply_mw));
    const l = (s.la[p.localarea] ||= { cap: Infinity, sum: 0 }); l.cap = Math.min(l.cap, f(p.local_mw));
    l.sum += Math.min(f(p.sub_mw), f(p.subarea_mw)) / (1 + pr);
  });
  return Object.values(sa).reduce((t, s) => t + Math.min(s.cap, Object.values(s.la).reduce((a, l) => a + Math.min(l.cap, l.sum), 0)), 0);
}
function hudFill() {
  const g = saSpare(true); if (g != null) $('hGrid').textContent = n0(g) + ' MW';
  if (BRIEF2?.dffe) $('hDffe').textContent = n0(BRIEF2.dffe);
  const nx = (BRIEF2?.watch || []).filter((w) => daysTo(w.d) >= 0).sort((a, b) => a.d.localeCompare(b.d))[0];
  if (nx) $('hWatch').textContent = daysTo(nx.d) + ' days';
  const top = SUGS && SUGS.find((f) => f.properties.kind === 'solar' && f.properties.rank === 1);
  if (top) $('hTop').textContent = top.properties.title.replace('Solar 1, ', '') + ' ' + top.properties.score;
}
$('kpis').addEventListener('click', () => goTo(pageIdx('Dashboard')));
$('askbar').addEventListener('submit', (e) => {
  e.preventDefault();
  // 2.1.14: pressing send while she is listening ends the listening and she answers out loud
  if (micOn) { window.Capacitor?.Plugins?.Speech?.stop?.().catch(() => {}); return; }
  const v = $('askin').value; $('askin').value = ''; ask(v);
});
document.addEventListener('click', (e) => { const b = e.target.closest('[data-ask]'); if (b) ask(b.dataset.ask); });
let micOn = false, micListen = false, heardWords = 0;
$('mic').addEventListener('click', async () => {
  const SP = window.Capacitor?.isPluginAvailable?.('Speech') ? window.Capacitor.Plugins.Speech : null;
  const m = $('mic');
  // 2.1.5: a second tap while listening ends it and sends what she heard
  if (micOn && SP) { SP.stop().catch(() => {}); return; }
  micOn = true; m.classList.add('on');
  try {
    if (SP) {
      if (!micListen) {
        micListen = true;
        SP.addListener('partial', (e) => {
          if (!micOn) return;
          $('askin').value = e.text || '';
          // one flicker of the yellow core for every new word the phone picks up
          const n = (e.text || '').trim().split(/\s+/).filter(Boolean).length;
          if (n > heardWords) { heardWords = n; const h = $('hud'); h.classList.remove('flash'); void h.offsetWidth; h.classList.add('flash'); }
        });
        // 2.1.12: her core turns mustard yellow while the phone hears him, and pulses with his voice
        SP.addListener('state', (e) => {
          if (e.listening === true) hearing(true);
          if (e.listening === false) hearing(false);
          if (e.ready_ms != null || e.first_words_ms != null) vlog('mic', e);
        });
        SP.addListener('level', (e) => { if (micOn) $('hud').style.setProperty('--lv', (+e.v || 0).toFixed(2)); });
      }
      hearing(true);
      await WK()?.pause?.().catch(() => {});
      $('askin').value = ''; $('askin').placeholder = 'Listening… tap the microphone again when you’re done';
      const r = await SP.listen();
      $('askin').placeholder = 'Ask Veronica'; $('askin').value = '';
      if (r?.text) ask(r.text, true); else { convo = false; if (talkMode) endTalk('I’ll be here when you need me, Sir.'); }
    }
    else if (window.webkitSpeechRecognition || window.SpeechRecognition) {
      const R = new (window.SpeechRecognition || window.webkitSpeechRecognition)(); R.lang = 'en-ZA';
      await new Promise((ok) => { R.onresult = (e) => ask(e.results[0][0].transcript); R.onend = ok; R.onerror = ok; R.start(); });
    } else { $('askin').focus(); note('Tap the microphone on your keyboard to speak'); }
  } catch (e) { note('The microphone did not start: ' + (e.message || e)); $('askin').placeholder = 'Ask Veronica'; }
  micOn = false; m.classList.remove('on'); hearing(false);
  WK()?.resume?.().catch(() => {});
});
function hearing(on) { if (on && !$('hud').classList.contains('hear')) heardWords = 0; $('hud').classList.toggle('hear', !!on); if (!on) $('hud').style.setProperty('--lv', '0'); }

/* ---------------- Wake words (2.0.5): "Hello Veronica" and friends, heard offline on the phone ---------------- */
const WK = () => (window.Capacitor?.isPluginAvailable?.('Wake') ? window.Capacitor.Plugins.Wake : null);
let earsReady = false;
function earsShow(on) { $('earsTxt').textContent = on ? 'ON' : 'OFF'; $('ears').classList.toggle('on', !!on); }
async function earsInit() {
  const W = WK(); if (!W) return;
  $('ears').hidden = false;
  if (!earsReady) { earsReady = true; W.addListener('wake', onWake); }
  const s = await W.status();
  // 2.1.5: ears are on unless Wanro switched them off himself
  if (store.getItem('v_ears') !== '0' && !s.on) { try { s.on = (await W.start()).on; store.setItem('v_ears', s.on ? '1' : '0'); } catch (e) {} }
  earsShow(s.on);
  if (s.woke) onWake();
}
async function onWake() {
  goTo(0);
  try { const st = await WK()?.status?.(); vlog('wake', { heard: st?.heard || '' }); } catch (e) {}
  say2('v', 'Yes, Sir. I\u2019m listening.', false);
  hearing(true); // yellow straight away, so he knows she caught her name
  setTimeout(() => $('mic').click(), 150);
}
$('ears').addEventListener('click', async (e) => {
  e.stopPropagation();
  const W = WK(); if (!W) return;
  try {
    const s = await W.status(), r = s.on ? await W.stop() : await W.start();
    store.setItem('v_ears', r.on ? '1' : '0'); earsShow(r.on);
    note(r.on ? 'I\u2019m listening for my name now. Say "Hello Veronica".' : 'I\u2019ve stopped listening for my name.');
  } catch (err) { note('Wake words could not start: ' + (err.message || err)); }
});
