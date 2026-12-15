// ==UserScript==
// @name         RARGB Enhanced
// @namespace    https://github.com/manix84/userscripts
// @version      0.1.0
// @description  Enhances RARGB with adult-content filtering, infinite scrolling, seed sorting and configurable preferences.
// @author       manix84
// @match        https://rargb.to/*
// @match        https://www.rarbggo.to/*
// @match        https://www.rarbg.is/*
// @match        https://proxyrarbg.org/*
// @match        https://rarbg.com/*
// @match        https://rarbg.to/*
// @match        https://rarbg2018.org/*
// @match        https://rarbg2019.org/*
// @match        https://rarbg2020.org/*
// @match        https://rarbg2021.org/*
// @match        https://rarbgaccess.org/*
// @match        https://rarbgaccessed.org/*
// @match        https://rarbgcdn.org/*
// @match        https://rarbgcore.org/*
// @match        https://rarbgdata.org/*
// @match        https://rarbgenter.org/*
// @match        https://rarbgget.org/*
// @match        https://rarbggo.org/*
// @match        https://rarbgindex.org/*
// @match        https://rarbgmirror.com/*
// @match        https://rarbgmirror.org/*
// @match        https://rarbgmirrored.org/*
// @match        https://rarbgp2p.org/*
// @match        https://rarbgproxied.org/*
// @match        https://rarbgproxies.org/*
// @match        https://rarbgproxy.com/*
// @match        https://rarbgproxy.org/*
// @match        https://rarbgprx.org/*
// @match        https://rarbgto.org/*
// @match        https://rarbgtor.org/*
// @match        https://rarbgtorrents.org/*
// @match        https://rarbgunblock.com/*
// @match        https://rarbgunblock.org/*
// @match        https://rarbgunblocked.org/*
// @match        https://rarbgway.org/*
// @match        https://rarbgweb.org/*
// @match        https://unblockedrarbg.org/*
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.deleteValue
// @grant        GM.registerMenuCommand
// @grant        GM.unregisterMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @run-at       document-idle
// @homepageURL  https://github.com/manix84/userscripts
// @supportURL   https://github.com/manix84/userscripts/issues
// @updateURL    https://raw.githubusercontent.com/manix84/userscripts/main/scripts/rargb-enhanced/rargb-enhanced.user.js
// @downloadURL  https://raw.githubusercontent.com/manix84/userscripts/main/scripts/rargb-enhanced/rargb-enhanced.user.js
// @license      MIT
// ==/UserScript==

