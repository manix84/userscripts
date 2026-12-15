import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import '../rargb-enhanced.user.js';

const testDirectory = join(process.cwd(), 'scripts', 'rargb-enhanced', 'tests');
const fixture = (name) => readFileSync(join(testDirectory, 'fixtures', name), 'utf8');

const api = globalThis.__RARGB_ENHANCED_TEST_API__;

it('retries a failed page on the requested schedule and stops after five minutes', async () => {
  document.body.innerHTML = numberedResults(1);
  vi.useFakeTimers();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const fetchPage = vi.fn().mockRejectedValue(new Error('offline'));
  try {
    const { status } = api.enableInfiniteScrolling(
      document,
      { manualPagination: true },
      { fetchPage, wait: async () => {} },
    );
    document.querySelector('#rargb-enhanced-scroll-status button').click();
    await vi.advanceTimersByTimeAsync(0);
    const startedAt = Date.now();
    for (const delay of [1, 2, 3, 4, 5, 10, 15, 20, 25]) {
      expect(status.textContent).toContain(`Retrying in ${delay}s`);
      const attempts = fetchPage.mock.calls.length;
      await vi.advanceTimersByTimeAsync(delay * 1000 - 1);
      expect(fetchPage).toHaveBeenCalledTimes(attempts);
      await vi.advanceTimersByTimeAsync(1);
      expect(fetchPage).toHaveBeenCalledTimes(attempts + 1);
    }
    await vi.advanceTimersByTimeAsync(300_000 - (Date.now() - startedAt));
    expect(status.textContent).toContain('Automatic retries stopped after 5 minutes.');
    expect(document.querySelector('#rargb-enhanced-scroll-status button').textContent).toBe(
      'Retry',
    );
    const attempts = fetchPage.mock.calls.length;
    await vi.advanceTimersByTimeAsync(300_000);
    expect(fetchPage).toHaveBeenCalledTimes(attempts);
  } finally {
    log.mockRestore();
    vi.useRealTimers();
  }
});

it('cancels scheduled retries while keeping manual Retry available', async () => {
  document.body.innerHTML = numberedResults(1);
  vi.useFakeTimers();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const fetchPage = vi.fn().mockRejectedValue(new Error('offline'));
  try {
    api.enableInfiniteScrolling(
      document,
      { manualPagination: true },
      { fetchPage, wait: async () => {} },
    );
    const retry = document.querySelector('#rargb-enhanced-scroll-status button');
    retry.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(retry.textContent).toBe('Cancel auto-retry');
    expect(
      document.querySelectorAll('#rargb-enhanced-scroll-status button:not([hidden])'),
    ).toHaveLength(1);
    retry.click();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(retry.textContent).toBe('Retry');
    retry.click();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(retry.textContent).toBe('Retry');
  } finally {
    log.mockRestore();
    vi.useRealTimers();
  }
});

it('restores the manual retry control after a page is cached', async () => {
  document.body.innerHTML = numberedResults(1);
  vi.useFakeTimers();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const fetchPage = vi.fn().mockRejectedValue(new Error('offline'));
  try {
    api.enableInfiniteScrolling(
      document,
      { manualPagination: true },
      { fetchPage, wait: async () => {} },
    );
    const button = document.querySelector('#rargb-enhanced-scroll-status button');
    button.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(button.textContent).toBe('Cancel auto-retry');
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    expect(button.textContent).toBe('Retry');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  } finally {
    log.mockRestore();
    vi.useRealTimers();
  }
});

it('lets Retry run immediately after cancelling the countdown', async () => {
  document.body.innerHTML = numberedResults(1);
  vi.useFakeTimers();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const fetchPage = vi
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ ok: true, text: async () => numberedResults(2) });
  try {
    const { status } = api.enableInfiniteScrolling(
      document,
      { manualPagination: true },
      { fetchPage, wait: async () => {} },
    );
    const button = document.querySelector('#rargb-enhanced-scroll-status button');
    button.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(status.textContent).toContain('Retrying in 1s');
    button.click();
    expect(button.textContent).toBe('Retry');
    button.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(status.textContent).toBe('All results loaded');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  } finally {
    log.mockRestore();
    vi.useRealTimers();
  }
});

it('shifts pack backgrounds to green without changing the original lightness or saturation', () => {
  document.body.innerHTML = numberedResults(1).replace('>Result</a>', '>Example Trilogy</a>');
  const [row] = api.findResultRows();
  row.cells[1].style.backgroundColor = 'rgb(220, 236, 248)';
  api.enhanceRows(document, { highlightPacks: true, thumbnailMode: 'off' });
  expect(row.style.getPropertyValue('--rargb-pack-background')).toBe('rgb(220, 248, 227)');
  expect(row.hasAttribute('data-rargb-pack-highlight')).toBe(true);
  api.enhanceRows(document, { highlightPacks: false, thumbnailMode: 'off' });
  expect(row.hasAttribute('data-rargb-pack-highlight')).toBe(false);
  expect(row.cells[1].style.backgroundColor).toBe('rgb(220, 236, 248)');
});

