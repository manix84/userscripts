import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import '../rargb-enhanced.user.js';

const testDirectory = join(process.cwd(), 'scripts', 'rargb-enhanced', 'tests');
const fixture = (name) => readFileSync(join(testDirectory, 'fixtures', name), 'utf8');

const api = globalThis.__RARGB_ENHANCED_TEST_API__;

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
    await api.registerMenus(open);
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
  const { opener, dialog } = api.addResultPreferences();
  dialog.showModal = vi.fn(() => {
    throw new DOMException('Dialog unavailable', 'InvalidStateError');
  });
  opener.click();
  expect(dialog.open).toBe(true);
  expect(dialog.classList.contains('rargb-settings-fallback')).toBe(true);
  expect(document.querySelector('.rargb-settings-backdrop').hidden).toBe(false);
  expect(document.activeElement).toBe(dialog.querySelector('select'));
  dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(dialog.open).toBe(false);
  expect(document.querySelector('.rargb-settings-backdrop').hidden).toBe(true);
  expect(document.activeElement).toBe(opener);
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
  const { opener, dialog } = api.addResultPreferences({ onSave, reload });
  opener.click();
  expect(dialog.open).toBe(true);
  expect([...dialog.querySelectorAll('legend')].map((legend) => legend.textContent)).toEqual([
    'Previews',
    'Result filters',
    'Browsing',
    'Downloads',
    'Diagnostics',
  ]);
  const [thumbnails, thumbnailAction, pagination] = dialog.querySelectorAll('select');
  thumbnails.value = 'always';
  thumbnailAction.value = 'detail';
  pagination.value = 'manual';
  dialog.querySelector('button[type="submit"]').click();
  await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({
      thumbnailMode: 'always',
      thumbnailAction: 'detail',
      infiniteScrolling: true,
      manualPagination: true,
    }),
  );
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
      automaticSeedSorting: true,
      debugLogging: false,
      thumbnailMode: 'click',
      thumbnailAction: 'modal',
      downloadMagnet: false,
      downloadTorrent: false,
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
    const decision = api.seedSortDecision();
    expect(decision.action).toBe('redirect');
    expect(decision.url.searchParams.get('q')).toBe('example');
    expect(decision.url.searchParams.get('category')).toBe('movies');
    expect(decision.url.searchParams.get('sort')).toBe('seeders');
    expect(decision.url.searchParams.get('order')).toBe('desc');
  });

  it('does not redirect when already sorted', () => {
    history.replaceState({}, '', '/search?q=example&category=movies&sort=seeders&order=desc');
    expect(api.seedSortDecision().action).toBe('already-sorted');
  });

  it('respects and remembers a manual sort override', () => {
    history.replaceState({}, '', '/search?q=example&category=movies&sort=date&order=desc');
    expect(api.seedSortDecision().action).toBe('respect-manual');
    expect(sessionStorage.getItem('rargb-enhanced:manual-sort')).toBe('true');
    history.replaceState({}, '', '/search?q=example&category=movies');
    expect(api.seedSortDecision().action).toBe('respect-manual');
  });
});
