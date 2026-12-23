'use strict';
/* Snapshot the untouched page so exports can re-emit the whole app with a different embedded diagram. */
// Keep the injected native bridge out of portable HTML exports.
if (window.Capacitor?.isNativePlatform?.()) document.head.querySelectorAll('script[type="text/javascript"]').forEach(s => s.remove());
const PRISTINE = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;