it.each(['modal', 'detail'])('supports hover zoom with the %s action', async (thumbnailAction) => {
  document.body.innerHTML = numberedResults(1).replace('/torrent/1', '/torrent/example-42.html');
  api.enhanceRows(document, {
    thumbnailMode: 'click',
    thumbnailAction,
    thumbnailZoom: thumbnailAction === 'detail' ? 'click' : 'hover',
  });
  const slot = document.querySelector('[data-rargb-preview]');
  const target = thumbnailAction === 'detail' ? slot.querySelector('a') : slot;
  expect(slot.querySelector('img')).toBeNull();
  target.dispatchEvent(new Event('pointerenter'));
  await vi.waitFor(() => expect(document.querySelector('.rargb-poster-viewer')).not.toBeNull());
  expect(slot.firstElementChild.tagName).toBe(thumbnailAction === 'detail' ? 'A' : 'IMG');
  if (thumbnailAction === 'detail')
    expect(slot.firstElementChild.pathname).toBe('/torrent/example-42.html');
  const viewer = document.querySelector('.rargb-poster-viewer');
  expect(viewer.style.pointerEvents).toBe('none');
  expect(viewer.querySelector('button')).toBeNull();
  target.dispatchEvent(new Event('pointerleave'));
  expect(viewer.isConnected).toBe(false);
});

it('keeps the same detail link under the pointer during a deferred hover lookup', async () => {
  document.body.innerHTML = numberedResults(1)
    .replace('/torrent/1', '/torrent/deferred-hover-42.html')
    .replace(' data-thumbnail="/preview.png"', '');
  const fetchPage = vi.fn(async () => ({
    ok: true,
    text: async () => '<img src="/static/movie/Deferred-42.jpg">',
  }));
  vi.stubGlobal('fetch', fetchPage);
  try {
    api.enhanceRows(document, {
      thumbnailMode: 'click',
      thumbnailAction: 'detail',
      thumbnailZoom: 'hover',
    });
    const slot = document.querySelector('[data-rargb-preview]');
    const link = slot.querySelector('a');
    expect(link.pathname).toBe('/torrent/deferred-hover-42.html');
    expect(fetchPage).not.toHaveBeenCalled();
    link.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
    await vi.waitFor(() => expect(document.querySelector('.rargb-poster-viewer')).not.toBeNull());
    expect(slot.querySelector('a')).toBe(link);
    expect(link.querySelector('img').style.pointerEvents).toBe('none');
    const navigate = vi.fn((event) => event.preventDefault());
    link.addEventListener('click', navigate);
    link.click();
    expect(navigate).toHaveBeenCalledOnce();
    link.dispatchEvent(new Event('pointerleave'));
  } finally {
    vi.unstubAllGlobals();
  }
});

it('opens hover-only zoom from mouse events on an already loaded image', async () => {
  document.body.innerHTML = numberedResults(1);
  api.enhanceRows(document, {
    thumbnailMode: 'always',
    thumbnailAction: 'none',
    thumbnailZoom: 'hover',
  });
  const thumbnail = document.querySelector('[data-rargb-preview] img');
  thumbnail.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  await vi.waitFor(() => expect(document.querySelector('.rargb-poster-viewer')).not.toBeNull());
  const viewer = document.querySelector('.rargb-poster-viewer');
  expect(viewer.tagName).toBe('DIV');
  expect(viewer.querySelector('img').style.pointerEvents).toBe('none');
  thumbnail.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
  expect(viewer.isConnected).toBe(false);
});

it('keeps the detail link active without hovering when zoom is off', () => {
  document.body.innerHTML = numberedResults(1).replace('/torrent/1', '/torrent/example-42.html');
  api.enhanceRows(document, {
    thumbnailMode: 'always',
    thumbnailAction: 'detail',
    thumbnailZoom: 'off',
  });
  const link = document.querySelector('[data-rargb-preview] a');
  link.parentElement.dispatchEvent(new Event('pointerenter'));
  link.focus();
  expect(link.pathname).toBe('/torrent/example-42.html');
  expect(document.querySelector('.rargb-poster-viewer')).toBeNull();
});

it('centres the enlarged poster on its thumbnail and shifts it inside the viewport at the edge', () => {
  document.body.innerHTML = numberedResults(1);
  api.enhanceRows(document, { thumbnailMode: 'always', thumbnailAction: 'modal' });
  const thumbnail = document.querySelector('[data-rargb-preview] img');
  const bounds = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(function () {
      if (this === thumbnail) return new DOMRect(window.innerWidth - 45, 250, 40, 60);
      if (this.matches('.rargb-poster-viewer')) return new DOMRect(0, 0, 240, 360);
      return new DOMRect();
    });
  try {
    thumbnail.closest('button').click();
    const viewer = document.querySelector('.rargb-poster-viewer');
    expect(viewer.style.position).toBe('absolute');
    expect(viewer.style.left).toBe(`${window.innerWidth - 252}px`);
    expect(viewer.style.top).toBe('100px');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(viewer.isConnected).toBe(false);
  } finally {
    bounds.mockRestore();
  }
});

it.each([
  ['TV/HD', 'Example.S01.1080p', 'tv'],
  ['TV/HD', 'Example.S01-S04.Complete', 'tv'],
  ['TV/HD', 'Example.S01E01E02.1080p', null],
  ['TV/HD', 'Example Season 1 Episode 2', null],
  ['Movies/HD', 'Example Trilogy 1080p', 'movie'],
  ['Movies/HD', 'The Collection (2012) 1080p', null],
  ['Music/Lossless', 'Example Collection', null],
])('classifies %s / %s as %s', (category, title, expected) => {
  document.body.innerHTML = numberedResults(1)
    .replace('>Result</a>', `>${title}</a>`)
    .replace('<td>Movies</td>', `<td>${category}</td>`);
  expect(api.packKind(api.findResultRows()[0])).toBe(expected);
});

