import { execFileSync } from 'node:child_process';

// Version of an editor bundle: the commit time of the code it was built
// from, which only grows as new versions are published.
export function appVersion() {
  const git = (...args) =>
    execFileSync('git', args, { encoding: 'utf8' }).trim();
  return {
    version: Number(git('log', '-1', '--format=%ct')),
    commit: git('rev-parse', 'HEAD'),
  };
}
