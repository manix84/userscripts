// ==UserScript==
// @name         RARGB Enhanced
// @namespace    https://github.com/manix84/userscripts
// @version      0.4.0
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
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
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
  const SORT_ATTEMPT_KEY = 'rargb-enhanced:sort-attempt';
  const DEFAULT_SETTINGS = Object.freeze({
    hideAdultContent: true,
    respectExplicitAdultFilters: true,
    infiniteScrolling: true,
    sortField: 'seeders',
    sortDirection: 'desc',
    debugLogging: false,
    thumbnailMode: 'click',
    thumbnailAction: 'modal',
    thumbnailZoom: 'click',
    downloadMagnet: false,
    downloadTorrent: false,
    highlightPacks: true,
    minimumSeeders: 0,
    manualPagination: false,
  });
  const SETTING_LABELS = Object.freeze({
    hideAdultContent: 'Hide adult content',
    respectExplicitAdultFilters: 'Respect explicit adult filters',
    infiniteScrolling: 'Infinite scrolling',
    debugLogging: 'Debug logging',
    manualPagination: 'Load more button mode',
    downloadMagnet: 'Show magnet icon',
    downloadTorrent: 'Show .torrent icon',
    highlightPacks: 'Highlight likely packs',
  });
  const RESULT_ROW_SELECTORS = [
    '[data-torrent-id]',
    'tr.lista2',
    'table.lista2t > tbody > tr:not(:first-child)',
    '.torrent-item',
  ];

  let settings = { ...DEFAULT_SETTINGS };
  let packsOnly = false;
  const PACK_RELOAD_KEY = 'rargbEnhancedPacksOnReload';
  const MAX_PACK_PAGES_PER_BATCH = 5;
  const PAGE_RETRY_WINDOW_MS = 300_000;
  const hiddenByScript = new WeakSet();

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
    };
  };

  const normaliseSettings = (value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...DEFAULT_SETTINGS };
    const choices = {
      thumbnailMode: ['off', 'click', 'always'],
      thumbnailAction: ['modal', 'detail', 'none'],
      thumbnailZoom: ['click', 'hover', 'off'],
      sortDirection: ['asc', 'desc'],
    };
    return Object.fromEntries(
      Object.entries(DEFAULT_SETTINGS).map(([key, fallback]) => [
        key,
        choices[key]?.includes(value[key])
          ? value[key]
          : key === 'sortField'
            ? typeof value.sortField === 'string' && /^[a-z0-9_-]{1,40}$/i.test(value.sortField)
              ? value.sortField.toLowerCase()
              : value.automaticSeedSorting === false
                ? 'site'
                : fallback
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

  const registerSettingsMenu = async (openSettings, api = resolveApi()) => {
    if (openSettings) await api.registerMenuCommand?.('Open RARGB Enhanced settings', openSettings);
  };

  const text = (element) => element?.textContent?.trim() ?? '';
  const nativeCells = (row) =>
    [...(row?.cells ?? [])].filter(
      (cell) => !cell.matches('[data-rargb-thumb], [data-rargb-downloads]'),
    );
  const titleCell = (row) => nativeCells(row)[1];
  const labelledCell = (row, label) => {
    const index = nativeCells(row.closest('table')?.rows[0]).findIndex(
      (cell) => text(cell) === label,
    );
    return nativeCells(row)[index];
  };
  const isAdultLabel = (value) =>
    /(^|\W)(adult|xxx|porn)(\W|$)/i.test(value ?? '') &&
    !/\b(?:non|no|not)[\s-]+(?:adult|xxx|porn)\b/i.test(value ?? '');

  const categoryEvidence = (row) => {
    const category = labelledCell(row, 'Category');
    const title = titleCell(row);
    const metadata = [
      ...row.querySelectorAll('[data-category], [data-category-name], .category'),
    ].filter((element) => element !== title && !title?.contains(element));
    const sources = [row, category, row.cells?.[0], ...metadata];
    sources.push(...(category?.querySelectorAll('a, img') ?? []));
    if (category || row.cells?.[0]?.querySelector('img')) {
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

  const packKind = (row) => {
    const category = text(labelledCell(row, 'Category'));
    const title = text(titleCell(row)?.querySelector('a[href]')).replace(/[._]/g, ' ');
    if (/^(?:tv|television)(?:\b|\/)/i.test(category)) {
      if (/\bS\d{1,2}[\s-]*E\d|\b\d{1,2}x\d|\bepisode\s+\d/i.test(title)) return null;
      if (
        /\b(?:S\d{1,2}|season\s+\d{1,2}|complete\s+(?:series|seasons?)|(?:series|season)\s+pack|all\s+seasons)\b/i.test(
          title,
        )
      )
        return 'tv';
    }
    if (
      /^(?:movies?|films?)(?:\b|\/)/i.test(category) &&
      !/^(?:the\s+)?(?:collection|trilogy|quadrilogy)\s*(?:\(\d{4}\)|\d{4}|$)/i.test(title) &&
      /\b(?:collection|trilogy|quadrilogy|(?:movie|film)\s+pack)\b/i.test(title)
    )
      return 'movie';
    return null;
  };

  const updateRowVisibility = (row) => {
    const hide =
      row.hasAttribute('data-rargb-seed-hidden') || row.hasAttribute('data-rargb-pack-hidden');
    if (hide && !row.hidden) {
      row.hidden = true;
      hiddenByScript.add(row);
    } else if (!hide && hiddenByScript.delete(row)) {
      row.hidden = false;
    }
  };

  const highlightPackRow = (row, enabled) => {
    if (!enabled) {
      delete row.dataset.rargbPackHighlight;
      row.style.removeProperty('--rargb-pack-background');
      return;
    }
    if ('rargbPackHighlight' in row.dataset) return;

    const cell = titleCell(row);
    const original = [cell, row]
      .filter(Boolean)
      .map((element) => getComputedStyle(element).backgroundColor)
      .map((colour) => colour.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/))
      .find(Boolean);
    const channels = original
      ? original.slice(1).map(Number)
      : row.rowIndex % 2
        ? [228, 241, 249]
        : [220, 236, 247];
    const min = Math.min(...channels);
    const max = Math.max(...channels);
    // A 135° hue with the original minimum and maximum channels retains HSL saturation and lightness.
    row.style.setProperty(
      '--rargb-pack-background',
      `rgb(${min}, ${max}, ${Math.round(min + (max - min) / 4)})`,
    );
    row.dataset.rargbPackHighlight = '';

    const doc = row.ownerDocument;
    if (!doc.getElementById('rargb-pack-highlight-style')) {
      const style = doc.createElement('style');
      style.id = 'rargb-pack-highlight-style';
      style.textContent =
        'tr[data-rargb-pack-highlight] > td { background-color: var(--rargb-pack-background) !important; }';
      doc.head.append(style);
    }
  };

  const applyPackPreferences = (row, highlight) => {
    const kind = highlight || packsOnly ? packKind(row) : null;
    row.toggleAttribute('data-rargb-pack-hidden', packsOnly && !kind);
    updateRowVisibility(row);
    highlightPackRow(row, Boolean(highlight && kind));
    const badge = row.querySelector('[data-rargb-pack-badge]');
    if (!highlight || !kind) {
      badge?.remove();
      return;
    }
    const link = titleCell(row)?.querySelector('a[href]');
    if (!link) return;
    const label = badge ?? document.createElement('span');
    label.dataset.rargbPackBadge = kind;
    label.textContent = kind === 'tv' ? 'TV pack' : 'Movie pack';
    label.title = 'Likely pack based on the result title and category';
    label.style.cssText =
      'display:inline-block;margin-inline-start:6px;padding:1px 6px;border-radius:4px;background-color:#d2ebda;color:#205834;font-size:.85em;font-weight:600;white-space:nowrap';
    if (!badge) link.after(label);
  };

  const keepPacksForSettingsReload = () => {
    if (!packsOnly) return;
    try {
      history.replaceState({ ...history.state, [PACK_RELOAD_KEY]: location.href }, '');
    } catch {
      // Filtering can still be enabled again after reloading.
    }
  };

  const resetPackFilter = (root = document) => {
    const filter = root.querySelector('#rargb-pack-filter');
    if (!filter?.checked) return;
    filter.checked = false;
    filter.dispatchEvent(new Event('change'));
  };

  const addPackFilter = (root = document) => {
    const container = resultContainer(root);
    if (!container) return;
    const filter = root.createElement('input');
    filter.type = 'checkbox';
    filter.id = 'rargb-pack-filter';
    filter.autocomplete = 'off';
    try {
      const { [PACK_RELOAD_KEY]: previousUrl, ...previousState } = history.state ?? {};
      if (previousUrl) history.replaceState(previousState, '');
      filter.checked = previousUrl === location.href;
    } catch {
      filter.checked = false;
    }
    const label = root.createElement('label');
    label.style.cssText =
      'display:flex;align-items:center;justify-content:flex-end;gap:6px;margin:4px 8px 8px;font:inherit;cursor:pointer';
    label.append('Packs only', filter);
    label.title = 'Show likely TV and movie packs';
    const apply = () => {
      packsOnly = filter.checked;
      for (const row of findResultRows(root)) applyPackPreferences(row, settings.highlightPacks);
    };
    filter.addEventListener('change', apply);
    root
      .querySelector('#searchTorrent')
      ?.addEventListener('submit', () => resetPackFilter(root), { capture: true });
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) resetPackFilter(root);
    });
    (container.closest('table') ?? container).before(label);
    apply();
    return filter;
  };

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
        titleCell(row)?.querySelector('a[href]'),
    );
  };

  const findResultsTable = (root) => {
    const tables = [root.closest?.('table'), ...root.querySelectorAll('table')].filter(Boolean);
    return tables.find((table) => {
      const labels = nativeCells(table.rows[0]).map((cell) => text(cell));
      return labels[0] === 'Cat.' && labels[1] === 'File' && labels.includes('S.');
    });
  };

  const previewUrl = (row) => {
    const title = titleCell(row);
    const candidates = [
      row,
      ...row.querySelectorAll('[data-thumbnail], [data-preview]'),
      ...(title?.querySelectorAll('a, img, [onmouseover]') ?? []),
    ];
    const base = new URL(location.href);
    for (const element of candidates) {
      const hover = element
        .getAttribute('onmouseover')
        ?.replaceAll("\\'", "'")
        .replaceAll('\\"', '"');
      const embeddedImage = hover?.match(
        /<img\b[^<>]*?\ssrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i,
      );
      const linkedImage =
        element.matches('a[href]') &&
        /\.(?:avif|gif|jpe?g|png|webp)(?:[?#]|$)/i.test(element.getAttribute('href'));
      const source =
        element.dataset.thumbnail ||
        element.dataset.preview ||
        (element.matches('img') && (element.dataset.src || element.getAttribute('src'))) ||
        (linkedImage && element.getAttribute('href')) ||
        embeddedImage?.[1] ||
        embeddedImage?.[2] ||
        embeddedImage?.[3];
      if (!source) continue;
      try {
        const url = new URL(source.replaceAll('&amp;', '&'), base);
        if (
          !url.username &&
          !url.password &&
          (url.protocol === 'https:' || sameOriginUrl(url.href, base))
        )
          return url;
      } catch {
        // Ignore malformed preview URLs.
      }
    }
    return null;
  };

  const detailUrl = (row) => {
    const link = titleCell(row)?.querySelector('a[href^="/torrent/"], a[href*="/torrent/"]');
    const url = sameOriginUrl(link?.getAttribute('href'), new URL(location.href));
    return url && /^\/torrent\/[^/]+\.html$/.test(url.pathname) ? url : null;
  };

  const pagePosters = new Map();
  const detailRequests = new Map();
  let detailQueue = Promise.resolve();
  let previewObserver;

  const posterUrl = (value, base) => {
    const url = sameOriginUrl(value, base);
    return url &&
      /\.(?:avif|gif|jpe?g|png|webp)$/i.test(url.pathname) &&
      !url.pathname.startsWith('/static/images/categories/')
      ? url
      : null;
  };

  const downloadLinks = (root, base) => {
    const links = {};
    for (const element of root.querySelectorAll('a[href]')) {
      const href = element.getAttribute('href');
      try {
        const url = new URL(href, base);
        if (
          url.protocol === 'magnet:' &&
          url.searchParams
            .getAll('xt')
            .some(
              (value) =>
                /^urn:btih:(?:[a-f\d]{40}|[a-z2-7]{32})$/i.test(value) ||
                /^urn:btmh:1220[a-f\d]{64}$/i.test(value),
            )
        ) {
          links.downloadMagnet ??= url.href;
          continue;
        }
        if (
          sameOriginUrl(href, base) &&
          (/\.torrent$/i.test(url.pathname) ||
            (/\b(?:download|torrent file)\b/i.test(text(element)) &&
              /(?:^|\/)download(?:[/.]|$)/i.test(url.pathname)))
        ) {
          links.downloadTorrent ??= url.href;
        }
      } catch {
        // Ignore malformed download links.
      }
    }
    return links;
  };

  const detailResources = (url, fetchPage = fetch) => {
    if (!detailRequests.has(url.href)) {
      const request = detailQueue
        .then(async () => {
          const response = await fetchPage(url.href, {
            mode: 'same-origin',
            credentials: 'same-origin',
            redirect: 'error',
            signal: AbortSignal.timeout(12_000),
          });
          if (!response.ok) return null;
          const detail = document.createElement('template');
          detail.innerHTML = await response.text();
          let poster = null;
          for (const element of detail.content.querySelectorAll(
            'meta[property="og:image"], img[src*="/static/movie/"]',
          )) {
            poster = posterUrl(element.getAttribute('content') ?? element.getAttribute('src'), url);
            if (poster) break;
          }
          return { poster, downloads: downloadLinks(detail.content, url) };
        })
        .catch(() => null);
      detailRequests.set(url.href, request);
      detailQueue = request.then(() => undefined);
    }
    return detailRequests.get(url.href);
  };

  let dismissPoster;
  const showFullPoster = (url, trigger, { hover = false } = {}) => {
    dismissPoster?.(false);
    const viewer = document.createElement(hover ? 'div' : 'dialog');
    viewer.className = 'rargb-poster-viewer';
    viewer.setAttribute('aria-label', 'Result thumbnail');
    if (!hover) viewer.setAttribute('open', '');
    viewer.style.cssText =
      'position:absolute;inset:auto;top:0;left:0;margin:0;z-index:2147483647;width:max-content;max-width:calc(100vw - 24px);padding:0;border:0;border-radius:8px;overflow:hidden';
    viewer.style.backgroundColor = '#152235';
    viewer.style.boxShadow = '0 10px 36px #091e3d66';
    viewer.style.setProperty('display', 'block', 'important');
    if (hover) viewer.style.setProperty('pointer-events', 'none', 'important');
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.textContent = '×';
    closeButton.setAttribute('aria-label', 'Close thumbnail');
    closeButton.style.cssText =
      'position:absolute;top:6px;right:6px;z-index:1;width:26px;height:26px;padding:0;border:0;border-radius:50%;color:white;font:20px/26px system-ui;cursor:pointer';
    closeButton.style.backgroundColor = '#152235';
    const poster = document.createElement('img');
    poster.alt = 'Full-size result thumbnail';
    poster.referrerPolicy = 'no-referrer';
    poster.style.cssText =
      'display:block;width:auto;height:auto;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);object-fit:contain;cursor:zoom-out';
    if (hover) poster.style.setProperty('pointer-events', 'none', 'important');
    const thumbnail = trigger.querySelector('img') ?? trigger;
    if (!hover) viewer.append(closeButton);
    viewer.append(poster);
    document.body.append(viewer);

    const position = () => {
      const anchor = thumbnail.getBoundingClientRect();
      viewer.style.left = '0px';
      viewer.style.top = '0px';
      const frame = viewer.getBoundingClientRect();
      const edge = 12;
      const fit = (centre, size, viewport) =>
        Math.max(edge, Math.min(centre - size / 2, viewport - size - edge));
      viewer.style.left = `${fit(anchor.left + anchor.width / 2, frame.width, window.innerWidth) - frame.left}px`;
      viewer.style.top = `${fit(anchor.top + anchor.height / 2, frame.height, window.innerHeight) - frame.top}px`;
    };
    const onOutsideClick = (event) => {
      if (!event.composedPath().includes(viewer) && !event.composedPath().includes(trigger))
        dispose(false);
    };
    const onEscape = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dispose();
      }
    };
    let disposed = false;
    const dispose = (restoreFocus = !hover) => {
      if (disposed) return;
      disposed = true;
      viewer.remove();
      window.removeEventListener('resize', position);
      window.removeEventListener('click', onOutsideClick, true);
      window.removeEventListener('keydown', onEscape, true);
      dismissPoster = undefined;
      if (restoreFocus) trigger.focus({ preventScroll: true });
    };
    dismissPoster = dispose;
    closeButton.addEventListener('click', () => dispose());
    poster.addEventListener('click', () => dispose());
    poster.addEventListener('load', position, { once: true });
    window.addEventListener('resize', position);
    window.addEventListener('click', onOutsideClick, true);
    window.addEventListener('keydown', onEscape, true);
    poster.src = url.href;
    position();
    if (!hover) closeButton.focus({ preventScroll: true });
    return dispose;
  };

  const enableHoverZoom = (target, loadPoster) => {
    let close;
    let activation = 0;
    let hovered = false;
    let focused = false;
    const open = async () => {
      const current = ++activation;
      const poster = await loadPoster();
      if (!poster || current !== activation || !target.isConnected) return;
      close?.(false);
      close = showFullPoster(poster, target, { hover: true });
    };
    const dismiss = () => {
      activation += 1;
      close?.(false);
    };
    const enter = () => {
      if (hovered) return;
      hovered = true;
      if (!focused) void open();
    };
    const leave = () => {
      hovered = false;
      if (!focused) dismiss();
    };
    const inside = (node) => node instanceof Node && target.contains(node);
    target.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'touch') enter();
    });
    target.addEventListener('pointerleave', leave);
    target.addEventListener('mouseover', (event) => {
      if (!inside(event.relatedTarget)) enter();
    });
    target.addEventListener('mousemove', enter, { capture: true });
    target.addEventListener('mouseout', (event) => {
      if (!inside(event.relatedTarget)) leave();
    });
    target.addEventListener('focusin', (event) => {
      if (event.target.matches(':focus-visible')) {
        focused = true;
        if (!hovered) void open();
      }
    });
    target.addEventListener('focusout', (event) => {
      if (!inside(event.relatedTarget)) {
        focused = false;
        if (!hovered) dismiss();
      }
    });
  };

  const addResultColumn = (row, { marker, label, afterCategory = false }) => {
    if (!row.cells || row.querySelector(`[${marker}]`)) return null;
    const headerRow = row.closest('table')?.rows[0];
    if (!headerRow || headerRow === row) return null;
    const nativeHeader = afterCategory ? nativeCells(headerRow)[0] : nativeCells(headerRow).at(-1);
    if (!headerRow.querySelector(`[${marker}]`)) {
      const header = headerRow.insertCell(afterCategory ? 1 : -1);
      header.setAttribute(marker, '');
      header.setAttribute('role', 'columnheader');
      header.className = nativeHeader?.className ?? '';
      header.setAttribute('align', nativeHeader?.getAttribute('align') ?? 'center');
      header.textContent = label;
    }
    const cell = row.insertCell(afterCategory ? 1 : -1);
    cell.setAttribute(marker, '');
    cell.className = row.cells[0].className;
    cell.style.textAlign = 'center';
    return cell;
  };

  // Material Design Icons (Apache-2.0): https://github.com/Templarian/MaterialDesign
  const downloadIconPaths = {
    downloadMagnet:
      'M3,7V13A9,9 0 0,0 12,22A9,9 0 0,0 21,13V7H17V13A5,5 0 0,1 12,18A5,5 0 0,1 7,13V7M17,5H21V2H17M3,5H7V2H3',
    downloadTorrent: 'M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z',
  };

  const addDownloadIcons = (row, preferences) => {
    const actions = [
      ['downloadMagnet', 'Open magnet link'],
      ['downloadTorrent', 'Download .torrent file'],
    ].filter(([key]) => preferences[key]);
    if (!actions.length) return;
    const cell = addResultColumn(row, { marker: 'data-rargb-downloads', label: 'Downloads' });
    if (!cell) return;
    const icons = document.createElement('span');
    icons.style.cssText = 'display:inline-flex;align-items:center;gap:2px;white-space:nowrap';
    cell.append(icons);
    const base = new URL(location.href);
    const local = downloadLinks(row, base);
    const details = detailUrl(row);
    const iconStyle =
      'display:inline-grid;place-items:center;width:24px;height:24px;box-sizing:border-box;font:14px system-ui;text-decoration:none';
    for (const [key, label] of actions) {
      const applyLabel = (element) => {
        const ns = 'http://www.w3.org/2000/svg';
        const icon = document.createElementNS(ns, 'svg');
        icon.setAttribute('viewBox', '0 0 24 24');
        const size = key === 'downloadMagnet' ? '14' : '18';
        icon.setAttribute('width', size);
        icon.setAttribute('height', size);
        icon.setAttribute('fill', 'currentColor');
        icon.setAttribute('aria-hidden', 'true');
        icon.setAttribute('focusable', 'false');
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', downloadIconPaths[key]);
        icon.append(path);
        element.append(icon);
        element.style.cssText = iconStyle;
        for (const [property, value] of [
          ['appearance', 'none'],
          ['background', 'transparent'],
          ['border', '0'],
          ['box-shadow', 'none'],
          ['padding', '0'],
          ['margin', '0'],
        ]) {
          element.style.setProperty(property, value, 'important');
        }
        element.title = label;
        element.setAttribute('aria-label', label);
        return element;
      };
      const nativeLink = (href) => {
        const anchor = applyLabel(document.createElement('a'));
        anchor.href = href;
        if (key === 'downloadTorrent') anchor.download = '';
        return anchor;
      };
      if (local[key]) {
        icons.append(nativeLink(local[key]));
        continue;
      }
      const lookup = applyLabel(document.createElement('span'));
      lookup.setAttribute('role', 'button');
      lookup.setAttribute('aria-disabled', String(!details));
      lookup.tabIndex = details ? 0 : -1;
      lookup.style.cursor = details ? 'pointer' : 'default';
      lookup.title = details ? `Find link: ${label}` : `${label} unavailable`;
      lookup.setAttribute('aria-label', lookup.title);
      lookup.addEventListener('click', async () => {
        if (!details || lookup.getAttribute('aria-disabled') === 'true') return;
        lookup.setAttribute('aria-disabled', 'true');
        lookup.setAttribute('aria-busy', 'true');
        lookup.style.cursor = 'wait';
        const resources = await detailResources(details);
        const href = resources?.downloads[key];
        if (href) {
          const anchor = nativeLink(href);
          anchor.title = `Link ready: ${label}`;
          const hadFocus = document.activeElement === lookup;
          lookup.replaceWith(anchor);
          if (hadFocus) anchor.focus();
        } else {
          lookup.title = `${label} unavailable`;
          lookup.setAttribute('aria-label', lookup.title);
          lookup.removeAttribute('aria-busy');
          lookup.tabIndex = -1;
          lookup.style.cursor = 'default';
        }
      });
      lookup.addEventListener('keydown', (event) => {
        if (!['Enter', ' '].includes(event.key)) return;
        event.preventDefault();
        lookup.click();
      });
      icons.append(lookup);
    }
  };

  const indexPagePosters = () => {
    const base = new URL(location.href);
    for (const link of document.querySelectorAll('a[href*="/torrent/"]')) {
      const image = link.querySelector('img[src*="/static/movie/"]');
      if (!image) continue;
      const target = sameOriginUrl(link.getAttribute('href'), base);
      const poster = posterUrl(image.getAttribute('src'), base);
      if (target && poster) pagePosters.set(target.pathname, poster);
    }
  };

  const enhanceRows = (root = document, preferences = settings) => {
    for (const row of findResultRows(root)) {
      const headers = nativeCells(row.closest('table')?.rows[0]);
      const index = headers.findIndex((cell) => /^(S\.|Seeds|Seeders)$/i.test(text(cell)));
      const seedCell = row.querySelector('[data-seeders]') ?? nativeCells(row)[index];
      const count = (row.dataset.seeders ?? seedCell?.dataset.seeders ?? text(seedCell))
        .trim()
        .replace(/,/g, '');
      if (/^\d+$/.test(count) && Number(count) < preferences.minimumSeeders) {
        row.dataset.rargbSeedHidden = '';
      } else {
        delete row.dataset.rargbSeedHidden;
      }
      applyPackPreferences(row, preferences.highlightPacks);

      addDownloadIcons(row, preferences);
      if (preferences.thumbnailMode === 'off') continue;
      const thumbCell = addResultColumn(row, {
        marker: 'data-rargb-thumb',
        label: 'Thumb',
        afterCategory: true,
      });
      if (!thumbCell) continue;
      thumbCell.style.cssText =
        'text-align:center;vertical-align:middle;width:46px;min-width:46px;padding:3px';
      const details = detailUrl(row);
      const url = previewUrl(row) ?? pagePosters.get(details?.pathname);
      const control = document.createElement('span');
      control.dataset.rargbPreview = '';
      control.style.cssText =
        'display:inline-grid;place-items:center;width:40px;height:60px;box-sizing:border-box;border-radius:4px;overflow:hidden;vertical-align:middle';
      control.style.backgroundColor = '#d6e5f0';
      control.style.color = '#52657d';
      const hoverZoom =
        preferences.thumbnailZoom === 'hover' ||
        (preferences.thumbnailAction === 'detail' && preferences.thumbnailZoom !== 'off');
      const opensDetails = preferences.thumbnailAction === 'detail' && details;
      const content = opensDetails ? document.createElement('a') : control;
      if (opensDetails) {
        content.href = details.href;
        content.setAttribute('aria-label', 'Open result detail page');
        content.style.cssText = 'display:grid;place-items:center;width:100%;height:100%';
        control.append(content);
      }
      const placeholder = (label, symbol) => {
        const marker = document.createElement('span');
        marker.setAttribute('role', 'img');
        marker.setAttribute('aria-label', label);
        marker.title = label;
        marker.textContent = symbol;
        if (opensDetails) marker.style.pointerEvents = 'none';
        content.replaceChildren(marker);
      };
      const renderPreview = async () => {
        placeholder('Loading preview', '…');
        const poster = url ?? (await detailResources(details))?.poster;
        if (!poster) {
          placeholder('Preview unavailable', '–');
          return;
        }
        const image = document.createElement('img');
        image.alt = 'Result thumbnail';
        image.loading = 'lazy';
        image.referrerPolicy = 'no-referrer';
        image.style.cssText = 'display:block;width:40px;height:60px;object-fit:contain';
        if (opensDetails) image.style.pointerEvents = 'none';
        image.addEventListener(
          'error',
          () => {
            placeholder('Preview unavailable', '–');
          },
          { once: true },
        );
        image.src = poster.href;
        if (
          preferences.thumbnailAction === 'modal' &&
          !hoverZoom &&
          preferences.thumbnailZoom !== 'off'
        ) {
          const button = document.createElement('button');
          button.type = 'button';
          button.setAttribute('aria-label', 'Open full-size thumbnail');
          button.style.cssText = 'padding:0;border:0;background:none;cursor:zoom-in';
          button.append(image);
          button.addEventListener('click', () => showFullPoster(poster, button));
          content.replaceChildren(button);
        } else {
          content.replaceChildren(image);
        }
        return poster;
      };
      let pending;
      const show = () => (pending ??= renderPreview());
      if (hoverZoom && (url || details)) {
        if (!opensDetails) {
          control.tabIndex = 0;
          control.setAttribute('aria-label', 'Zoom thumbnail');
        }
        enableHoverZoom(opensDetails ? content : control, show);
      }
      if (!url && !details) placeholder('Preview unavailable', '–');
      else if (preferences.thumbnailMode === 'always' && url) void show();
      else if (
        preferences.thumbnailMode === 'always' &&
        typeof IntersectionObserver === 'function'
      ) {
        placeholder('Preview pending', '…');
        control.addEventListener('rargb-preview-visible', show, { once: true });
        previewObserver ??= new IntersectionObserver(
          (entries, observer) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              observer.unobserve(entry.target);
              entry.target.dispatchEvent(new Event('rargb-preview-visible'));
            }
          },
          { rootMargin: '120px' },
        );
        previewObserver.observe(control);
      } else if (hoverZoom || opensDetails) {
        placeholder(
          hoverZoom ? 'Hover to zoom' : 'Open result detail page',
          hoverZoom ? 'Zoom' : 'Details',
        );
      } else {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'View';
        button.setAttribute('aria-label', 'View thumbnail');
        button.style.cssText = 'font:inherit;max-width:100%;padding:2px 3px;cursor:pointer';
        button.addEventListener('click', show);
        control.append(button);
      }
      thumbCell.append(control);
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
      titleCell(row)?.querySelector('a[href]') ??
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

  const numberedPagers = (root) => {
    const pagers = new Set(root.querySelectorAll('[id="pager_links"]'));
    for (const link of root.querySelectorAll('a[href]')) {
      if (!/^\d+$/.test(text(link))) continue;
      let pager = link.parentElement;
      while (pager && !pager.matches('body, html')) {
        if (/^Pages:\s*\d/i.test(text(pager))) {
          pagers.add(pager);
          break;
        }
        pager = pager.parentElement;
      }
    }
    return [...pagers];
  };

  const numberedPagination = (root, currentUrl, knownPage) => {
    let best = { page: knownPage, links: new Map() };
    for (const pager of numberedPagers(root)) {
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
        (Number(text(current)) || linkedPage || Number(currentUrl.searchParams.get('page')) || 1);
      if (!best.pager || links.size > best.links.size) best = { page, links, pager, current };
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
    const preview = previewUrl(row);
    if (preview) clone.dataset.thumbnail = preview.href;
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

  const appendUniqueRows = (
    source,
    destination,
    seen = new Set(),
    preferences = settings,
    onAppend,
  ) => {
    let appended = 0;
    for (const row of findResultRows(source)) {
      const key = torrentKey(row);
      if (seen.has(key)) continue;
      seen.add(key);
      const clone = sanitiseRow(row, destination.ownerDocument);
      destination.append(clone);
      onAppend?.(clone);
      appended += 1;
    }
    filterRows(destination, preferences);
    enhanceRows(destination, preferences);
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
    fetchPage = (url) =>
      fetch(url, {
        mode: 'same-origin',
        credentials: 'same-origin',
        signal: AbortSignal.timeout(15_000),
      }),
    wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    onPage,
  } = {}) => {
    const destination = resultContainer(root);
    const initialUrl = new URL(location.href);
    initialUrl.hash = '';
    const initialPager = numberedPagination(root, initialUrl);
    const numberedLinks = initialPager.links;
    let currentPage = initialPager.page;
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
          const pager = numberedPagination(
            page,
            requestedUrl,
            knownPage ?? (currentPage === undefined ? undefined : currentPage + 1),
          );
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
          const rows = [];
          const appended = destination
            ? appendUniqueRows(page, destination, seen, settings, (row) => rows.push(row))
            : 0;
          currentPage = pager.page;
          if (currentPage !== undefined) onPage?.(currentPage, rows);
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
    const cancelJump = root.createElement('button');
    cancelJump.type = 'button';
    cancelJump.textContent = 'Cancel page jump';
    cancelJump.hidden = true;
    panel.append(status, ' ', button, ' ', cancelJump);
    const table = container.closest('table') ?? container;
    table.after(panel);

    const base = new URL(location.href);
    const initial = numberedPagination(root, base);
    const pages = new Map();
    if (initial.page !== undefined) pages.set(initial.page, findResultRows(root));
    let lastPage = initial.page;
    let viewedPage = initial.page;
    let jumpTarget;
    let cancelledJump = false;
    let topPager;
    let packBatch;
    let retryTimer;
    let retryDeadline;
    let retryDelay = 0;
    let autoRetryCancelled = false;
    const clearRetryTimer = () => {
      clearTimeout(retryTimer);
      retryTimer = undefined;
    };
    const resetRetries = () => {
      clearRetryTimer();
      retryDeadline = undefined;
      retryDelay = 0;
      autoRetryCancelled = false;
    };
    const scheduleRetry = () => {
      const now = Date.now();
      retryDeadline ??= now + PAGE_RETRY_WINDOW_MS;
      const remaining = retryDeadline - now;
      if (remaining <= 0) {
        status.textContent =
          'Could not load more results. Automatic retries stopped after 5 minutes.';
        return;
      }
      retryDelay += retryDelay < 5_000 ? 1_000 : 5_000;
      const delay = Math.min(retryDelay, remaining);
      status.textContent = `Could not load more results. Retrying in ${Math.ceil(delay / 1_000)}s…`;
      button.textContent = 'Cancel auto-retry';
      retryTimer = setTimeout(() => {
        retryTimer = undefined;
        if (panel.isConnected) void load();
      }, delay);
    };
    const resultsPerPage = Math.max(1, findResultRows(root).length);
    const visibleResults = () => findResultRows(root).filter((row) => !row.hidden).length;
    const startPackBatch = (target) => {
      if (visibleResults() >= target) return;
      packBatch = { target, remaining: MAX_PACK_PAGES_PER_BATCH };
      void load();
    };
    const finishJump = (page) => {
      if (page !== viewedPage) resetPackFilter(root);
      viewedPage = page;
      const anchor = pages.get(page)?.find((row) => row.isConnected && !row.hidden);
      if (anchor || page === initial.page) {
        (anchor ?? table).scrollIntoView?.({ block: 'start' });
        for (const item of topPager?.querySelectorAll('a[href]') ?? []) {
          if (text(item) === String(page)) item.setAttribute('aria-current', 'page');
          else item.removeAttribute('aria-current');
        }
        status.textContent = `Page ${page}`;
      } else {
        status.textContent = `Page ${page} has no visible results.`;
      }
    };
    const controller = createPaginationController({
      root,
      ...options,
      onPage: (number, rows) => {
        lastPage = number;
        pages.set(number, rows);
      },
    });
    const load = async () => {
      if (button.disabled) return;
      clearRetryTimer();
      cancelledJump = false;
      observer?.unobserve(panel);
      button.disabled = true;
      try {
        do {
          status.textContent =
            jumpTarget !== undefined
              ? `Loading page ${(lastPage ?? 0) + 1} for jump to page ${jumpTarget}…`
              : packBatch
                ? `Looking for packs… ${visibleResults()} shown`
                : 'Loading more results…';
          const previousPage = lastPage;
          const currentBatch = packBatch;
          await controller.loadNext();
          resetRetries();
          if (currentBatch && currentBatch === packBatch) currentBatch.remaining -= 1;
          if (jumpTarget !== undefined && lastPage === previousPage && !controller.ended) break;
        } while (
          !controller.ended &&
          (jumpTarget !== undefined
            ? !pages.has(jumpTarget) && lastPage < jumpTarget
            : packBatch && packBatch.remaining > 0 && visibleResults() < packBatch.target)
        );
        const target = jumpTarget;
        jumpTarget = undefined;
        cancelJump.hidden = true;
        const finishedBatch = packBatch;
        packBatch = undefined;
        if (target !== undefined) {
          if (pages.has(target)) finishJump(target);
          else
            status.textContent = `Could not reach page ${target} in this list. Use its native link to open it directly.`;
        } else if (packsOnly && finishedBatch) {
          const count = visibleResults();
          status.textContent = controller.ended
            ? `${count} packs shown. No more pages.`
            : count < finishedBatch.target
              ? `${count} packs shown. Select Find more packs to check more pages.`
              : `${count} packs shown.`;
        } else {
          status.textContent = controller.ended ? 'All results loaded' : '';
        }
        if (controller.ended) {
          button.hidden = true;
          return;
        }
        button.textContent = packsOnly ? 'Find more packs' : 'Load more';
        if (!cancelledJump) observer?.observe(panel);
      } catch {
        status.textContent = 'Could not load more results.';
        button.textContent = 'Retry';
        if (!cancelledJump && !autoRetryCancelled) scheduleRetry();
      } finally {
        button.disabled = false;
      }
    };
    const observer =
      !preferences.manualPagination && typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(
            (entries) => {
              if (
                !packsOnly &&
                retryDeadline === undefined &&
                entries.some((entry) => entry.isIntersecting)
              )
                void load();
            },
            { rootMargin: '500px 0px' },
          )
        : null;
    button.addEventListener('click', () => {
      if (retryTimer !== undefined) {
        clearRetryTimer();
        autoRetryCancelled = true;
        status.textContent = 'Could not load more results. Automatic retries cancelled.';
        button.textContent = 'Retry';
        return;
      }
      if (!autoRetryCancelled && retryDeadline !== undefined && Date.now() >= retryDeadline)
        resetRetries();
      if (packsOnly && jumpTarget === undefined && !packBatch)
        startPackBatch(visibleResults() + resultsPerPage);
      else void load();
    });
    cancelJump.addEventListener('click', () => {
      jumpTarget = undefined;
      cancelledJump = true;
      cancelJump.hidden = true;
      if (retryTimer !== undefined) {
        resetRetries();
        status.textContent = 'Page jump cancelled.';
        button.textContent = packsOnly ? 'Find more packs' : 'Load more';
      }
    });
    window.addEventListener('pagehide', () => {
      if (retryTimer === undefined) return;
      resetRetries();
      autoRetryCancelled = true;
      button.textContent = 'Retry';
      status.textContent = 'Could not load more results. Select Retry to continue.';
    });
    if (initial.page !== undefined) {
      const pagers = numberedPagers(root);
      topPager = pagers.find(
        (pager) =>
          Boolean(pager.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING) &&
          !pager.contains(table),
      );
      if (topPager) {
        const current = numberedPagination(topPager, base).current;
        if (current && !current.matches('a')) {
          const link = root.createElement('a');
          link.href = base.href;
          link.textContent = text(current);
          link.setAttribute('aria-current', 'page');
          link.style.fontWeight = 'bold';
          current.replaceWith(link);
        }
        for (const pager of pagers) {
          if (
            !pager.contains(table) &&
            table.compareDocumentPosition(pager) & Node.DOCUMENT_POSITION_FOLLOWING
          ) {
            pager.style.setProperty('display', 'none', 'important');
          }
        }
        topPager.addEventListener('click', (event) => {
          const link = event.target.closest?.('a[href]');
          if (
            !link ||
            event.defaultPrevented ||
            event.button !== 0 ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            event.altKey ||
            !/^\d+$/.test(text(link)) ||
            !sameOriginUrl(link.getAttribute('href'), base)
          )
            return;
          const page = Number(text(link));
          if (!pages.has(page) && (controller.ended || page <= lastPage)) return;
          event.preventDefault();
          jumpTarget = undefined;
          packBatch = undefined;
          cancelJump.hidden = true;
          if (pages.has(page)) finishJump(page);
          else {
            jumpTarget = page;
            cancelJump.hidden = false;
            void load();
          }
        });
      }
    }
    observer?.observe(panel);
    root.querySelector('#rargb-pack-filter')?.addEventListener('change', () => {
      if (packsOnly) {
        if (
          !controller.ended &&
          jumpTarget === undefined &&
          retryTimer === undefined &&
          button.textContent !== 'Retry'
        ) {
          button.textContent = 'Find more packs';
          startPackBatch(resultsPerPage);
        }
        return;
      }
      packBatch = undefined;
      if (retryTimer === undefined && button.textContent !== 'Retry')
        button.textContent = 'Load more';
      if (!packsOnly && !controller.ended && !button.disabled && retryDeadline === undefined) {
        observer?.unobserve(panel);
        observer?.observe(panel);
      }
    });
    if (packsOnly) startPackBatch(resultsPerPage);
    return { controller, observer, status };
  };

  const addResultPreferences = ({
    onSave = saveSettings,
    onReset = resetSettings,
    reload = () => location.reload(),
    navigate = (url) => location.assign(url),
  } = {}) => {
    const dialog = document.createElement('dialog');
    dialog.id = 'rargb-settings-dialog';
    dialog.className = 'rargb-settings';
    dialog.setAttribute('aria-labelledby', 'rargb-settings-heading');
    const backdrop = document.createElement('div');
    backdrop.className = 'rargb-settings-backdrop';
    backdrop.hidden = true;
    const style = document.createElement('style');
    style.textContent = `
      .rargb-settings button {
        font: inherit; cursor: pointer; border: 1px solid #b3c7e0;
        border-radius: 8px; background: #eef5ff; color: #183f72; padding: 8px 12px;
      }
      .rargb-settings {
        box-sizing: border-box; width: min(480px, calc(100% - 32px)); max-height: calc(100% - 32px);
        padding: 24px; border: 1px solid #c5d5e9; border-radius: 16px;
        background: #fbfdff; color: #182940; box-shadow: 0 24px 70px #091e3d55;
        font: 14px/1.5 system-ui, sans-serif; text-align: left;
      }
      .rargb-settings::backdrop { background: #10234465; backdrop-filter: blur(6px); }
      #rargb-settings-dialog[open] { display: block !important; }
      #rargb-settings-dialog:not([open]), .rargb-settings-backdrop[hidden] { display: none !important; }
      .rargb-settings-backdrop { position: fixed; inset: 0; z-index: 2147483646; background: #10234465; backdrop-filter: blur(6px); }
      #rargb-settings-dialog.rargb-settings-fallback {
        position: fixed; inset: 50% auto auto 50%; margin: 0; transform: translate(-50%, -50%);
        z-index: 2147483647;
      }
      .rargb-settings h2 { color: inherit; font: 650 21px/1.3 system-ui, sans-serif; margin: 0 0 14px; }
      .rargb-settings fieldset {
        min-width: 0; padding: 8px 12px 10px; margin: 0 0 12px;
        border: 1px solid #d5e1ef; border-radius: 10px; background: #f3f7fc;
      }
      .rargb-settings legend { padding: 0 6px; font-weight: 650; color: #234974; }
      .rargb-settings label { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 6px 0; }
      .rargb-settings select, .rargb-settings input[type="number"] {
        max-width: 50%; font: inherit; color: inherit; background: #fff;
        border: 1px solid #b3c7e0; border-radius: 6px; padding: 4px 6px;
      }
      .rargb-settings footer { display: flex; justify-content: flex-end; gap: 8px; background: none; }
      .rargb-settings button[type="submit"] { background: #2457a2; color: #fff; border-color: #2457a2; }
      .rargb-settings :focus-visible { outline: 2px solid #225bb0; outline-offset: 2px; }
    `;
    const heading = document.createElement('h2');
    heading.id = 'rargb-settings-heading';
    heading.textContent = 'RARGB Enhanced settings';
    const panel = document.createElement('form');
    const group = (caption) => {
      const section = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = caption;
      section.append(legend);
      panel.append(section);
      return section;
    };
    const previews = group('Previews');
    const filters = group('Result filters');
    const browsing = group('Browsing');
    const downloads = group('Downloads');
    const diagnostics = group('Diagnostics');
    const field = (section, caption, input) => {
      const label = document.createElement('label');
      label.append(caption, input);
      section.append(label);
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
    field(previews, 'Thumbnails', thumbnails);
    const thumbnailAction = document.createElement('select');
    const interactions = [
      ['click', 'Click to zoom', 'modal', 'click'],
      ['hover', 'Hover to zoom', 'none', 'hover'],
      ['detail', 'Click to open detail page', 'detail', 'off'],
      ['hover-detail', 'Zoom on hover, details on click', 'detail', 'hover'],
      ['none', 'No action', 'none', 'off'],
    ];
    for (const [value, label] of interactions) {
      thumbnailAction.add(new Option(label, value));
    }
    field(previews, 'Thumbnail interaction', thumbnailAction);
    const restoreInteraction = () => {
      const { thumbnailAction: action, thumbnailZoom: zoom } = settings;
      if (action === 'detail') thumbnailAction.value = zoom === 'off' ? 'detail' : 'hover-detail';
      else if (zoom === 'hover') thumbnailAction.value = 'hover';
      else thumbnailAction.value = action === 'modal' && zoom === 'click' ? 'click' : 'none';
    };
    restoreInteraction();
    const seeders = document.createElement('input');
    seeders.type = 'number';
    seeders.min = '0';
    seeders.step = '1';
    seeders.required = true;
    seeders.value = String(settings.minimumSeeders);
    seeders.style.width = '6em';
    field(filters, 'Minimum seeders (0 = off)', seeders);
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
    field(browsing, 'Pagination', pagination);
    const sorting = document.createElement('div');
    sorting.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px';
    browsing.append(sorting);
    const sortField = document.createElement('select');
    sortField.add(new Option('Site default', 'site'));
    const sortOptions = availableSorts();
    for (const [value, option] of sortOptions) sortField.add(new Option(option.label, value));
    if (settings.sortField !== 'site' && !sortOptions.has(settings.sortField)) {
      const unavailable = new Option(
        `${settings.sortField} (unavailable here)`,
        settings.sortField,
      );
      unavailable.disabled = true;
      sortField.add(unavailable);
    }
    const sortDirection = document.createElement('select');
    sortDirection.add(new Option('Ascending', 'asc'));
    sortDirection.add(new Option('Descending', 'desc'));
    const syncDirection = () => {
      sortDirection.disabled = !sortOptions.has(sortField.value);
    };
    const restoreSorting = () => {
      sortField.value = settings.sortField;
      sortDirection.value = settings.sortDirection;
      syncDirection();
    };
    for (const [caption, input] of [
      ['Default sorting', sortField],
      ['Direction', sortDirection],
    ]) {
      field(sorting, caption, input);
      input.parentElement.style.cssText = 'display:grid;gap:4px;justify-content:stretch';
      input.style.maxWidth = '100%';
    }
    restoreSorting();
    sortField.addEventListener('change', syncDirection);
    const toggles = [
      [filters, 'hideAdultContent'],
      [filters, 'highlightPacks'],
      [filters, 'respectExplicitAdultFilters'],
      [downloads, 'downloadMagnet'],
      [downloads, 'downloadTorrent'],
      [diagnostics, 'debugLogging'],
    ].map(([section, key]) => {
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = settings[key];
      field(section, SETTING_LABELS[key], input);
      return [key, input];
    });
    const footer = document.createElement('footer');
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.textContent = 'Reset to defaults';
    reset.style.marginInlineEnd = 'auto';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    const save = document.createElement('button');
    save.type = 'submit';
    save.textContent = 'Save settings';
    const status = document.createElement('p');
    status.setAttribute('role', 'alert');
    status.hidden = true;
    footer.append(reset, cancel, save);
    panel.append(status, footer);
    dialog.append(heading, panel);
    let fallback = false;
    let previousFocus;
    const close = () => {
      if (!fallback) {
        dialog.close();
        return;
      }
      dialog.removeAttribute('open');
      dialog.dispatchEvent(new Event('close'));
    };
    const open = () => {
      if (dialog.hasAttribute('open')) return;
      previousFocus = document.activeElement;
      // Give the essential visibility rules priority over the mirror's own styles.
      dialog.style.setProperty('display', 'block', 'important');
      dialog.style.setProperty('visibility', 'visible', 'important');
      dialog.style.setProperty('opacity', '1', 'important');
      try {
        dialog.showModal?.();
      } catch (error) {
        logger.debug('Native settings dialog could not open.', error);
      }
      fallback = !dialog.hasAttribute('open');
      if (fallback) {
        dialog.classList.add('rargb-settings-fallback');
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        backdrop.hidden = false;
        dialog.setAttribute('open', '');
      }
      thumbnails.focus();
    };
    reset.addEventListener('click', async () => {
      if (save.disabled) return;
      reset.disabled = true;
      save.disabled = true;
      try {
        await onReset();
        for (const key of [MANUAL_SORT_KEY, SORT_ATTEMPT_KEY]) {
          sessionStorage.removeItem(key);
        }
        keepPacksForSettingsReload();
        reload();
      } catch {
        reset.disabled = false;
        save.disabled = false;
        status.textContent = 'Could not reset settings. Try again.';
        status.hidden = false;
      }
    });
    cancel.addEventListener('click', close);
    backdrop.addEventListener('click', close);
    dialog.addEventListener('keydown', (event) => {
      if (!fallback) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      } else if (event.key === 'Tab') {
        const controls = [...panel.elements].filter(
          (input) => !input.disabled && input.tabIndex >= 0,
        );
        const boundary = event.shiftKey ? controls[0] : controls.at(-1);
        if (document.activeElement === boundary) {
          event.preventDefault();
          (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
        }
      }
    });
    dialog.addEventListener('close', () => {
      dialog.style.removeProperty('display');
      dialog.style.removeProperty('visibility');
      dialog.style.removeProperty('opacity');
      backdrop.hidden = true;
      dialog.classList.remove('rargb-settings-fallback');
      for (const input of panel.elements) {
        if (input.type === 'checkbox') input.checked = input.defaultChecked;
      }
      thumbnails.value = settings.thumbnailMode;
      restoreInteraction();
      restoreSorting();
      seeders.value = String(settings.minimumSeeders);
      pagination.value = settings.infiniteScrolling
        ? settings.manualPagination
          ? 'manual'
          : 'auto'
        : 'off';
      status.hidden = true;
      previousFocus?.focus({ preventScroll: true });
    });
    for (const [key, input] of toggles) input.defaultChecked = settings[key];
    panel.addEventListener('submit', async (event) => {
      event.preventDefault();
      save.disabled = true;
      try {
        const [, , action, zoom] =
          interactions.find(([value]) => value === thumbnailAction.value) ?? interactions[0];
        const next = {
          ...settings,
          ...Object.fromEntries(toggles.map(([key, input]) => [key, input.checked])),
          thumbnailMode: thumbnails.value,
          thumbnailAction: action,
          thumbnailZoom: zoom,
          minimumSeeders: seeders.valueAsNumber,
          infiniteScrolling: pagination.value !== 'off',
          manualPagination: pagination.value === 'manual',
          sortField: sortField.value,
          sortDirection: sortDirection.value,
        };
        await onSave(next);
        if (
          next.sortField !== settings.sortField ||
          next.sortDirection !== settings.sortDirection
        ) {
          sessionStorage.removeItem(MANUAL_SORT_KEY);
          const decision = defaultSortDecision({ preferences: next, force: true });
          if (decision.action === 'redirect') {
            navigate(decision.url.href);
            return;
          }
        }
        keepPacksForSettingsReload();
        reload();
      } catch {
        save.disabled = false;
        status.textContent = 'Could not save settings. Try again.';
        status.hidden = false;
      }
    });
    document.head.append(style);
    document.body.append(backdrop, dialog);
    return { dialog, open };
  };
  const directionValue = (value) => {
    const direction = (value ?? '').toLowerCase();
    if (direction === 'asc' || direction === 'ascending') return 'asc';
    if (direction === 'desc' || direction === 'descending') return 'desc';
    return null;
  };

  const readSort = (url) => {
    const keys = ['sort', 'order', 'by', 'direction'];
    const directionKey = keys.find((key) => directionValue(url.searchParams.get(key)));
    const fieldKey = keys
      .slice(0, 3)
      .find(
        (key) =>
          key !== directionKey && /^[a-z0-9_-]{1,40}$/i.test(url.searchParams.get(key) ?? ''),
      );
    return {
      field: url.searchParams.get(fieldKey)?.toLowerCase(),
      direction: directionValue(url.searchParams.get(directionKey)),
      fieldKey,
      directionKey,
    };
  };

  const availableSorts = (root = document, url = new URL(location.href)) => {
    const headers = nativeCells(resultContainer(root)?.closest('table')?.rows[0]);
    const links = [
      ...headers.flatMap((cell) => [...cell.querySelectorAll('a[href]')]),
      ...root.querySelectorAll('a[data-sort][href]'),
    ];
    const options = new Map();
    for (const link of links) {
      const target = sameOriginUrl(link.getAttribute('href'), url);
      if (!target || target.pathname !== url.pathname) continue;
      const sort = readSort(target);
      if (!sort.field || !sort.direction) continue;
      const label = text(link).replace(/^[↑↓▲▼]\s*/, '') || sort.field;
      if (!options.has(sort.field)) {
        options.set(sort.field, {
          ...sort,
          target,
          label: { 'S.': 'Seeders', 'L.': 'Leechers' }[label] ?? label,
        });
      }
    }
    return options;
  };

  const defaultSortDecision = ({
    root = document,
    url = new URL(location.href),
    storage = globalThis.sessionStorage,
    preferences = settings,
    force = false,
  } = {}) => {
    if (preferences.sortField === 'site') return { action: 'site-default' };
    if (!force && storage?.getItem(MANUAL_SORT_KEY) === 'true') return { action: 'respect-manual' };
    const sort = availableSorts(root, url).get(preferences.sortField);
    if (!sort) return { action: 'unavailable' };
    const current = readSort(url);
    if (current.field === sort.field && current.direction === preferences.sortDirection) {
      return { action: 'already-sorted' };
    }
    if (!force && current.field) {
      storage?.setItem(MANUAL_SORT_KEY, 'true');
      return { action: 'respect-manual' };
    }
    const target = new URL(url);
    if (current.fieldKey) target.searchParams.delete(current.fieldKey);
    if (current.directionKey) target.searchParams.delete(current.directionKey);
    target.searchParams.set(sort.fieldKey, sort.target.searchParams.get(sort.fieldKey));
    const nativeDirection = sort.target.searchParams.get(sort.directionKey);
    let direction = preferences.sortDirection;
    if (nativeDirection.length > 4) direction = direction === 'asc' ? 'ascending' : 'descending';
    if (nativeDirection === nativeDirection.toUpperCase()) direction = direction.toUpperCase();
    target.searchParams.set(sort.directionKey, direction);
    return { action: 'redirect', url: target };
  };

  const initialise = async () => {
    settings = await loadSettings();
    logger.debug('Initialising.', settings);
    filterRows();
    if (settings.thumbnailMode !== 'off') indexPagePosters();
    addPackFilter();
    enhanceRows();
    const preferences = addResultPreferences();
    await registerSettingsMenu(preferences.open).catch((error) =>
      logger.warn('Could not register settings menus.', error),
    );
    observeInsertedRows();

    const decision = defaultSortDecision();
    logger.debug('Default sorting decision.', decision.action);
    if (
      decision.action === 'redirect' &&
      sessionStorage.getItem(SORT_ATTEMPT_KEY) !== location.href
    ) {
      sessionStorage.setItem(SORT_ATTEMPT_KEY, location.href);
      globalThis.location.assign(decision.url.href);
      return;
    }
    if (decision.action !== 'redirect') sessionStorage.removeItem(SORT_ATTEMPT_KEY);
    if (settings.infiniteScrolling) enableInfiniteScrolling();
  };

  const testApi = {
    DEFAULT_SETTINGS,
    addPackFilter,
    addResultPreferences,
    appendUniqueRows,
    categoryEvidence,
    createPaginationController,
    detailResources,
    indexPagePosters,
    enableInfiniteScrolling,
    enhanceRows,
    filterRows,
    findNextPageUrl,
    findResultRows,
    hasExplicitAdultFilter,
    isAdultRow,
    loadSettings,
    normaliseSettings,
    packKind,
    registerSettingsMenu,
    resetSettings,
    resolveApi,
    sanitiseRow,
    saveSettings,
    availableSorts,
    defaultSortDecision,
    torrentKey,
  };

  if (globalThis.__RARGB_ENHANCED_TEST__) {
    globalThis.__RARGB_ENHANCED_TEST_API__ = testApi;
  } else {
    initialise().catch((error) => logger.error('Initialisation failed.', error));
  }
})();