it('filters appended results without clearing the minimum seeder filter', () => {
  document.body.innerHTML =
    '<form id="searchTorrent"><input name="search" value="Example"></form>' +
    numberedResults(1, 1).replace('>Result</a>', '>Example Trilogy</a>');
  const filter = api.addPackFilter();
  try {
    filter.checked = true;
    filter.dispatchEvent(new Event('change'));
    const preferences = { ...api.DEFAULT_SETTINGS, minimumSeeders: 2, thumbnailMode: 'off' };
    api.enhanceRows(document, preferences);
    const [original] = api.findResultRows();
    expect(original.hidden).toBe(true);
    const source = new DOMParser().parseFromString(
      numberedResults(2)
        .replace('>Result</a>', '>Example S01</a>')
        .replace('<td>Movies</td>', '<td>TV/HD</td>'),
      'text/html',
    );
    api.appendUniqueRows(source, original.parentElement, new Set(), preferences);
    const [, appended] = api.findResultRows();
    expect(appended.hidden).toBe(false);
    expect(appended.querySelector('[data-rargb-pack-badge]').textContent).toBe('TV pack');
    document.querySelector('#searchTorrent').dispatchEvent(new Event('submit'));
    expect(filter.checked).toBe(false);
    expect(original.hidden).toBe(true);
    expect(document.querySelector('[name="search"]').value).toBe('Example');
  } finally {
    filter.checked = false;
    filter.dispatchEvent(new Event('change'));
  }
});

it('uses a bare non-button element for unresolved download icons', () => {
  document.body.innerHTML = numberedResults(1);
  api.enhanceRows(document, { thumbnailMode: 'off', downloadMagnet: true });
  const icon = document.querySelector('[data-rargb-downloads] span[role="button"]');
  expect(icon.getAttribute('aria-disabled')).toBe('true');
  expect(document.querySelector('[data-rargb-downloads] button')).toBeNull();
  expect(icon.style.appearance).toBe('none');
  for (const property of ['border', 'padding', 'margin']) {
    expect(icon.style.getPropertyPriority(property)).toBe('important');
  }
});

it.each(['modal', 'detail', 'none'])(
  'honours the %s action for a loaded thumbnail',
  (thumbnailAction) => {
    document.body.innerHTML = numberedResults(1).replace('/torrent/1', '/torrent/example-42.html');
    api.enhanceRows(document, { thumbnailMode: 'always', thumbnailAction });
    const thumbnail = document.querySelector('[data-rargb-preview]');
    if (thumbnailAction === 'detail') {
      expect(thumbnail.querySelector('a').pathname).toBe('/torrent/example-42.html');
    } else if (thumbnailAction === 'none') {
      expect(thumbnail.firstElementChild.tagName).toBe('IMG');
    } else {
      thumbnail.querySelector('button').click();
      const viewer = document.querySelector('.rargb-poster-viewer');
      expect(viewer.open).toBe(true);
      expect(viewer.querySelector('img').src).toBe(thumbnail.querySelector('img').src);
      viewer.querySelector('button').click();
      expect(viewer.isConnected).toBe(false);
    }
  },
);

it('adds a single Downloads column with the enabled icons and a 2px gap', () => {
  const magnet = `magnet:?xt=urn:btih:${'a'.repeat(40)}`;
  document.body.innerHTML = numberedResults(1)
    .replace('<th>L.</th>', '<td class="header6 header40" align="center">L.</td>')
    .replace(
      'Result</a>',
      `Result</a><a href="${magnet}">Magnet</a><a href="/example.torrent">Torrent</a>`,
    );
  api.enhanceRows(document, { thumbnailMode: 'off' });
  expect(document.querySelector('[data-rargb-downloads]')).toBeNull();
  const preferences = { thumbnailMode: 'off', downloadMagnet: true, downloadTorrent: true };
  api.enhanceRows(document, preferences);
  api.enhanceRows(document, preferences);
  const headers = document.querySelectorAll('td[role="columnheader"][data-rargb-downloads]');
  expect(headers).toHaveLength(1);
  expect(headers[0].className).toBe('header6 header40');
  const icons = document.querySelector('td[data-rargb-downloads] span');
  expect(icons.style.gap).toBe('2px');
  expect([...icons.querySelectorAll('svg path')].map((path) => path.getAttribute('d'))).toEqual([
    'M3,7V13A9,9 0 0,0 12,22A9,9 0 0,0 21,13V7H17V13A5,5 0 0,1 12,18A5,5 0 0,1 7,13V7M17,5H21V2H17M3,5H7V2H3',
    'M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z',
  ]);
  expect([...icons.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
    magnet,
    new URL('/example.torrent', location.href).href,
  ]);
});

it('reuses a recommended poster for a matching search row with no thumbnail markup', () => {
  document.body.innerHTML =
    numberedResults(1).replace(
      'href="/torrent/1" data-thumbnail="/preview.png"',
      'href="/torrent/example-42.html"',
    ) + '<a href="/torrent/example-42.html"><img src="/static/movie/Example-42.jpg"></a>';
  api.indexPagePosters();
  api.enhanceRows(document, { minimumSeeders: 0, thumbnailMode: 'always' });
  expect(document.querySelector('[data-rargb-preview] img').getAttribute('src')).toBe(
    new URL('/static/movie/Example-42.jpg', location.href).href,
  );
});

