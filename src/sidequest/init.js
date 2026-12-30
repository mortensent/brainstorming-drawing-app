'use strict';
// Keep the injected native bridge out of portable HTML exports.
if (window.Capacitor?.isNativePlatform?.()) document.head.querySelectorAll('script[type="text/javascript"]').forEach(s => s.remove());
const PRISTINE = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => p + Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const W = 1600, H = 900, CW = 240, CH = 135;
const PAL = { slate: '#64748b', red: '#ef4444', orange: '#f97316', amber: '#f59e0b', lime: '#84cc16', green: '#22c55e', teal: '#14b8a6', sky: '#0ea5e9', blue: '#3b82f6', indigo: '#6366f1', violet: '#8b5cf6', pink: '#ec4899' };
const QCOL = ['#f59e0b', '#ec4899', '#14b8a6', '#8b5cf6', '#0ea5e9', '#84cc16', '#f97316'];
const THEMES = [['midnight', 'Midnight'], ['paper', 'Paper'], ['ocean', 'Ocean'], ['ember', 'Ember'], ['mono', 'Mono'], ['slate', 'Slate'], ['forest', 'Forest'], ['sand', 'Sand'], ['blueprint', 'Blueprint'], ['contrast', 'High contrast'], ['clean', 'Clean (brand colours)']];
const TEMPLATES = [
  ['title', 'Title', [[10, 30, 50, 10], [10, 46, 34, 6]]], ['section', 'Section', [[10, 25, 26, 22], [10, 55, 50, 8]]],
  ['bullets', 'Points', [[8, 12, 40, 8], [8, 32, 70, 5], [8, 44, 60, 5], [8, 56, 66, 5]]], ['diagram', 'Diagram', [[8, 10, 34, 7], [10, 38, 18, 18], [41, 38, 18, 18], [72, 38, 18, 18]]],
  ['diagram-notes', 'Diagram + points', [[8, 10, 34, 7], [8, 38, 18, 18], [34, 38, 18, 18], [68, 34, 24, 5], [68, 46, 20, 5], [68, 58, 22, 5]]],
  ['stat', 'Big number', [[8, 22, 44, 34], [8, 64, 30, 6]]], ['quote', 'Quote', [[12, 26, 74, 10], [12, 42, 58, 10], [12, 66, 22, 5]]],
  ['compare', 'Compare', [[8, 10, 34, 7], [8, 32, 40, 54], [52, 32, 40, 54]]], ['agenda', 'Agenda', [[8, 10, 30, 7], [8, 30, 70, 8], [8, 44, 70, 8], [8, 58, 70, 8]]],
  ['questions', 'Questions hub', [[8, 10, 34, 7], [8, 36, 40, 22], [52, 36, 40, 22], [8, 64, 40, 22]]], ['chart', 'Plot', [[8, 10, 34, 7], [10, 32, 4, 50], [10, 80, 80, 3], [18, 52, 10, 28], [32, 40, 10, 40], [46, 60, 10, 20], [60, 34, 10, 46]]],
  ['signal', 'Signals', [[8, 10, 34, 7], [8, 34, 84, 3], [8, 42, 10, 12], [22, 42, 30, 12], [56, 42, 36, 12], [8, 62, 84, 3], [8, 70, 84, 12]]], ['proto', 'Messages', [[8, 10, 34, 7], [8, 30, 34, 8], [8, 42, 34, 8], [8, 54, 34, 8], [46, 30, 46, 56]]], ['document', 'Document', [[8, 10, 34, 7], [22, 28, 56, 62]]],
  ['values', 'Values table', [[8, 12, 40, 8], [8, 34, 30, 7], [52, 34, 40, 7], [8, 50, 30, 7], [52, 50, 40, 7], [8, 66, 30, 7], [52, 66, 40, 7]]],
  ['formula', 'Formula and curve', [[8, 10, 34, 7], [8, 32, 26, 9], [8, 50, 26, 4], [8, 60, 26, 4], [8, 70, 26, 4], [40, 28, 2, 58], [40, 84, 52, 2], [46, 60, 10, 5], [58, 46, 12, 5], [72, 38, 18, 5]]],
  ['sequence', 'Sequence and timing', [[8, 10, 34, 7], [10, 28, 18, 9], [41, 28, 18, 9], [72, 28, 18, 9], [18, 37, 2, 50], [49, 37, 2, 50], [80, 37, 2, 50], [20, 48, 29, 3], [51, 60, 29, 3], [20, 74, 60, 3]]],
  ['trade', 'Trade study', [[8, 10, 34, 7], [8, 30, 84, 8], [8, 42, 74, 11], [8, 56, 60, 11], [8, 70, 42, 11]]],
  ['reqs', 'Requirements', [[8, 10, 34, 7], [8, 32, 6, 9], [18, 34, 60, 5], [8, 48, 6, 9], [18, 50, 54, 5], [8, 64, 6, 9], [18, 66, 64, 5]]],
  ['bom', 'Parts list', [[8, 10, 34, 7], [8, 30, 44, 5], [12, 40, 40, 5], [12, 50, 40, 5], [16, 60, 36, 5], [12, 70, 40, 5], [58, 30, 34, 50]]],
  ['wipe', 'Before / After', [[8, 10, 34, 7], [10, 28, 39, 58], [51, 28, 39, 58]]],
  ['firmware', 'Firmware', [[8, 10, 34, 7], [10, 30, 80, 14], [10, 52, 54, 8], [10, 64, 40, 8], [10, 76, 28, 8]]]];
