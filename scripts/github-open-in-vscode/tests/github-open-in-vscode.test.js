import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

it('adds one VS Code link before the native download action', () => {
  document.body.innerHTML = `
    <input id="clone-with-https" value="https://github.com/manix84/userscripts.git">
    <ul aria-label="Repository actions">
      <li><a href="/archive.zip"><svg></svg>
        <span data-component="ActionList.Item.Label">Download ZIP</span>
      </a></li>
    </ul>`;
  const interval = vi.spyOn(window, 'setInterval').mockReturnValue(1);
  try {
    window.eval(
      readFileSync('scripts/github-open-in-vscode/github-open-in-vscode.user.js', 'utf8'),
    );
    interval.mock.calls[0][0]();
    const actions = document.querySelector('ul');
    expect(actions.children).toHaveLength(2);
    expect(actions.firstElementChild.querySelector('a').href).toBe(
      'vscode://vscode.git/clone?url=https%3A%2F%2Fgithub.com%2Fmanix84%2Fuserscripts.git',
    );
    expect(actions.lastElementChild.textContent.trim()).toBe('Download ZIP');
  } finally {
    interval.mockRestore();
    document.body.replaceChildren();
  }
});