it('loads and caches a same-origin detail poster and skips cross-origin metadata', async () => {
  const url = new URL('/torrent/detail-fixture-42.html', location.href);
  const fetchPage = vi.fn(async () => ({
    ok: true,
    text: async () =>
      '<meta property="og:image" content="https://example.invalid/tracker.jpg">' +
      '<img src="/static/movie/Example-42.jpg">',
  }));
  const first = api.detailResources(url, fetchPage);
  const second = api.detailResources(url, fetchPage);
  expect(first).toBe(second);
  expect((await first).poster.pathname).toBe('/static/movie/Example-42.jpg');
  expect(fetchPage).toHaveBeenCalledExactlyOnceWith(url.href, {
    mode: 'same-origin',
    credentials: 'same-origin',
    redirect: 'error',
    signal: expect.any(AbortSignal),
  });
});

it('can open settings directly from the userscript manager command', async () => {
  document.body.innerHTML = numberedResults(1);
  const { dialog, open } = api.addResultPreferences();
  const registerMenuCommand = vi.fn();
  vi.stubGlobal('GM', { registerMenuCommand });
  try {
    await api.registerSettingsMenu(open);
    expect(registerMenuCommand).toHaveBeenCalledExactlyOnceWith(
      'Open RARGB Enhanced settings',
      open,
    );
    expect(document.querySelector('.rargb-settings-open')).toBeNull();
    const [, onOpen] = registerMenuCommand.mock.calls.find(
      ([label]) => label === 'Open RARGB Enhanced settings',
    );
    onOpen();
    expect(dialog.open).toBe(true);
    expect(dialog.style.getPropertyPriority('display')).toBe('important');
  } finally {
    vi.unstubAllGlobals();
  }
});

it('opens a visible settings fallback if the native dialog throws, then restores focus', () => {
  document.body.innerHTML = numberedResults(1);
  const focusTarget = document.body.appendChild(document.createElement('button'));
  focusTarget.focus();
  const { open, dialog } = api.addResultPreferences();
  dialog.showModal = vi.fn(() => {
    throw new DOMException('Dialog unavailable', 'InvalidStateError');
  });
  open();
  expect(dialog.open).toBe(true);
  expect(dialog.classList.contains('rargb-settings-fallback')).toBe(true);
  expect(document.querySelector('.rargb-settings-backdrop').hidden).toBe(false);
  expect(document.activeElement).toBe(dialog.querySelector('select'));
  dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(dialog.open).toBe(false);
  expect(document.querySelector('.rargb-settings-backdrop').hidden).toBe(true);
  expect(document.activeElement).toBe(focusTarget);
});

it('keeps a static thumbnail from fetched hover markup without retaining its handler', () => {
  document.body.innerHTML = numberedResults(1);
  const source = new DOMParser().parseFromString(numberedResults(2), 'text/html');
  const link = source.querySelector('[data-thumbnail]');
  link.removeAttribute('data-thumbnail');
  link.setAttribute(
    'onmouseover',
    'return overlib(\'<img src="https://images.example.test/cover.jpg">\')',
  );
  api.appendUniqueRows(source, document.querySelector('tbody'));
  const row = document.querySelector('a[href="/torrent/2"]').closest('tr');
  expect(row.querySelector('[onmouseover]')).toBeNull();
  const preview = row.cells[1].querySelector('button');
  preview.click();
  expect(row.cells[1].querySelector('[data-rargb-preview] img').src).toBe(
    'https://images.example.test/cover.jpg',
  );
});

it('groups settings in a dialog and saves the selected pagination and thumbnail modes', async () => {
  document.body.innerHTML = numberedResults(1);
  const onSave = vi.fn();
  const reload = vi.fn();
  const { open, dialog } = api.addResultPreferences({ onSave, reload });
  open();
  expect(dialog.open).toBe(true);
  expect([...dialog.querySelectorAll('legend')].map((legend) => legend.textContent)).toEqual([
    'Previews',
    'Result filters',
    'Browsing',
    'Downloads',
    'Diagnostics',
  ]);
  const [thumbnails, thumbnailAction, pagination] = dialog.querySelectorAll('select');
  expect([...thumbnailAction.options].map((option) => option.value)).toEqual([
    'click',
    'hover',
    'detail',
    'hover-detail',
    'none',
  ]);
  thumbnails.value = 'always';
  thumbnailAction.value = 'detail';
  pagination.value = 'manual';
  dialog.querySelector('button[type="submit"]').click();
  await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({
      thumbnailMode: 'always',
      thumbnailAction: 'detail',
      thumbnailZoom: 'off',
      infiniteScrolling: true,
      manualPagination: true,
    }),
  );
});

it('resets preferences from the dialog without a separate menu command', async () => {
  document.body.innerHTML = numberedResults(1);
  const checkbox = api.addPackFilter();
  checkbox.checked = true;
  checkbox.dispatchEvent(new Event('change'));
  const onReset = vi.fn();
  const reload = vi.fn();
  const { open, dialog } = api.addResultPreferences({ onReset, reload });
  open();
  [...dialog.querySelectorAll('button')]
    .find((button) => button.textContent === 'Reset to defaults')
    .click();
  await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
  expect(onReset).toHaveBeenCalledOnce();
  expect(history.state.rargbEnhancedPacksOnReload).toBe(location.href);
  checkbox.parentElement.remove();
  const restored = api.addPackFilter();
  expect(restored.checked).toBe(true);
  expect(history.state.rargbEnhancedPacksOnReload).toBeUndefined();
  restored.parentElement.remove();
  expect(api.addPackFilter().checked).toBe(false);
});

