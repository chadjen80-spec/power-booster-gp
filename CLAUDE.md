# Power Booster GP

@AGENTS.md

Help develop this racing game in Thai unless the user asks for another language.
Start by checking git status and preserve existing edits. Never include .env contents,
tokens or player data in prompts, commits or logs.

## Development

- Run `npm start` from the repository root for the game and backend. The server
  launch profile in .claude/launch.json uses port 3000.
- Run `npm test` after changes. For gameplay changes, also check a race in the
  browser with keyboard and touch controls when available.
- For UI changes start with index.html and css/style.css. For racing logic inspect
  js/game.js, js/rules.js and js/track.js. Check js/touch.js for mobile input.
- For multiplayer compare js/net.js with server.js and raceguard.js.
- For track generation read docs/AI.md and trackai.js. Keep Anthropic credentials
  on the server. Claude Code login is separate from the game's API access.
- Check sw.js for cached assets when shipping client changes. For character
  models read docs/BLENDER.md before changing exports.

Summarize changed files, checks run and any untested behavior in the handoff.
