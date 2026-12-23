/* @inline shared/app-switcher.js */
function setupApps() {
  if (!VIEWER && !AUDIENCE && !EMB) installAppSwitcher('sidequest', '../', flushDeck);
}