it('uses previously advertised page links when a fetched pager omits its current marker', async () => {
  history.replaceState({}, '', '/torrents');
  const page = (number, pager = '', category = 'Movies') =>
    numberedResults(number)
      .replace(/<div>Pages:[\s\S]*?<\/div>/, pager)
      .replace('<td>Movies</td>', `<td><a href="?category=1">${category}</a></td>`);
  document.body.innerHTML = page(
    1,
    '<div>Pages: <span>1</span> <a href="?p=2">2</a> <a href="?p=3">3</a> <a href="?p=4">4</a></div>',
  );
  const fetchPage = vi.fn(async (url) => {
    const number = Number(new URL(url).searchParams.get('p'));
    return {
      ok: true,
      text: async () =>
        page(
          number,
          number === 2 ? '<div>Pages: <a href="?p=1">1</a> <i>2</i></div>' : '',
          number === 2 ? 'XXX/Video' : 'Movies',
        ),
    };
  });
  const controller = api.createPaginationController({ fetchPage, wait: async () => {} });
  await expect(controller.loadNext()).resolves.toMatchObject({ status: 'loaded' });
  expect(document.querySelector('a[href="/torrent/2"]')).toBeNull();
  await expect(controller.loadNext()).resolves.toMatchObject({ status: 'loaded' });
  await expect(controller.loadNext()).resolves.toMatchObject({ status: 'end' });
  expect(fetchPage.mock.calls.map(([url]) => new URL(url).searchParams.get('p'))).toEqual([
    '2',
    '3',
    '4',
  ]);
  expect(document.querySelector('a[href="/torrent/4"]')).not.toBeNull();
});

it('reads a linked current page and preserves repeated filters when following the next link', () => {
  document.body.innerHTML = `
    <nav>Pages: <a aria-current="page" href="?page=2">2</a> <a href="?page=3">3</a></nav>`;
  const current = new URL('/torrents?page=2&category=movies&category=tv', location.origin);
  const next = api.findNextPageUrl(document, current);
  expect(next.searchParams.get('page')).toBe('3');
  expect(next.searchParams.getAll('category')).toEqual(['movies', 'tv']);
});

it('keeps distinct result IDs supplied as URL query parameters', () => {
  const rows = new DOMParser()
    .parseFromString(
      '<table><tr><td>Category</td><td><a href="/torrent?id=12">A</a></td></tr>' +
        '<tr><td>Category</td><td><a href="/torrent?id=13">B</a></td></tr></table>',
      'text/html',
    )
    .querySelectorAll('tr');
  expect(api.torrentKey(rows[0])).not.toBe(api.torrentKey(rows[1]));
});

const numberedResults = (page, seeds = 3) => `
  <table><tr><th>Cat.</th><th>File</th><th>Category</th><th>Added</th>
    <th>Size</th><th>S.</th><th>L.</th></tr>
    <tr><td><img src="/category.png" alt="Movies"></td>
      <td><a href="/torrent/${page}" data-thumbnail="/preview.png">Result</a></td>
      <td>Movies</td><td></td><td></td><td>${seeds}</td><td>0</td></tr>
  </table>
  <div>Pages: <span>${page}</span>
    ${page === 1 ? '<a href="?page=2">2</a> <a href="?page=12">&gt;&gt;</a>' : '<a href="?page=1">1</a>'}
  </div>`;

it('loads the next numbered page manually and keeps the native pager', async () => {
  document.body.innerHTML = numberedResults(1);
  const fetchPage = vi.fn(async () => ({ ok: true, text: async () => numberedResults(2) }));
  api.enableInfiniteScrolling(
    document,
    { manualPagination: true },
    { fetchPage, wait: async () => {} },
  );
  expect(fetchPage).not.toHaveBeenCalled();
  document.querySelector('#rargb-enhanced-scroll-status button').click();
  await vi.waitFor(() => expect(document.querySelector('a[href="/torrent/2"]')).not.toBeNull());
  expect(new URL(fetchPage.mock.calls[0][0]).searchParams.get('q')).toBe('example');
  expect(document.querySelector('a[href="?page=2"]')).not.toBeNull();
  expect(document.querySelector('[role="status"]').textContent).toBe('All results loaded');
});

