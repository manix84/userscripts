// ==UserScript==
// @name         YTS Magnet Buttons
// @namespace    https://github.com/manix84/userscripts
// @version      1.2.4
// @description  Replace movie torrent links with magnet links, across changing domains.
// @author       manix84
// @copyright    2026+, Rob Taylor (https://github.com/manix84)
// @include      /^https?:\/\/yts\.[^/]+\/movies\/.*$/
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.registerMenuCommand
// @grant        GM.unregisterMenuCommand
// @run-at       document-idle
// @noframes
// @downloadURL   https://raw.githubusercontent.com/manix84/userscripts/main/scripts/yts-magnet-buttons/yts-magnet-buttons.user.js
// @updateURL     https://raw.githubusercontent.com/manix84/userscripts/main/scripts/yts-magnet-buttons/yts-magnet-buttons.user.js
// @homepageURL  https://manix84.github.io
// @supportURL   https://github.com/manix84/userscripts/issues
// @license      MIT
// ==/UserScript==

(() => {
  'use strict';

  const soundKey = 'yts-magnet-sounds';
  const manager = typeof GM === 'undefined' ? undefined : GM;
  let soundsEnabled = false;
  let preferenceChanged = false;
  // Manager storage keeps this preference across YTS domain changes.
  const soundsReady = Promise.resolve()
    .then(() => manager?.getValue?.(soundKey, false))
    .then((value) => {
      if (!preferenceChanged) soundsEnabled = value === true;
    })
    .catch((error) => console.warn('Cannot load magnet sound preference:', error));
  let audio;
  let soundMenuId;
  let menuBusy = false;

  async function updateSoundMenu() {
    if (soundMenuId !== undefined && typeof manager.unregisterMenuCommand === 'function') {
      await manager.unregisterMenuCommand(soundMenuId);
    }
    soundMenuId = await manager.registerMenuCommand(
      `Magnet sounds: ${soundsEnabled ? 'On' : 'Off'} — click to toggle`,
      async () => {
        if (menuBusy) return;
        menuBusy = true;
        try {
          await setSounds(!soundsEnabled);
          if (typeof manager.unregisterMenuCommand === 'function') {
            await updateSoundMenu();
          } else {
            // Greasemonkey cannot replace an existing menu command.
            location.reload();
          }
        } catch (error) {
          console.warn('Cannot update magnet sound menu:', error);
        } finally {
          menuBusy = false;
        }
      },
    );
  }

  function playTone(success) {
    if (!soundsEnabled) return;
    try {
      audio ||= new AudioContext();
      // Start/resume during the click and schedule immediately, before
      // the browser hands focus to an external torrent application.
      if (audio.state !== 'running') {
        void audio.resume().catch((error) => {
          console.warn('YTS magnet audio was blocked:', error);
        });
      }
      const start = audio.currentTime;
      const notes = success ? [660, 880] : [330, 220];
      notes.forEach((frequency, index) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const time = start + index * 0.14;
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0, time);
        gain.gain.linearRampToValueAtTime(0.08, time + 0.01);
        gain.gain.linearRampToValueAtTime(0, time + 0.12);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.onended = () => {
          oscillator.disconnect();
          gain.disconnect();
        };
        oscillator.start(time);
        oscillator.stop(time + 0.13);
      });
    } catch (error) {
      // Audio problems must never prevent opening a magnet.
      console.warn('YTS magnet sound unavailable:', error);
    }
  }

  function setSounds(enabled) {
    preferenceChanged = true;
    soundsEnabled = enabled;
    if (enabled) playTone(true);
    return soundsReady
      .then(() => manager.setValue(soundKey, enabled))
      .catch((error) => {
        console.warn('Cannot save magnet sound preference:', error);
      });
  }

  void soundsReady
    .then(() => {
      if (
        typeof manager?.registerMenuCommand === 'function' &&
        typeof manager.getValue === 'function' &&
        typeof manager.setValue === 'function'
      ) {
        return updateSoundMenu();
      }
    })
    .catch((error) => {
      console.warn('Cannot register magnet sound menu:', error);
    });

  function convertLinks() {
    // Identify the supplied movie layout instead of depending on a domain.
    const info = document.querySelector('#movie-info[data-movie-id]');
    if (!info) return;

    const movie = info.querySelector('h1')?.textContent.trim() || '';

    for (const link of info.querySelectorAll('a[href]')) {
      let url;
      try {
        url = new URL(link.getAttribute('href'), document.baseURI);
      } catch {
        continue;
      }
      if (!['https:', 'http:'].includes(url.protocol)) continue;

      if (url.origin !== location.origin) continue;
      const match = url.pathname.match(/^\/torrent\/download\/([a-f0-9]{40})\/?$/i);
      if (!match) continue;

      const quality = link.textContent.trim();
      const name = [movie, quality].filter(Boolean).join(' - ');
      link.href =
        `magnet:?xt=urn:btih:${match[1].toUpperCase()}` +
        (name ? `&dn=${encodeURIComponent(name)}` : '');
      link.title = `Open magnet${name ? `: ${name}` : ''}`;
      link.setAttribute('aria-label', link.title);
      link.removeAttribute('download');
      link.removeAttribute('target');
      link.dataset.ytsMagnet = '';
      // Keep the existing quality text, nested codec labels and styling.
    }
  }

  convertLinks();

  // Capture at window level before document/page handlers take over navigation.
  window.addEventListener(
    'click',
    (event) => {
      if (!document.querySelector('#movie-info[data-movie-id]')) return;
      const target = event.target?.nodeType === 1 ? event.target : event.target?.parentElement;
      const link = target?.closest('a[href]');
      if (!link) return;
      const href = link.getAttribute('href');
      let url;
      try {
        url = new URL(href, document.baseURI);
      } catch {
        return;
      }
      const isTorrent =
        /^\/torrent\/download\//.test(url.pathname) && ['http:', 'https:'].includes(url.protocol);
      // Other magnet scripts may replace anchors and discard our data attribute.
      // Also recognize existing magnets, including links in download dialogs.
      const isMagnet = url.protocol === 'magnet:';
      const inMovieInfo = Boolean(link.closest('#movie-info[data-movie-id]'));
      if (!isMagnet && !link.hasAttribute('data-yts-magnet') && !(isTorrent && inMovieInfo)) return;

      // Convert any freshly inserted link before its default navigation.
      convertLinks();
      const magnet = new URL(link.href);
      if (magnet.protocol !== 'magnet:') return;
      const valid = magnet.searchParams
        .getAll('xt')
        .some(
          (value) =>
            /^urn:btih:(?:[a-f0-9]{40}|[a-z2-7]{32})$/i.test(value) ||
            /^urn:btmh:1220[a-f0-9]{64}$/i.test(value),
        );
      playTone(valid);
      // Leave navigation synchronous to preserve the browser's user gesture.
    },
    true,
  );

  // Handle movie sections added later and links rewritten by the site.
  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      convertLinks();
    });
  }).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['href'],
  });
})();
