'use strict';
/* Snapshot the untouched page so exports can re-emit the whole app with a different embedded diagram. */
const PRISTINE = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;