it('hides the bottom pager and uses the top pager to load and jump between numbered blocks', async () => {
  history.replaceState({}, '', '/torrents');
  const firstPager =
    '<div id="pager_links">Pages: <b>1</b> <a href="/torrents/2/">2</a> <a href="/torrents/3/">3</a></div>';
  const table = numberedResults(1).replace(/<div>Pages:[\s\S]*?<\/div>/, '');
  document.body.innerHTML = firstPager + table + firstPager;
  const fetchPage = vi.fn(async (href) => {
    const page = Number(new URL(href).pathname.split('/')[2]);
    return {
      ok: true,
      text: async () => numberedResults(page).replace(/<div>Pages:[\s\S]*?<\/div>/, ''),
    };
  });
  const original = HTMLElement.prototype.scrollIntoView;
  const scroll = vi.fn();
  HTMLElement.prototype.scrollIntoView = scroll;
  try {
    const filter = api.addPackFilter();
    filter.checked = true;
    filter.dispatchEvent(new Event('change'));
    api.enableInfiniteScrolling(
      document,
      { manualPagination: true },
      { fetchPage, wait: async () => {} },
    );
    const [top, bottom] = document.querySelectorAll('[id="pager_links"]');
    expect(top.style.display).not.toBe('none');
    expect(bottom.style.display).toBe('none');
    top.querySelector('a[href="/torrents/3/"]').click();
    await vi.waitFor(() => expect(scroll).toHaveBeenCalledTimes(1));
    expect(filter.checked).toBe(false);
    expect(fetchPage.mock.calls.map(([href]) => new URL(href).pathname)).toEqual([
      '/torrents/2/',
      '/torrents/3/',
    ]);
    expect(scroll.mock.contexts[0].querySelector('a[href="/torrent/3"]')).not.toBeNull();
    top.querySelector('a[href="/torrents/2/"]').click();
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(scroll.mock.contexts[1].querySelector('a[href="/torrent/2"]')).not.toBeNull();
    expect(top.querySelector('[aria-current="page"]').textContent).toBe('2');
    [...top.querySelectorAll('a')].find((link) => link.textContent === '1').click();
    expect(scroll.mock.contexts[2].querySelector('a[href="/torrent/1"]')).not.toBeNull();
  } finally {
    if (original) HTMLElement.prototype.scrollIntoView = original;
    else delete HTMLElement.prototype.scrollIntoView;
  }
});

it.each([3, 9])(
  'checks subsequent pages for packs and stops at the target or batch limit (pack on %s)',
  async (packPage) => {
    history.replaceState({}, '', '/torrents');
    const pageHtml = (page) =>
      numberedResults(page)
        .replace(
          /<div>Pages:[\s\S]*?<\/div>/,
          `<div>Pages: <b>${page}</b> <a href="/torrents/${page + 1}/">${page + 1}</a></div>`,
        )
        .replace('>Result</a>', page === packPage ? '>Example Trilogy</a>' : '>Single movie</a>');
    document.body.innerHTML = pageHtml(1);
    const filter = api.addPackFilter();
    const fetchPage = vi.fn(async (href) => ({
      ok: true,
      text: async () => pageHtml(Number(new URL(href).pathname.split('/')[2])),
    }));
    const { status } = api.enableInfiniteScrolling(
      document,
      { manualPagination: true },
      { fetchPage, wait: async () => {} },
    );
    expect(fetchPage).not.toHaveBeenCalled();
    filter.checked = true;
    filter.dispatchEvent(new Event('change'));
    try {
      await vi.waitFor(() =>
        expect(status.textContent).toContain(packPage === 3 ? '1 packs shown.' : 'Find more packs'),
      );
      expect(fetchPage).toHaveBeenCalledTimes(packPage === 3 ? 2 : 5);
      expect(api.findResultRows().filter((row) => !row.hidden)).toHaveLength(
        packPage === 3 ? 1 : 0,
      );
    } finally {
      filter.checked = false;
      filter.dispatchEvent(new Event('change'));
    }
  },
);

it('keeps both TV and movie packs when Packs only is checked', () => {
  document.body.innerHTML = numberedResults(1).replace('>Result</a>', '>Example Trilogy</a>');
  const [movie] = api.findResultRows();
  const tv = movie.cloneNode(true);
  tv.cells[1].querySelector('a').textContent = 'Example S01';
  tv.cells[2].textContent = 'TV/HD';
  const ordinary = tv.cloneNode(true);
  ordinary.cells[1].querySelector('a').textContent = 'Example S01E04';
  movie.parentElement.append(tv, ordinary);
  const checkbox = api.addPackFilter();
  expect(checkbox.type).toBe('checkbox');
  expect(checkbox.checked).toBe(false);
  checkbox.checked = true;
  checkbox.dispatchEvent(new Event('change'));
  expect([movie.hidden, tv.hidden, ordinary.hidden]).toEqual([false, false, true]);
  checkbox.checked = false;
  checkbox.dispatchEvent(new Event('change'));
  expect(ordinary.hidden).toBe(false);
});

it('adds a native-style Thumb column without shifting the existing column lookups', () => {
  document.body.innerHTML = numberedResults(1).replace(
    '<th>Cat.</th>',
    '<td class="header6 header40" align="center">Cat.</td>',
  );
  const row = api.findResultRows()[0];
  api.enhanceRows(document, { minimumSeeders: 4, thumbnailMode: 'click' });
  expect(row.hidden).toBe(true);
  api.enhanceRows(document, { minimumSeeders: 0, thumbnailMode: 'click' });
  expect(row.hidden).toBe(false);
  const thumbHeader = document.querySelector('td[role="columnheader"][data-rargb-thumb]');
  expect(thumbHeader.textContent).toBe('Thumb');
  expect(thumbHeader.className).toBe('header6 header40');
  expect(thumbHeader.cellIndex).toBe(1);
  expect(row.cells[0].querySelectorAll('img')).toHaveLength(1);
  expect(row.cells[0].querySelector('img').getAttribute('alt')).toBe('Movies');
  const thumbCell = row.cells[1];
  thumbCell.querySelector('button').click();
  const slot = thumbCell.querySelector('[data-rargb-preview]');
  const poster = slot.querySelector('img');
  expect(poster.style.objectFit).toBe('contain');
  expect(poster.getAttribute('src')).toBe(new URL('/preview.png', location.href).href);
  poster.dispatchEvent(new Event('error'));
  expect(slot.style.height).toBe('60px');
  expect(slot.querySelector('[aria-label="Preview unavailable"]')).not.toBeNull();
  const source = new DOMParser().parseFromString(
    numberedResults(2).replace('<td>Movies</td>', '<td>XXX/Video</td>'),
    'text/html',
  );
  api.appendUniqueRows(source, row.parentElement);
  expect(document.querySelector('a[href="/torrent/2"]')).toBeNull();
});

