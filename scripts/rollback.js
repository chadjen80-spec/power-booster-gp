// Puts the live site back to an earlier version of the code (docs/ROLLBACK.md): npm run rollback -- COMMIT --yes
// Makes a new commit on top of main with exactly that version's files and pushes it, so history is kept, Render
// deploys it and a fresh APK is built. Your working folder and branch are not touched. Without --yes: only a preview.
const { execFileSync } = require('child_process');
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const ok = (...a) => { try { git(...a); return true; } catch (e) { return false; } };

// Older code than this drops what it doesn't know from a player's save (outfits worn) the next time it writes it.
// Move this forward whenever a release adds something new to player_saves.
const OLDEST = process.env.ROLLBACK_OLDEST || '448bd01';

try {
  const want = process.argv[2], yes = process.argv.includes('--yes');
  git('fetch', '-q', 'origin', 'main');
  const live = git('rev-parse', 'origin/main');
  if (!want || want.startsWith('--')) {
    console.log('Versions on main, newest first (the first one is live):\n' + git('log', '-12', '--format=  %h  %ad  %s', '--date=format:%Y-%m-%d %H:%M', live));
    console.log('\nPreview:  npm run rollback -- COMMIT');
  } else {
    if (!ok('rev-parse', '--verify', '-q', want + '^{commit}')) throw new Error(`no version ${want}`);
    const to = git('rev-parse', want + '^{commit}'), name = git('log', '-1', '--format=%h %s', to);
    if (!ok('merge-base', '--is-ancestor', to, live)) throw new Error(`${name} was never on main`);
    if (!ok('merge-base', '--is-ancestor', OLDEST, to)) throw new Error(`${name} is too old: that code would erase outfits from players' saves. The oldest safe version is ${git('log', '-1', '--format=%h %s', OLDEST)}`);
    const tree = git('rev-parse', to + '^{tree}');
    if (tree === git('rev-parse', live + '^{tree}')) throw new Error('that version is already live');
    console.log(`Live now:   ${git('log', '-1', '--format=%h %s', live)}\nBack to:    ${name}\nUndone:\n${git('log', '--format=  %h %s', `${to}..${live}`)}\n\n${git('diff', '--shortstat', live, to)}`);
    if (!yes) console.log('\nNothing changed. Add --yes to put it live (online races in progress are cut off).');
    else {
      const made = git('commit-tree', tree, '-p', live, '-m', `Roll back to ${name}`);
      git('push', 'origin', `${made}:refs/heads/main`);   // refused if someone pushed meanwhile
      console.log(`\nPushed ${made.slice(0, 7)}. Render puts it live in about 2 minutes: check the game, then /metrics.\nBefore the next change here: git pull origin main`);
    }
  }
} catch (e) { console.error('Rollback stopped: ' + (e.stderr || e.message).toString().trim()); process.exitCode = 1; }
