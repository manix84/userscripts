// ==UserScript==
// @name         RARGB Enhanced
// @namespace    https://github.com/manix84/userscripts
// @version      0.2.1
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
// @homepageURL  https://manix84.github.io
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
    thumbnailMode: 'click',
    minimumSeeders: 0,
    manualPagination: false,
  });
  const SETTING_LABELS = Object.freeze({
    hideAdultContent: 'Hide adult content',
    respectExplicitAdultFilters: 'Respect explicit adult filters',
    infiniteScrolling: 'Infinite scrolling',
    automaticSeedSorting: 'Automatically sort by seeds',
    debugLogging: 'Debug logging',
    manualPagination: 'Load more button mode',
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
    const modern = (scope === globalThis && typeof GM !== 'undefined' ? GM : scope.GM) ?? {};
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
        key === 'thumbnailMode' && ['off', 'click', 'always'].includes(value[key])
          ? value[key]
          : key === 'minimumSeeders' && Number.isSafeInteger(value[key]) && value[key] >= 0
            ? value[key]
            : typeof fallback === 'boolean' && typeof value[key] === 'boolean'
              ? value[key]
              : fallback,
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

    for (const key of Object.keys(SETTING_LABELS)) {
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
  const isAdultLabel = (value) =>
    /(^|\W)(adult|xxx|porn)(\W|$)/i.test(value ?? '') &&
    !/\b(?:non|no|not)[\s-]+(?:adult|xxx|porn)\b/i.test(value ?? '');

  const categoryEvidence = (row) => {
    const table = row.closest('table');
    const headers = [...(table?.rows[0]?.cells ?? [])];
    const index = headers.findIndex((cell) => text(cell) === 'Category');
    const category = row.cells?.[index];
    const title = row.cells?.[1];
    const metadata = [
      ...row.querySelectorAll('[data-category], [data-category-name], .category'),
    ].filter((element) => element !== title && !title?.contains(element));
    const sources = [row, category, row.cells?.[0], ...metadata];
    sources.push(...(category?.querySelectorAll('a, img') ?? []));
    if (index > 0 || row.cells?.[0]?.querySelector('img')) {
      sources.push(...(row.cells?.[0]?.querySelectorAll('a, img') ?? []));
    }
    return [...new Set(sources.filter(Boolean))]
      .map((element) =>
        [
          element.dataset.category,
          element.dataset.categoryName,
          element.getAttribute('alt'),
          element.getAttribute('title'),
          element.getAttribute('aria-label'),
          element === row ? '' : text(element),
        ]
          .filter(Boolean)
          .join(' '),
      )
      .filter(isAdultLabel)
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
    const table = findResultsTable(root);
    return [...(table?.rows ?? [])].filter(
      (row) =>
        root.contains(row) &&
        row.cells[0]?.tagName === 'TD' &&
        row.cells.length >= 7 &&
        row.cells[1]?.querySelector('a[href]'),
    );
  };

  const findResultsTable = (root) => {
    const tables = [root.closest?.('table'), ...root.querySelectorAll('table')].filter(Boolean);
    return tables.find((table) => {
      const labels = [...(table.rows[0]?.cells ?? [])].map((cell) => text(cell));
      return labels[0] === 'Cat.' && labels[1] === 'File' && labels.includes('S.');
    });
  };

  const enhanceRows = (root = document, preferences = settings) => {
    for (const row of findResultRows(root)) {
      const headers = row.closest('table')?.rows[0]?.cells;
      const index = [...(headers ?? [])].findIndex((cell) =>
        /^(S\.|Seeds|Seeders)$/i.test(text(cell)),
      );
      const seedCell = row.querySelector('[data-seeders]') ?? row.cells?.[index];
      const count = (row.dataset.seeders ?? seedCell?.dataset.seeders ?? text(seedCell))
        .trim()
        .replace(/,/g, '');
      if (/^\d+$/.test(count) && Number(count) < preferences.minimumSeeders) {
        row.hidden = true;
        row.dataset.rargbSeedHidden = '';
      } else if ('rargbSeedHidden' in row.dataset) {
        row.hidden = false;
        delete row.dataset.rargbSeedHidden;
      }

      const icon = row.cells?.[0]?.querySelector('img');
      if (!icon || row.querySelector('[data-rargb-preview]') || preferences.thumbnailMode === 'off')
        continue;
      const source = row.matches('[data-thumbnail], [data-preview]')
        ? row
        : row.querySelector('[data-thumbnail], [data-preview]');
      const url = sameOriginUrl(
        source?.dataset.thumbnail || source?.dataset.preview,
        new URL(location.href),
      );
      if (!url) continue;
      const control = document.createElement('span');
      control.dataset.rargbPreview = '';
      const show = () => {
        const image = document.createElement('img');
        image.src = url.href;
        image.alt = 'Result thumbnail';
        image.loading = 'lazy';
        image.style.cssText = 'max-width:90px;max-height:90px;vertical-align:middle';
        control.replaceChildren(image);
      };
      if (preferences.thumbnailMode === 'always') show();
      else {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Preview';
        button.addEventListener('click', show);
        control.append(button);
      }
      (icon.closest('a') ?? icon).after(control);
    }
  };

  const filterRows = (
    root = document,
    currentSettings = settings,
    url = new URL(globalThis.location.href),
  ) => {
    if (!currentSettings.hideAdultContent) return 0;
    if (
      currentSettings.respectExplicitAdultFilters &&
      hasExplicitAdultFilter(url, root.ownerDocument ?? root)
    )
      return 0;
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
      if (
        !mutations.some(({ addedNodes }) =>
          [...addedNodes].some(
            (node) =>
              node.nodeType === Node.ELEMENT_NODE &&
              (node.matches('tr, [data-torrent-id], .torrent-item') ||
                node.querySelector('tr, [data-torrent-id], .torrent-item')),
          ),
        )
      )
        return;
      filterRows(root);
      enhanceRows(root);
    });
    observer.observe(root.body ?? root, { childList: true, subtree: true });
    return observer;
  };

  const torrentKey = (row) => {
    if (row.dataset.torrentId) return `id:${row.dataset.torrentId}`;
    const link =
      row.querySelector('a[href*="/torrent/"]') ??
      row.cells?.[1]?.querySelector('a[href]') ??
      row.querySelector('a[href]');
    if (!link) return `html:${row.textContent.trim()}`;
    try {
      const url = new URL(link.getAttribute('href'), globalThis.location.href);
      return `url:${url.pathname}${url.search}`;
    } catch {
      return `href:${link.getAttribute('href')}`;
    }
  };

  const sameOriginUrl = (href, base) => {
    if (!href) return null;
    try {
      const url = new URL(href, base);
      return url.origin === base.origin &&
        /^https?:$/.test(url.protocol) &&
        !url.username &&
        !url.password
        ? url
        : null;
    } catch {
      return null;
    }
  };

  const numberedPagination = (root, currentUrl, knownPage) => {
    let best = { page: knownPage, links: new Map() };
    for (const link of root.querySelectorAll('a[href]')) {
      if (!/^\d+$/.test(text(link))) continue;
      let pager = link.parentElement;
      while (pager && !pager.matches('body, html')) {
        if (/^Pages:\s*\d/i.test(text(pager))) {
          const links = new Map();
          let linkedPage;
          for (const item of pager.querySelectorAll('a[href]')) {
            if (!/^\d+$/.test(text(item))) continue;
            const href = item.getAttribute('href').trim();
            if (href.startsWith('#')) continue;
            const url = sameOriginUrl(href, currentUrl);
            if (!url) continue;
            const number = Number(text(item));
            links.set(number, url);
            if (
              url.pathname === currentUrl.pathname &&
              url.search &&
              [...url.searchParams].every(([key, value]) =>
                currentUrl.searchParams.getAll(key).includes(value),
              )
            ) {
              linkedPage = number;
            }
          }
          const current = [
            ...pager.querySelectorAll(
              '[aria-current="page"], .active, .current, span, strong, b, button[disabled]',
            ),
          ].find(
            (item) =>
              /^\d+$/.test(text(item)) &&
              (item.matches('[aria-current="page"], .active, .current') || !item.closest('a')),
          );
          const page =
            knownPage ??
            (Number(text(current)) ||
              linkedPage ||
              Number(currentUrl.searchParams.get('page')) ||
              1);
          if (links.size > best.links.size) best = { page, links };
          break;
        }
        pager = pager.parentElement;
      }
    }
    return best;
  };

  const paginationUrl = (url, currentUrl) => {
    if (!url) return null;
    const next = new URL(url);
    for (const key of new Set(currentUrl.searchParams.keys())) {
      if (key === 'page' || next.searchParams.has(key)) continue;
      for (const value of currentUrl.searchParams.getAll(key)) next.searchParams.append(key, value);
    }
    next.hash = '';
    const current = new URL(currentUrl);
    current.hash = '';
    current.searchParams.sort();
    const comparison = new URL(next);
    comparison.searchParams.sort();
    return comparison.href === current.href ? null : next;
  };

  const findNextPageUrl = (
    root = document,
    currentUrl = new URL(globalThis.location.href),
    numbered = numberedPagination(root, currentUrl),
  ) => {
    const candidates = [
      root.querySelector('a[rel~="next"]'),
      root.querySelector('a.next, .pagination-next a'),
      ...[...root.querySelectorAll('.pagination a, .pager a, a')].filter((link) =>
        /^(next|›|»|>)$/i.test(text(link)),
      ),
    ].filter(Boolean);
    return (
      paginationUrl(numbered.links.get(numbered.page + 1), currentUrl) ??
      candidates
        .map((link) =>
          paginationUrl(sameOriginUrl(link.getAttribute('href'), currentUrl), currentUrl),
        )
        .find(Boolean) ??
      null
    );
  };

  const sanitiseRow = (row, destinationDocument = document) => {
    const clone = destinationDocument.importNode(row, true);
    clone
      .querySelectorAll('script, style, iframe, object, embed, svg, math, form, link, meta, base')
      .forEach((node) => node.remove());
    for (const element of [clone, ...clone.querySelectorAll('*')]) {
      for (const attribute of [...element.attributes]) {
        const name = attribute.name.toLowerCase();
        const value = attribute.value
          .replace(/[\t\n\r]/g, '')
          .trim()
          .toLowerCase();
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
    enhanceRows(destination);
    return appended;
  };

  const resultContainer = (root = document) => {
    const container = root.querySelector(
      'table.lista2t > tbody, [data-results], .torrent-list, #torrent-results',
    );
    const results = container ?? findResultsTable(root);
    return results?.tagName === 'TABLE' ? (results.tBodies[0] ?? results) : results;
  };

  const createPaginationController = ({
    root = document,
    fetchPage = (url) => fetch(url, { mode: 'same-origin', credentials: 'same-origin' }),
    wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  } = {}) => {
    const destination = resultContainer(root);
    const initialUrl = new URL(location.href);
    initialUrl.hash = '';
    const initialPager = numberedPagination(root, initialUrl);
    const numberedLinks = initialPager.links;
    let nextUrl = findNextPageUrl(root, initialUrl, initialPager);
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
          if (!resultContainer(page) && !findResultRows(page).length)
            throw new Error('Results table missing from the fetched page.');
          const knownPage = [...numberedLinks].find(
            ([, url]) =>
              url.href === requestedUrl.href || paginationUrl(url, requestedUrl) === null,
          )?.[0];
          const pager = numberedPagination(page, requestedUrl, knownPage);
          const candidates = [
            findNextPageUrl(page, requestedUrl, pager),
            paginationUrl(numberedLinks.get(pager.page + 1), requestedUrl),
          ].filter(Boolean);
          const following = candidates.find(
            (url) => url.href !== initialUrl.href && !requested.has(url.href),
          );
          if (
            !following &&
            (candidates.length > 0 ||
              [...numberedLinks.keys(), ...pager.links.keys()].some(
                (number) => number > pager.page,
              ))
          ) {
            throw new Error('Could not resolve the next advertised results page.');
          }
          for (const [number, url] of pager.links) numberedLinks.set(number, url);
          const appended = destination ? appendUniqueRows(page, destination, seen) : 0;
          nextUrl = following;
          ended = !nextUrl;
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

  const enableInfiniteScrolling = (root = document, preferences = settings, options = {}) => {
    const container = resultContainer(root);
    if (!container || !findNextPageUrl(root)) return null;

    const panel = root.createElement('div');
    panel.id = 'rargb-enhanced-scroll-status';
    panel.style.cssText = 'padding:12px;text-align:center';
    const status = root.createElement('span');
    status.setAttribute('role', 'status');
    const button = root.createElement('button');
    button.type = 'button';
    button.textContent = 'Load more';
    panel.append(status, ' ', button);
    (container.closest('table') ?? container).after(panel);

    const controller = createPaginationController({ root, ...options });
    const load = async () => {
      if (button.disabled) return;
      observer?.unobserve(panel);
      button.disabled = true;
      status.textContent = 'Loading more results…';
      try {
        await controller.loadNext();
        if (controller.ended) {
          status.textContent = 'All results loaded';
          button.hidden = true;
          return;
        }
        status.textContent = '';
        button.textContent = 'Load more';
        observer?.observe(panel);
      } catch {
        status.textContent = 'Could not load more results.';
        button.textContent = 'Retry';
      } finally {
        button.disabled = false;
      }
    };
    const observer =
      !preferences.manualPagination && typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(
            (entries) => {
              if (entries.some((entry) => entry.isIntersecting)) void load();
            },
            { rootMargin: '500px 0px' },
          )
        : null;
    button.addEventListener('click', load);
    observer?.observe(panel);
    return { controller, observer, status };
  };

  const addResultPreferences = () => {
    const container = resultContainer();
    if (!container) return;
    const panel = document.createElement('form');
    panel.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:8px 0';
    const field = (caption, input) => {
      const label = document.createElement('label');
      label.append(caption, ' ', input);
      panel.append(label);
    };
    const thumbnails = document.createElement('select');
    for (const [value, label] of [
      ['off', 'Off'],
      ['click', 'On click'],
      ['always', 'Always show'],
    ]) {
      thumbnails.add(new Option(label, value));
    }
    thumbnails.value = settings.thumbnailMode;
    field('Thumbnails', thumbnails);
    const seeders = document.createElement('input');
    seeders.type = 'number';
    seeders.min = '0';
    seeders.step = '1';
    seeders.required = true;
    seeders.value = String(settings.minimumSeeders);
    seeders.style.width = '6em';
    field('Minimum seeders (0 = off)', seeders);
    const pagination = document.createElement('select');
    for (const [value, label] of [
      ['auto', 'Automatic'],
      ['manual', 'Load more button'],
      ['off', 'Native pages'],
    ]) {
      pagination.add(new Option(label, value));
    }
    pagination.value = settings.infiniteScrolling
      ? settings.manualPagination
        ? 'manual'
        : 'auto'
      : 'off';
    field('Pagination', pagination);
    const save = document.createElement('button');
    save.textContent = 'Apply';
    panel.append(save);
    panel.addEventListener('submit', async (event) => {
      event.preventDefault();
      save.disabled = true;
      try {
        await saveSettings({
          ...settings,
          thumbnailMode: thumbnails.value,
          minimumSeeders: seeders.valueAsNumber,
          infiniteScrolling: pagination.value !== 'off',
          manualPagination: pagination.value === 'manual',
        });
        location.reload();
      } catch {
        save.disabled = false;
        save.textContent = 'Retry saving';
      }
    });
    (container.closest('table') ?? container).before(panel);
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
    await registerMenus().catch((error) =>
      logger.warn('Could not register settings menus.', error),
    );
    filterRows();
    enhanceRows();
    addResultPreferences();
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
    enableInfiniteScrolling,
    enhanceRows,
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