(() => {
  'use strict';

  const PREFIX = '[RARGB Enhanced]';
  const SETTINGS_KEY = 'settings';
  const MANUAL_SORT_KEY = 'rargb-enhanced:manual-sort';
  const DEFAULT_SETTINGS = Object.freeze({
    hideAdultContent: true,
    respectExplicitAdultFilters: true,
    infiniteScrolling: true,
    automaticSeedSorting: true,
    debugLogging: false,
  });
  const SETTING_LABELS = Object.freeze({
    hideAdultContent: 'Hide adult content',
    respectExplicitAdultFilters: 'Respect explicit adult filters',
    infiniteScrolling: 'Infinite scrolling',
    automaticSeedSorting: 'Automatically sort by seeds',
    debugLogging: 'Debug logging',
  });
  const RESULT_ROW_SELECTORS = [
    '[data-torrent-id]',
    'tr.lista2',
    'table.lista2t > tbody > tr:not(:first-child)',
    '.torrent-item',
  ];

  let settings = { ...DEFAULT_SETTINGS };
  let menuIds = [];
  let menusRegistered = false;

  const logger = {
    debug: (...values) => settings.debugLogging && console.debug(PREFIX, ...values),
    info: (...values) => settings.debugLogging && console.info(PREFIX, ...values),
    warn: (...values) => settings.debugLogging && console.warn(PREFIX, ...values),
    error: (...values) => console.error(PREFIX, ...values),
  };

  const resolveApi = (scope = globalThis) => {
    const modern = scope.GM ?? {};
    const legacy = {
      getValue: scope.GM_getValue,
      setValue: scope.GM_setValue,
      deleteValue: scope.GM_deleteValue,
      registerMenuCommand: scope.GM_registerMenuCommand,
      unregisterMenuCommand: scope.GM_unregisterMenuCommand,
    };
    const resolve = (name) =>
      typeof modern[name] === 'function'
        ? modern[name].bind(modern)
        : typeof legacy[name] === 'function'
          ? legacy[name].bind(scope)
          : undefined;

    return {
      getValue: async (key, fallback) => (resolve('getValue') ?? (() => fallback))(key, fallback),
      setValue: async (key, value) => (resolve('setValue') ?? (() => undefined))(key, value),
      deleteValue: async (key) => (resolve('deleteValue') ?? (() => undefined))(key),
      registerMenuCommand: resolve('registerMenuCommand'),
      unregisterMenuCommand: resolve('unregisterMenuCommand'),
    };
  };

  const normaliseSettings = (value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...DEFAULT_SETTINGS };
    return Object.fromEntries(
      Object.entries(DEFAULT_SETTINGS).map(([key, fallback]) => [
        key,
        typeof value[key] === 'boolean' ? value[key] : fallback,
      ]),
    );
  };

  const loadSettings = async (api = resolveApi()) => {
    try {
      return normaliseSettings(await api.getValue(SETTINGS_KEY, DEFAULT_SETTINGS));
    } catch (error) {
      logger.error('Could not load settings; using defaults.', error);
      return { ...DEFAULT_SETTINGS };
    }
  };

  const saveSettings = async (nextSettings, api = resolveApi()) => {
    const value = normaliseSettings(nextSettings);
    await api.setValue(SETTINGS_KEY, value);
    return value;
  };

  const resetSettings = async (api = resolveApi()) => {
    await api.deleteValue(SETTINGS_KEY);
    return { ...DEFAULT_SETTINGS };
  };

  const unregisterMenus = async (api) => {
    if (!api.unregisterMenuCommand) {
      return;
    }
    await Promise.all(
      menuIds.map(async (id) => {
        try {
          await api.unregisterMenuCommand(id);
        } catch (error) {
          logger.warn('Could not unregister menu command.', error);
        }
      }),
    );
    menuIds = [];
    menusRegistered = false;
  };

  const registerMenus = async (onChange = () => globalThis.location?.reload()) => {
    const api = resolveApi();
    if (!api.registerMenuCommand) return;
    if (menusRegistered && !api.unregisterMenuCommand) return;
    await unregisterMenus(api);

    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      const state = settings[key] ? 'Enabled' : 'Disabled';
      const id = await api.registerMenuCommand(`${SETTING_LABELS[key]}: ${state}`, async () => {
        settings = await saveSettings({ ...settings, [key]: !settings[key] }, api);
        await registerMenus(onChange);
        onChange(key, settings[key]);
      });
      if (id !== undefined) menuIds.push(id);
    }

    const resetId = await api.registerMenuCommand('Reset settings to defaults', async () => {
      settings = await resetSettings(api);
      await registerMenus(onChange);
      onChange('reset', settings);
    });
    if (resetId !== undefined) menuIds.push(resetId);
    menusRegistered = true;
  };

  const text = (element) => element?.textContent?.trim() ?? '';
  const isAdultLabel = (value) => /(^|\W)(adult|xxx|porn)(\W|$)/i.test(value ?? '');

  const categoryEvidence = (row) => {
    const category = row.querySelector(
      '[data-category], [data-category-name], .category, td:nth-child(1) a, td:nth-child(1) img',
    );
    if (!category) return '';
    return [
      category.dataset.category,
      category.dataset.categoryName,
      category.getAttribute('alt'),
      category.getAttribute('title'),
      category.getAttribute('aria-label'),
      text(category),
    ]
      .filter(Boolean)
      .join(' ');
  };

  const isAdultRow = (row) => isAdultLabel(categoryEvidence(row));

  const hasExplicitAdultFilter = (url = new URL(globalThis.location.href), root = document) => {
    const categoryParameters = ['category', 'categories', 'cat'];
    const selectedValues = categoryParameters.flatMap((name) => url.searchParams.getAll(name));
    if (selectedValues.length === 0) return false;

    const selectedControls = [...root.querySelectorAll('option:checked, [aria-checked="true"]')];
    return selectedControls.some((control) => {
      const value = control.getAttribute('value');
      return (
        selectedValues.some((selected) => selected.split(',').includes(value)) &&
        isAdultLabel(text(control))
      );
    });
  };

  const findResultRows = (root = document) => {
    for (const selector of RESULT_ROW_SELECTORS) {
      const rows = [...root.querySelectorAll(selector)];
      if (rows.length > 0) return rows;
    }
    return [];
  };

  const filterRows = (
    root = document,
    currentSettings = settings,
    url = new URL(globalThis.location.href),
  ) => {
    if (!currentSettings.hideAdultContent) return 0;
    if (currentSettings.respectExplicitAdultFilters && hasExplicitAdultFilter(url, root)) return 0;
    let removed = 0;
    for (const row of findResultRows(root)) {
      if (isAdultRow(row)) {
        row.remove();
        removed += 1;
      }
    }
    logger.debug('Filtered adult results.', { removed });
    return removed;
  };

  const observeInsertedRows = (root = document) => {
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) filterRows(node.parentElement ?? root);
        }
      }
    });
    observer.observe(root.body ?? root, { childList: true, subtree: true });
    return observer;
  };

  const torrentKey = (row) => {
    if (row.dataset.torrentId) return `id:${row.dataset.torrentId}`;
    const link = row.querySelector('a[href*="/torrent/"]') ?? row.querySelector('a[href]');
    if (!link) return `html:${row.textContent.trim()}`;
    try {
      return `url:${new URL(link.getAttribute('href'), globalThis.location.href).pathname}`;
    } catch {
      return `href:${link.getAttribute('href')}`;
    }
  };

  const findNextPageUrl = (root = document, currentUrl = new URL(globalThis.location.href)) => {
    const candidates = [
      root.querySelector('a[rel~="next"]'),
      root.querySelector('a.next, .pagination-next a'),
      ...[...root.querySelectorAll('.pagination a, .pager a, a')].filter((link) =>
        /^(next|›|»|>)$/i.test(text(link)),
      ),
    ].filter(Boolean);
    for (const link of candidates) {
      try {
        const url = new URL(link.getAttribute('href'), currentUrl);
        if (url.origin === currentUrl.origin && url.href !== currentUrl.href) {
          for (const [key, value] of currentUrl.searchParams) {
            if (key !== 'page' && !url.searchParams.has(key)) url.searchParams.append(key, value);
          }
          return url;
        }
      } catch {
        // Ignore malformed pagination links.
      }
    }
    return null;
  };

  const sanitiseRow = (row, destinationDocument = document) => {
    const clone = destinationDocument.importNode(row, true);
    clone.querySelectorAll('script, style, iframe, object, embed').forEach((node) => node.remove());
    for (const element of [clone, ...clone.querySelectorAll('*')]) {
      for (const attribute of [...element.attributes]) {
        const name = attribute.name.toLowerCase();
        const value = attribute.value.trim().toLowerCase();
        if (
          name.startsWith('on') ||
          ((name === 'href' || name === 'src') && value.startsWith('javascript:'))
        ) {
          element.removeAttribute(attribute.name);
        }
      }
    }
    return clone;
  };

  const appendUniqueRows = (source, destination, seen = new Set()) => {
    let appended = 0;
    for (const row of findResultRows(source)) {
      const key = torrentKey(row);
      if (seen.has(key)) continue;
      seen.add(key);
      destination.append(sanitiseRow(row, destination.ownerDocument));
      appended += 1;
    }
    filterRows(destination);
    return appended;
  };

  const resultContainer = (root = document) => {
    const container = root.querySelector(
      'table.lista2t > tbody, [data-results], .torrent-list, #torrent-results',
    );
    if (container?.tagName === 'TABLE') return container.tBodies[0] ?? container;
    return container;
  };

  const createPaginationController = ({
    root = document,
    fetchPage = (url) => fetch(url, { mode: 'same-origin', credentials: 'same-origin' }),
    wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  } = {}) => {
    const destination = resultContainer(root);
    let nextUrl = findNextPageUrl(root);
    let ended = !nextUrl;
    let inFlight = null;
    const requested = new Set();
    const seen = new Set(findResultRows(root).map(torrentKey));
    const parser = new DOMParser();

    const loadNext = async () => {
      if (ended || !nextUrl) return { status: 'end', appended: 0 };
      if (inFlight) return inFlight;
      if (nextUrl.origin !== globalThis.location.origin) {
        ended = true;
        return { status: 'blocked-origin', appended: 0 };
      }
      if (requested.has(nextUrl.href)) return { status: 'duplicate-request', appended: 0 };

      const requestedUrl = nextUrl;
      requested.add(requestedUrl.href);
      inFlight = (async () => {
        await wait(250);
        try {
          logger.debug('Loading next page.', requestedUrl.href);
          const response = await fetchPage(requestedUrl.href);
          if (!response.ok) throw new Error(`Request failed with HTTP ${response.status}`);
          const page = parser.parseFromString(await response.text(), 'text/html');
          const following = findNextPageUrl(page, requestedUrl);
          const appended = destination ? appendUniqueRows(page, destination, seen) : 0;
          nextUrl = following;
          ended = !following;
          return { status: ended ? 'end' : 'loaded', appended };
        } catch (error) {
          requested.delete(requestedUrl.href);
          logger.error('Could not load the next page.', error);
          throw error;
        } finally {
          inFlight = null;
        }
      })();
      return inFlight;
    };

    return {
      loadNext,
      get ended() {
        return ended;
      },
      get requested() {
        return new Set(requested);
      },
    };
  };

  const enableInfiniteScrolling = (root = document) => {
    const nativePagination = root.querySelector('.pagination, .pager');
    if (!resultContainer(root) || !findNextPageUrl(root)) return null;

    const status = root.createElement('div');
    status.id = 'rargb-enhanced-scroll-status';
    status.setAttribute('role', 'status');
    status.style.cssText = 'padding:12px;text-align:center;font-size:.9em;opacity:.75';
    status.textContent = 'Scroll for more results';
    (nativePagination ?? resultContainer(root)).after(status);
    const controller = createPaginationController({ root });
    let retryButton = null;

    const observer = new IntersectionObserver(
      async (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        status.textContent = 'Loading more results…';
        retryButton?.remove();
        try {
          const result = await controller.loadNext();
          status.textContent =
            result.status === 'end' ? 'All results loaded' : 'Scroll for more results';
          if (controller.ended) observer.disconnect();
        } catch {
          status.textContent = 'Could not load more results. ';
          retryButton = root.createElement('button');
          retryButton.type = 'button';
          retryButton.textContent = 'Retry';
          retryButton.addEventListener('click', async () => {
            retryButton.disabled = true;
            try {
              await controller.loadNext();
              status.textContent = controller.ended
                ? 'All results loaded'
                : 'Scroll for more results';
              retryButton.remove();
            } catch {
              retryButton.disabled = false;
            }
          });
          status.append(retryButton);
        }
      },
      { rootMargin: '500px 0px' },
    );
    observer.observe(status);
    return { controller, observer, status, nativePagination };
  };

  const seedSortLink = (root = document) => {
    const links = [...root.querySelectorAll('a[href]')];
    return (
      links.find((link) => {
        const evidence = [
          text(link),
          link.title,
          link.dataset.sort,
          link.getAttribute('aria-label'),
        ]
          .filter(Boolean)
          .join(' ');
        if (!/seed(ers?)?/i.test(evidence)) return false;
        const target = new URL(link.getAttribute('href'), globalThis.location.href);
        const direction = target.searchParams.get('order') ?? target.searchParams.get('direction');
        return (
          /^(desc|descending)$/i.test(direction ?? '') ||
          /desc(ending)?|highest|down/i.test(evidence)
        );
      }) ?? null
    );
  };

  const seedSortDecision = ({
    root = document,
    url = new URL(globalThis.location.href),
    storage = globalThis.sessionStorage,
  } = {}) => {
    if (storage?.getItem(MANUAL_SORT_KEY) === 'true') return { action: 'respect-manual' };
    const link = seedSortLink(root, url);
    if (!link) return { action: 'unavailable' };
    const target = new URL(link.getAttribute('href'), url);
    if (target.origin !== url.origin) return { action: 'blocked-origin' };
    for (const [key, value] of url.searchParams) {
      if (
        !['page', 'sort', 'order', 'by', 'direction'].includes(key) &&
        !target.searchParams.has(key)
      ) {
        target.searchParams.append(key, value);
      }
    }

    const sortKeys = ['sort', 'order', 'by'];
    const currentSort = sortKeys.map((key) => url.searchParams.get(key)).find(Boolean);
    const targetSort = sortKeys.map((key) => target.searchParams.get(key)).find(Boolean);
    if (currentSort && currentSort !== targetSort) {
      storage?.setItem(MANUAL_SORT_KEY, 'true');
      return { action: 'respect-manual' };
    }
    if (target.href === url.href) return { action: 'already-sorted' };
    return { action: 'redirect', url: target };
  };

  const initialise = async () => {
    settings = await loadSettings();
    logger.debug('Initialising.', settings);
    await registerMenus();
    filterRows();
    observeInsertedRows();

    if (settings.automaticSeedSorting) {
      const decision = seedSortDecision();
      logger.debug('Seed sorting decision.', decision.action);
      if (decision.action === 'redirect') {
        globalThis.location.assign(decision.url.href);
        return;
      }
    }
    if (settings.infiniteScrolling) enableInfiniteScrolling();
  };

  const testApi = {
    DEFAULT_SETTINGS,
    appendUniqueRows,
    categoryEvidence,
    createPaginationController,
    filterRows,
    findNextPageUrl,
    findResultRows,
    hasExplicitAdultFilter,
    isAdultRow,
    loadSettings,
    normaliseSettings,
    resetSettings,
    resolveApi,
    sanitiseRow,
    saveSettings,
    seedSortDecision,
    torrentKey,
  };

  if (globalThis.__RARGB_ENHANCED_TEST__) {
    globalThis.__RARGB_ENHANCED_TEST_API__ = testApi;
  } else {
    initialise().catch((error) => logger.error('Initialisation failed.', error));
  }
})();