it('automatically loads the numbered next page when the results footer intersects', async () => {
  document.body.innerHTML = numberedResults(1);
  let intersect;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback) {
        intersect = callback;
      }
      observe() {}
      unobserve() {}
    },
  );
  try {
    const fetchPage = vi.fn(async () => ({ ok: true, text: async () => numberedResults(2) }));
    api.enableInfiniteScrolling(
      document,
      { manualPagination: false },
      {
        fetchPage,
        wait: async () => {},
      },
    );
    expect(fetchPage).not.toHaveBeenCalled();
    intersect([{ isIntersecting: true }]);
    await vi.waitFor(() => expect(document.querySelector('a[href="/torrent/2"]')).not.toBeNull());
    expect(fetchPage).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});

beforeEach(() => {
  document.documentElement.innerHTML = '<head></head><body></body>';
  history.replaceState({}, '', '/search?q=example&category=movies');
  sessionStorage.clear();
});

describe('settings', () => {
  it('provides the documented defaults', () => {
    expect(api.DEFAULT_SETTINGS).toEqual({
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
  });

  it('loads persisted settings and fills missing values', async () => {
    const manager = { getValue: vi.fn().mockResolvedValue({ hideAdultContent: false }) };
    expect(await api.loadSettings(manager)).toMatchObject({
      hideAdultContent: false,
      infiniteScrolling: true,
    });
  });

  it('resets manager storage and returns fresh defaults', async () => {
    const manager = { deleteValue: vi.fn().mockResolvedValue(undefined) };
    const value = await api.resetSettings(manager);
    expect(manager.deleteValue).toHaveBeenCalledWith('settings');
    expect(value).toEqual(api.DEFAULT_SETTINGS);
    expect(value).not.toBe(api.DEFAULT_SETTINGS);
  });

  it('supports modern asynchronous userscript APIs', async () => {
    const scope = { GM: { getValue: vi.fn().mockResolvedValue('modern') } };
    expect(await api.resolveApi(scope).getValue('key', 'fallback')).toBe('modern');
  });

  it('supports legacy synchronous userscript APIs', async () => {
    const scope = { GM_getValue: vi.fn().mockReturnValue('legacy') };
    expect(await api.resolveApi(scope).getValue('key', 'fallback')).toBe('legacy');
  });
});

describe('adult filtering', () => {
  it('uses category metadata and leaves non-adult results visible', () => {
    document.documentElement.innerHTML = fixture('results.html');
    expect(api.filterRows(document, api.DEFAULT_SETTINGS, new URL(location.href))).toBe(1);
    expect(document.querySelector('[data-torrent-id="101"]')).not.toBeNull();
    expect(document.querySelector('[data-torrent-id="102"]')).toBeNull();
  });

  it('does not infer adult content from a legitimate title', () => {
    document.body.innerHTML = `
      <div data-results><article data-torrent-id="1">
        <span data-category-name="Movies">Movies</span><a href="/torrent/1">Adult Life Skills</a>
      </article></div>`;
    expect(api.filterRows()).toBe(0);
  });

  it('respects an explicitly selected adult category', () => {
    document.documentElement.innerHTML = fixture('results.html').replace(
      '<option value="adult">XXX (Adult)</option>',
      '<option value="adult" selected>XXX (Adult)</option>',
    );
    const url = new URL('/search?category=adult', location.origin);
    expect(api.hasExplicitAdultFilter(url, document)).toBe(true);
    expect(api.filterRows(document, api.DEFAULT_SETTINGS, url)).toBe(0);
  });

  it('filters rows inserted after initial processing', () => {
    document.body.innerHTML = '<div data-results></div>';
    const container = document.querySelector('[data-results]');
    container.innerHTML = `<article data-torrent-id="2">
      <span data-category="Adult">Adult</span><a href="/torrent/2">Title</a>
    </article>`;
    expect(api.filterRows(container)).toBe(1);
    expect(container.children).toHaveLength(0);
  });

  it('tolerates missing and unexpected DOM structures', () => {
    document.body.innerHTML = '<main><p>No results here</p></main>';
    expect(() => api.filterRows()).not.toThrow();
    expect(api.filterRows()).toBe(0);
  });
});

describe('pagination', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = fixture('results.html');
  });

  it('detects a same-origin next page while preserving query parameters', () => {
    const next = api.findNextPageUrl(document, new URL(location.href));
    expect(next.pathname).toBe('/search');
    expect(next.searchParams.get('q')).toBe('example');
    expect(next.searchParams.get('category')).toBe('movies');
    expect(next.searchParams.get('page')).toBe('2');
  });

  it('rejects cross-origin pagination', () => {
    document.querySelector('[rel="next"]').href = 'https://attacker.invalid/page/2';
    expect(api.findNextPageUrl(document, new URL(location.href))).toBeNull();
  });

  it('prevents concurrent duplicate requests', async () => {
    let resolveRequest;
    const response = new Promise((resolve) => {
      resolveRequest = resolve;
    });
    const fetchPage = vi.fn(() => response);
    const controller = api.createPaginationController({
      root: document,
      fetchPage,
      wait: async () => {},
    });
    const first = controller.loadNext();
    const second = controller.loadNext();
    resolveRequest({ ok: true, text: async () => fixture('next-page.html') });
    expect(await first).toEqual(await second);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it('removes duplicate results and unsafe fetched content', () => {
    const source = new DOMParser().parseFromString(
      fixture('next-page.html')
        .replaceAll('102', '101')
        .replace('</a>', '<script>alert(1)</script></a>'),
      'text/html',
    );
    const destination = document.querySelector('[data-results] tbody');
    const seen = new Set(api.findResultRows(document).map(api.torrentKey));
    expect(api.appendUniqueRows(source, destination, seen)).toBe(1);
    expect(destination.querySelectorAll('[data-torrent-id="101"]')).toHaveLength(1);
    expect(destination.querySelector('script')).toBeNull();
    expect(destination.querySelector('[onclick]')).toBeNull();
  });

  it('continues after an entirely filtered page when another page exists', async () => {
    const adultOnly = fixture('next-page.html').replace(
      'data-category-name="TV">TV',
      'data-category-name="XXX">XXX',
    );
    const controller = api.createPaginationController({
      root: document,
      fetchPage: async () => ({ ok: true, text: async () => adultOnly }),
      wait: async () => {},
    });
    const result = await controller.loadNext();
    expect(result.appended).toBe(1);
    expect(controller.ended).toBe(false);
    expect(document.querySelector('[data-torrent-id="103"]')).toBeNull();
  });

  it('detects the final page', async () => {
    const finalPage = fixture('next-page.html').replace(/<nav[\s\S]*?<\/nav>/, '');
    const controller = api.createPaginationController({
      root: document,
      fetchPage: async () => ({ ok: true, text: async () => finalPage }),
      wait: async () => {},
    });
    expect((await controller.loadNext()).status).toBe('end');
    expect(controller.ended).toBe(true);
  });

  it('allows retries after network failures', async () => {
    const fetchPage = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ok: true, text: async () => fixture('next-page.html') });
    const controller = api.createPaginationController({
      root: document,
      fetchPage,
      wait: async () => {},
    });
    await expect(controller.loadNext()).rejects.toThrow('offline');
    await expect(controller.loadNext()).resolves.toMatchObject({ appended: 1 });
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });
});

