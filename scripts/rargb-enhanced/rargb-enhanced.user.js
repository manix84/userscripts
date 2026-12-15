// ==UserScript==
// @name         RARGB Enhanced
// @namespace    https://github.com/manix84/userscripts
// @version      0.3.0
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
    thumbnailAction: 'modal',
    downloadMagnet: false,
    downloadTorrent: false,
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
    downloadMagnet: 'Show magnet icon',
    downloadTorrent: 'Show .torrent icon',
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
    const choices = {
      thumbnailMode: ['off', 'click', 'always'],
      thumbnailAction: ['modal', 'detail', 'none'],
    };
    return Object.fromEntries(
      Object.entries(DEFAULT_SETTINGS).map(([key, fallback]) => [
        key,
        choices[key]?.includes(value[key])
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

  const registerMenus = async (openSettings, onChange = () => globalThis.location?.reload()) => {
    const api = resolveApi();
    if (!api.registerMenuCommand) return;
    if (menusRegistered && !api.unregisterMenuCommand) return;
    await unregisterMenus(api);
    if (openSettings) {
      const settingsId = await api.registerMenuCommand(
        'Open RARGB Enhanced settings',
        openSettings,
      );
      if (settingsId !== undefined) menuIds.push(settingsId);
    }

    for (const key of Object.keys(SETTING_LABELS)) {
      const state = settings[key] ? 'Enabled' : 'Disabled';
      const id = await api.registerMenuCommand(`${SETTING_LABELS[key]}: ${state}`, async () => {
        settings = await saveSettings({ ...settings, [key]: !settings[key] }, api);
        await registerMenus(openSettings, onChange);
        onChange(key, settings[key]);
      });
      if (id !== undefined) menuIds.push(id);
    }

    const resetId = await api.registerMenuCommand('Reset settings to defaults', async () => {
      settings = await resetSettings(api);
      await registerMenus(openSettings, onChange);
      onChange('reset', settings);
    });
    if (resetId !== undefined) menuIds.push(resetId);
    menusRegistered = true;
  };

  const text = (element) => element?.textContent?.trim() ?? '';
  const nativeCells = (row) =>
    [...(row?.cells ?? [])].filter(
      (cell) => !cell.matches('[data-rargb-thumb], [data-rargb-downloads]'),
    );
  const titleCell = (row) => nativeCells(row)[1];
  const isAdultLabel = (value) =>
    /(^|\W)(adult|xxx|porn)(\W|$)/i.test(value ?? '') &&
    !/\b(?:non|no|not)[\s-]+(?:adult|xxx|porn)\b/i.test(value ?? '');

  const categoryEvidence = (row) => {
    const table = row.closest('table');
    const headers = nativeCells(table?.rows[0]);
    const index = headers.findIndex((cell) => text(cell) === 'Category');
    const category = nativeCells(row)[index];
    const title = titleCell(row);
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

  const showFullPoster = (url, trigger) => {
    const viewer = document.createElement('dialog');
    viewer.className = 'rargb-settings rargb-poster-viewer';
    viewer.setAttribute('aria-label', 'Result thumbnail');
    viewer.style.cssText =
      'width:max-content;max-width:calc(100vw - 24px);padding:12px;text-align:right';
    viewer.style.setProperty('display', 'block', 'important');
    viewer.style.setProperty('visibility', 'visible', 'important');
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.textContent = 'Close';
    closeButton.autofocus = true;
    const poster = document.createElement('img');
    poster.alt = 'Full-size result thumbnail';
    poster.referrerPolicy = 'no-referrer';
    poster.style.cssText =
      'display:block;width:auto;height:auto;max-width:calc(100vw - 56px);max-height:calc(100vh - 105px);object-fit:contain;margin:8px auto 0';
    poster.src = url.href;
    viewer.append(closeButton, poster);
    document.body.append(viewer);
    const dispose = () => {
      viewer.remove();
      trigger.focus();
    };
    closeButton.addEventListener('click', dispose);
    viewer.addEventListener('cancel', (event) => {
      event.preventDefault();
      dispose();
    });
    try {
      viewer.showModal?.();
    } catch {
      // Use a fixed overlay when the native dialog cannot open.
    }
    if (!viewer.open) {
      viewer.style.cssText +=
        ';position:fixed;inset:50% auto auto 50%;margin:0;transform:translate(-50%,-50%);z-index:2147483647;box-shadow:0 0 0 100vmax #10234465;background:#fbfdff';
      viewer.setAttribute('open', '');
      viewer.setAttribute('aria-modal', 'true');
      viewer.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') dispose();
        if (event.key === 'Tab') event.preventDefault();
      });
    }
    closeButton.focus();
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
        row.hidden = true;
        row.dataset.rargbSeedHidden = '';
      } else if ('rargbSeedHidden' in row.dataset) {
        row.hidden = false;
        delete row.dataset.rargbSeedHidden;
      }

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
      const placeholder = (label, symbol) => {
        const marker = document.createElement('span');
        marker.setAttribute('role', 'img');
        marker.setAttribute('aria-label', label);
        marker.title = label;
        marker.textContent = symbol;
        control.replaceChildren(marker);
      };
      const show = async () => {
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
        image.addEventListener(
          'error',
          () => {
            placeholder('Preview unavailable', '–');
          },
          { once: true },
        );
        image.src = poster.href;
        if (preferences.thumbnailAction === 'modal') {
          const button = document.createElement('button');
          button.type = 'button';
          button.setAttribute('aria-label', 'Open full-size thumbnail');
          button.style.cssText = 'padding:0;border:0;background:none;cursor:zoom-in';
          button.append(image);
          button.addEventListener('click', () => showFullPoster(poster, button));
          control.replaceChildren(button);
        } else if (preferences.thumbnailAction === 'detail' && details) {
          const link = document.createElement('a');
          link.href = details.href;
          link.setAttribute('aria-label', 'Open result detail page');
          link.append(image);
          control.replaceChildren(link);
        } else {
          control.replaceChildren(image);
        }
      };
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

  const addResultPreferences = ({
    onSave = saveSettings,
    reload = () => location.reload(),
  } = {}) => {
    const container = resultContainer();
    if (!container) return;
    const opener = document.createElement('button');
    opener.type = 'button';
    opener.className = 'rargb-settings-open';
    opener.textContent = 'RARGB Enhanced settings';
    opener.setAttribute('aria-haspopup', 'dialog');
    opener.setAttribute('aria-expanded', 'false');
    opener.setAttribute('aria-controls', 'rargb-settings-dialog');
    const dialog = document.createElement('dialog');
    dialog.id = 'rargb-settings-dialog';
    dialog.className = 'rargb-settings';
    dialog.setAttribute('aria-labelledby', 'rargb-settings-heading');
    const backdrop = document.createElement('div');
    backdrop.className = 'rargb-settings-backdrop';
    backdrop.hidden = true;
    const style = document.createElement('style');
    style.textContent = `
      .rargb-settings-open, .rargb-settings button {
        font: inherit; cursor: pointer; border: 1px solid #b3c7e0;
        border-radius: 8px; background: #eef5ff; color: #183f72; padding: 8px 12px;
      }
      .rargb-settings-open { margin: 8px 0; }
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
      .rargb-settings :focus-visible, .rargb-settings-open:focus-visible { outline: 2px solid #225bb0; outline-offset: 2px; }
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
    for (const [value, label] of [
      ['modal', 'Open full-size preview'],
      ['detail', 'Open detail page'],
      ['none', 'No action'],
    ]) {
      thumbnailAction.add(new Option(label, value));
    }
    thumbnailAction.value = settings.thumbnailAction;
    field(previews, 'On thumbnail click', thumbnailAction);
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
    const toggles = [
      [filters, 'hideAdultContent'],
      [filters, 'respectExplicitAdultFilters'],
      [browsing, 'automaticSeedSorting'],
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
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    const save = document.createElement('button');
    save.type = 'submit';
    save.textContent = 'Save settings';
    const status = document.createElement('p');
    status.setAttribute('role', 'alert');
    status.hidden = true;
    footer.append(cancel, save);
    panel.append(status, footer);
    dialog.append(heading, panel);
    let fallback = false;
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
      opener.setAttribute('aria-expanded', 'true');
      thumbnails.focus();
    };
    window.addEventListener(
      'click',
      (event) => {
        if (!event.composedPath().includes(opener)) return;
        event.preventDefault();
        event.stopPropagation();
        open();
      },
      { capture: true },
    );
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
      opener.setAttribute('aria-expanded', 'false');
      for (const input of panel.elements) {
        if (input.type === 'checkbox') input.checked = input.defaultChecked;
      }
      thumbnails.value = settings.thumbnailMode;
      thumbnailAction.value = settings.thumbnailAction;
      seeders.value = String(settings.minimumSeeders);
      pagination.value = settings.infiniteScrolling
        ? settings.manualPagination
          ? 'manual'
          : 'auto'
        : 'off';
      status.hidden = true;
      opener.focus();
    });
    for (const [key, input] of toggles) input.defaultChecked = settings[key];
    panel.addEventListener('submit', async (event) => {
      event.preventDefault();
      save.disabled = true;
      try {
        await onSave({
          ...settings,
          ...Object.fromEntries(toggles.map(([key, input]) => [key, input.checked])),
          thumbnailMode: thumbnails.value,
          thumbnailAction: thumbnailAction.value,
          minimumSeeders: seeders.valueAsNumber,
          infiniteScrolling: pagination.value !== 'off',
          manualPagination: pagination.value === 'manual',
        });
        reload();
      } catch {
        save.disabled = false;
        status.textContent = 'Could not save settings. Try again.';
        status.hidden = false;
      }
    });
    document.head.append(style);
    document.body.append(backdrop, dialog);
    (container.closest('table') ?? container).before(opener);
    return { opener, dialog, open };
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
    filterRows();
    if (settings.thumbnailMode !== 'off') indexPagePosters();
    enhanceRows();
    const preferences = addResultPreferences();
    await registerMenus(preferences?.open).catch((error) =>
      logger.warn('Could not register settings menus.', error),
    );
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
    registerMenus,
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