const PB_SAMPLE_SCHEMA = "syntax = \"proto3\";\n// One report from a sensor node\nmessage Reading {\n  uint32 node = 1;\n  float temperature = 2;   // \u00b0C\n  float humidity = 3;      // %RH\n  Status status = 4;\n  repeated sint32 accel = 5 [packed = true];  // mg, x y z\n  string note = 6;\n}\nenum Status { OK = 0; LOW_BATTERY = 1; FAULT = 2; }", PB_SAMPLE_DATA = "08 07 15 00 00 AC 41 1D CD CC 40 42 2A 04 18 07 D6 0F\n08 07 15 CD CC AC 41 1D 00 00 40 42 2A 04 14 05 D2 0F\n08 09 15 66 66 9E 41 1D 66 66 5C 42 20 01 2A 04 03 10 CC 0F 32 0E 62 61 74 74 65 72 79 20 33 2E 34 31 20 56\n08 07 15 33 33 AF 41 1D CD CC 3E 42 2A 04 1E 0B DA 0F\n08 09 15 9A 99 9D 41 1D 9A 99 5D 42 20 02 2A 03 00 00 00 32 12 49 4D 55 20 6E 6F 74 20 72 65 73 70 6F 6E 64 69 6E 67\n08 07 15 00 00 B0 41 1D 00 00 3E 42 2A 04 16 09 D4 0F";
const TRANS = [['auto', 'Auto'], ['morph', 'Morph'], ['slide', 'Slide'], ['fade', 'Fade'], ['zoom', 'Zoom'], ['map', 'Map'], ['fly', 'Fly']];
const EMB_EL = document.getElementById('embedded-deck');
let EMB = null; try { EMB = JSON.parse(EMB_EL.textContent); } catch (_) {}
const QS = new URLSearchParams(location.search), AUDIENCE = QS.has('audience'), VIEWER = EMB_EL.dataset.mode === 'view';
const ls = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } }, del(k) { try { localStorage.removeItem(k); } catch (_) {} } };
/* @inline shared/storage.js */
const session = AUDIENCE ? QS.get('session') : Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
const channel = session && 'BroadcastChannel' in window ? new BroadcastChannel('sidequest-' + session) : null;
/* A talk shown by two devices (two-devices.js). Both run the presenter; what one does, the other follows.
     on      the other device is showing this talk too
     screen  this is the laptop, which shows no more than the audience should see
     lead    this device was touched last: what happens here is sent, and what arrives late is ignored
     sim     this device works out values, dice and timers. The tablet does while the two are connected
     peek    the tablet looks at something else by itself, and `apart` on the laptop while it does
     guest   the presentation on show is not from this app's library, and is not saved */
const TWIN = { on: false, screen: false, lead: true, sim: true, guest: false, look: false, peek: false, apart: false, going() {}, out() {}, touch() {}, act() {}, settings() {} };
/* What the presenter does goes out here: to an audience window on this computer, and to the other device. */
const bc = session ? { postMessage(m) { channel?.postMessage(m); TWIN.out(m); } } : null;

