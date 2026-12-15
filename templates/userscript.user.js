// ==UserScript==
// @name         Userscript name
// @namespace    https://github.com/manix84/userscripts
// @version      0.1.0
// @description  Describe what the userscript improves.
// @author       manix84
// @match        https://example.com/*
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.registerMenuCommand
// @run-at       document-idle
// @homepageURL  https://github.com/manix84/userscripts
// @supportURL   https://github.com/manix84/userscripts/issues
// @updateURL    https://raw.githubusercontent.com/manix84/userscripts/main/scripts/your-script/your-script.user.js
// @downloadURL  https://raw.githubusercontent.com/manix84/userscripts/main/scripts/your-script/your-script.user.js
// @license      MIT
// ==/UserScript==

(() => {
  'use strict';

  const PREFIX = '[Userscript name]';
  const DEFAULT_SETTINGS = Object.freeze({ enabled: true, debugLogging: false });

  const getValue = async (key, fallback) => {
    if (typeof GM !== 'undefined' && typeof GM.getValue === 'function') {
      return GM.getValue(key, fallback);
    }
    if (typeof GM_getValue === 'function') return GM_getValue(key, fallback);
    return fallback;
  };

  const initialise = async () => {
    const settings = { ...DEFAULT_SETTINGS, ...(await getValue('settings', DEFAULT_SETTINGS)) };
    if (settings.debugLogging) console.debug(PREFIX, 'Initialising.', settings);
    // Implement the smallest site-specific behaviour here.
  };

  initialise().catch((error) => console.error(PREFIX, 'Initialisation failed.', error));
})();
