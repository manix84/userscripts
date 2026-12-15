import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('adds one VS Code link before the native download action', () => {
  document.body.innerHTML = `
    <input id="clone-with-https" value="https://github.com/manix84/userscripts.git">
    <ul aria-label="Repository actions">
      <li><a href="/archive.zip" download target="_blank" ping="/metrics"><svg></svg>
        <span data-component="ActionList.Item.Label">Download ZIP</span>
      </a></li>
    </ul>`;
  try {
    window.eval(
      readFileSync('scripts/github-open-in-vscode/github-open-in-vscode.user.js', 'utf8'),
    );
    document.dispatchEvent(new Event('turbo:load'));
    const actions = document.querySelector('ul');
    expect(actions.children).toHaveLength(2);
    expect(actions.firstElementChild.querySelector('a').href).toBe(
      'vscode://vscode.git/clone?url=https%3A%2F%2Fgithub.com%2Fmanix84%2Fuserscripts.git',
    );
    expect(actions.lastElementChild.textContent.trim()).toBe('Download ZIP');
    const cloneLink = actions.firstElementChild.querySelector('a');
    for (const attribute of ['download', 'target', 'ping']) {
      expect(cloneLink.hasAttribute(attribute)).toBe(false);
      expect(actions.lastElementChild.querySelector('a').hasAttribute(attribute)).toBe(true);
    }
    document.querySelector('input').value = 'https://github.com/manix84/another.git';
    document.dispatchEvent(new Event('turbo:load'));
    expect(actions.firstElementChild.querySelector('a').href).toContain('another.git');
  } finally {
    document.body.replaceChildren();
  }
});
