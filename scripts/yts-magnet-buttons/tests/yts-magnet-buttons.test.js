import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

it('converts local torrent links and preserves unsupported download actions', () => {
  const hash = 'a'.repeat(40);
  document.body.innerHTML = `
    <section id="movie-info" data-movie-id="1">
      <h1>Example</h1>
      <a id="local" href="/torrent/download/${hash}">1080p</a>
      <a id="external" href="https://example.invalid/torrent/download/${hash}">External</a>
      <a id="unsupported" href="/torrent/download/legacy">Legacy</a>
    </section>`;
  vi.stubGlobal(
    'MutationObserver',
    class {
      observe() {}
    },
  );
  try {
    window.eval(readFileSync('scripts/yts-magnet-buttons/yts-magnet-buttons.user.js', 'utf8'));
  } finally {
    vi.unstubAllGlobals();
  }

  expect(document.querySelector('#local').href).toBe(
    `magnet:?xt=urn:btih:${hash.toUpperCase()}&dn=Example%20-%201080p`,
  );
  expect(document.querySelector('#external').protocol).toBe('https:');

  const unsupported = document.querySelector('#unsupported');
  let reachedNativeHandler = false;
  unsupported.addEventListener('click', (event) => {
    reachedNativeHandler = !event.defaultPrevented;
    event.preventDefault();
  });
  unsupported.click();
  expect(reachedNativeHandler).toBe(true);
});
