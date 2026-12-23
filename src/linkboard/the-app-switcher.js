/* @inline shared/app-switcher.js */
function setupApps() {
  if (!EMBEDDED && EDIT) installAppSwitcher('linkboard', './', saveNow);
}
