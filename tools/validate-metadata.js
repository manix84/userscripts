import { readFile, readdir } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const scriptsRoot = join(root, 'scripts');
const requiredFields = [
  'name',
  'namespace',
  'version',
  'description',
  'author',
  'grant',
  'run-at',
  'homepageURL',
  'supportURL',
  'updateURL',
  'downloadURL',
  'license',
];
const semver =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

export const parseMetadata = (source) => {
  const block = source.match(/\/\/ ==UserScript==([\s\S]*?)\/\/ ==\/UserScript==/);
  if (!block) return null;
  const entries = [...block[1].matchAll(/^\/\/[ \t]+@(\S+)[ \t]+(\S[^\r\n]*)$/gm)];
  return entries.reduce((metadata, [, key, value]) => {
    metadata[key] = metadata[key] ? [].concat(metadata[key], value.trim()) : value.trim();
    return metadata;
  }, {});
};

export const validateMetadata = ({ file, source, readme, rootReadme, names }) => {
  const errors = [];
  const metadata = parseMetadata(source);
  if (!metadata) return [`${file}: missing userscript metadata block`];
  if (!metadata.match && !metadata.include) errors.push(`${file}: missing @match or @include`);

  for (const field of requiredFields) {
    if (!metadata[field] || (Array.isArray(metadata[field]) && metadata[field].length === 0)) {
      errors.push(`${file}: missing @${field}`);
    }
  }
  if (metadata.version && !semver.test(metadata.version)) {
    errors.push(`${file}: @version must be valid semantic versioning`);
  }
  if (!basename(file).endsWith('.user.js')) {
    errors.push(`${file}: userscript filename must end with .user.js`);
  }
  if (metadata.name && names.has(metadata.name))
    errors.push(`${file}: duplicate @name ${metadata.name}`);
  if (metadata.name) names.add(metadata.name);
  if (metadata.author !== 'manix84') errors.push(`${file}: @author must be manix84`);
  if (metadata.license !== 'MIT') errors.push(`${file}: @license must be MIT`);
  if (metadata.version && !readme.includes(metadata.version)) {
    errors.push(`${file}: README.md must mention metadata version ${metadata.version}`);
  }
  if (metadata.version && !rootReadme.includes(metadata.version)) {
    errors.push(`${file}: root README.md must mention metadata version ${metadata.version}`);
  }
  for (const key of ['updateURL', 'downloadURL']) {
    if (
      metadata[key] &&
      !metadata[key].startsWith('https://raw.githubusercontent.com/manix84/userscripts/main/')
    ) {
      errors.push(`${file}: @${key} must use the repository raw main-branch URL`);
    }
    if (metadata[key] && !metadata[key].endsWith(basename(file))) {
      errors.push(`${file}: @${key} filename does not match ${basename(file)}`);
    }
  }
  return errors;
};

const main = async () => {
  const rootReadme = await readFile(join(root, 'README.md'), 'utf8');
  const directories = (await readdir(scriptsRoot, { withFileTypes: true })).filter((entry) =>
    entry.isDirectory(),
  );
  const names = new Set();
  const errors = [];

  for (const directory of directories) {
    const directoryPath = join(scriptsRoot, directory.name);
    const files = (await readdir(directoryPath)).filter((file) => file.endsWith('.user.js'));
    const readme = await readFile(join(directoryPath, 'README.md'), 'utf8');
    if (files.length !== 1)
      errors.push(`${relative(root, directoryPath)}: expected exactly one .user.js file`);
    for (const filename of files) {
      const file = join(directoryPath, filename);
      errors.push(
        ...validateMetadata({
          file: relative(root, file),
          source: await readFile(file, 'utf8'),
          readme,
          rootReadme,
          names,
        }),
      );
    }
  }

  if (errors.length > 0) {
    console.error(errors.map((error) => `- ${error}`).join('\n'));
    process.exitCode = 1;
    return;
  }
  console.info(`Validated metadata for ${names.size} userscript${names.size === 1 ? '' : 's'}.`);
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
