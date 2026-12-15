import { describe, expect, it } from 'vitest';
import { parseMetadata, validateMetadata } from './validate-metadata.js';

const validSource = `// ==UserScript==
// @name         Example Script
// @namespace    https://github.com/manix84/userscripts
// @version      1.2.3
// @description  Example.
// @author       manix84
// @match        https://example.com/*
// @grant        none
// @run-at       document-idle
// @homepageURL  https://github.com/manix84/userscripts
// @supportURL   https://github.com/manix84/userscripts/issues
// @updateURL    https://raw.githubusercontent.com/manix84/userscripts/main/scripts/example/example.user.js
// @downloadURL  https://raw.githubusercontent.com/manix84/userscripts/main/scripts/example/example.user.js
// @license      MIT
// ==/UserScript==`;

describe('metadata validation', () => {
  it('preserves metadata after a valueless directive', () => {
    const source = validSource.replace('// @grant', '// @noframes\n// @grant');
    expect(parseMetadata(source).grant).toBe('none');
  });

  it('parses repeated metadata fields', () => {
    const metadata = parseMetadata(
      validSource.replace('// @grant        none', '// @grant        one\n// @grant        two'),
    );
    expect(metadata.grant).toEqual(['one', 'two']);
    expect(metadata.version).toBe('1.2.3');
  });

  it('accepts a complete and documented userscript', () => {
    expect(
      validateMetadata({
        file: 'scripts/example/example.user.js',
        source: validSource,
        readme: 'Current version 1.2.3',
        rootReadme: 'Example Script | 1.2.3',
        names: new Set(),
      }),
    ).toEqual([]);
  });

  it('reports invalid versions, duplicate names and mismatched filenames', () => {
    const errors = validateMetadata({
      file: 'scripts/example/wrong.user.js',
      source: validSource.replace('@version      1.2.3', '@version      latest'),
      readme: 'latest',
      rootReadme: 'latest',
      names: new Set(['Example Script']),
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('valid semantic versioning'),
        expect.stringContaining('duplicate @name'),
        expect.stringContaining('@updateURL filename does not match'),
      ]),
    );
  });
});
