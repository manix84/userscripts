import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseMetadata } from './validate-metadata.js';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

const release = () => {
  const [slug, ...options] = process.argv.slice(2);
  const [option] = options;
  if (
    !slug ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
    options.length > 1 ||
    (option && !['--dry-run', '--push'].includes(option))
  ) {
    throw new Error('Usage: npm run release -- <script-slug> [--dry-run | --push]');
  }

  const path = `scripts/${slug}/${slug}.user.js`;
  const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const version = parseMetadata(source)?.version;
  if (typeof version !== 'string') throw new Error(`Expected one @version in ${path}.`);

  execFileSync('npm', ['run', 'validate'], { cwd, stdio: 'inherit' });
  const tag = `${slug}/v${version}`;
  const ref = `refs/tags/${tag}`;
  git('check-ref-format', ref);
  if (option === '--dry-run') {
    console.info(`Release tag would be ${tag}.`);
    return;
  }

  if (git('status', '--porcelain')) throw new Error('Release from a clean worktree.');
  if (git('branch', '--show-current') !== 'main') throw new Error('Release from main.');

  const head = git('rev-parse', 'HEAD');
  const remote = git('ls-remote', '--refs', 'origin', 'refs/heads/main', ref);
  const refs = new Map(
    remote
      .split('\n')
      .filter(Boolean)
      .map((line) => line.split('\t').reverse()),
  );
  if (refs.get('refs/heads/main') !== head) throw new Error('Sync main with origin/main first.');
  if (refs.has(ref) || git('tag', '--list', tag)) throw new Error(`Tag already exists: ${tag}.`);

  git('tag', '-a', '-m', `Release ${tag}`, tag, head);
  console.info(`Created annotated tag ${tag}.`);
  if (option === '--push') {
    try {
      git('push', 'origin', `${ref}:${ref}`);
    } catch {
      throw new Error(`The tag remains local. To retry, run git push origin ${ref}.`);
    }
  }
};

try {
  release();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