describe('automatic seed sorting', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = fixture('results.html');
  });

  it('uses the native descending seed link and preserves search parameters', () => {
    const decision = api.defaultSortDecision();
    expect(decision.action).toBe('redirect');
    expect(decision.url.searchParams.get('q')).toBe('example');
    expect(decision.url.searchParams.get('category')).toBe('movies');
    expect(decision.url.searchParams.get('sort')).toBe('seeders');
    expect(decision.url.searchParams.get('order')).toBe('desc');
  });

  it('does not redirect when already sorted', () => {
    history.replaceState({}, '', '/search?q=example&category=movies&sort=seeders&order=desc');
    expect(api.defaultSortDecision().action).toBe('already-sorted');
  });

  it('respects and remembers a manual sort override', () => {
    history.replaceState({}, '', '/search?q=example&category=movies&sort=date&order=desc');
    expect(api.defaultSortDecision().action).toBe('respect-manual');
    expect(sessionStorage.getItem('rargb-enhanced:manual-sort')).toBe('true');
    history.replaceState({}, '', '/search?q=example&category=movies');
    expect(api.defaultSortDecision().action).toBe('respect-manual');
  });
});

it('discovers sortable native headers and applies the selected direction without losing filters', async () => {
  history.replaceState({}, '', '/torrents?category=tv&category=movies&order=seeders&by=DESC');
  document.body.innerHTML = numberedResults(1)
    .replace('<th>Added</th>', '<td><a href="?order=data&by=DESC">Added</a></td>')
    .replace('<th>Size</th>', '<td><a href="?order=size&by=DESC">Size</a></td>')
    .replace('<th>S.</th>', '<td><a href="?order=seeders&by=ASC">S.</a></td>')
    .replace('<th>L.</th>', '<td><a href="?order=leechers&by=DESC">L.</a></td>');
  const navigate = vi.fn();
  const onSave = vi.fn();
  const { dialog } = api.addResultPreferences({ onSave, navigate });
  const [, , , sorting, direction] = dialog.querySelectorAll('select');
  expect([...sorting.options].map((option) => option.textContent)).toEqual([
    'Site default',
    'Added',
    'Size',
    'Seeders',
    'Leechers',
  ]);
  sorting.value = 'size';
  direction.value = 'asc';
  dialog.querySelector('button[type="submit"]').click();
  await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({ sortField: 'size', sortDirection: 'asc' }),
  );
  const target = new URL(navigate.mock.calls[0][0]);
  expect(target.searchParams.get('order')).toBe('size');
  expect(target.searchParams.get('by')).toBe('ASC');
  expect(target.searchParams.getAll('category')).toEqual(['tv', 'movies']);
});

it('migrates the previous automatic seeder setting', () => {
  expect(api.normaliseSettings({ automaticSeedSorting: false }).sortField).toBe('site');
  expect(api.normaliseSettings({ automaticSeedSorting: true })).toMatchObject({
    sortField: 'seeders',
    sortDirection: 'desc',
  });
});
