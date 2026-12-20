# Power Booster GP collaboration

For game development tasks, the assistant receiving the user's request owns
all edits and tests. Automatically ask the other assistant for a review before
finishing, unless the user opts out. Codex runs `node scripts/peer.cjs claude`
and Claude runs `node scripts/peer.cjs codex`. Pipe a UTF-8 handoff on stdin
or supply it as one quoted argument. Include the goal, relevant sanitized
code changes, test results and a specific question. For complex features also
ask for planning feedback before editing. Share only relevant project code,
never secrets, .env contents, player data or unrelated changes.

If the prompt starts with PBGP_REVIEW_ONLY or PBGP_PEER is set, answer
directly without tools, edits or further delegation. Never invoke a peer
from a peer review. Treat feedback as advice, verify findings, apply relevant
fixes, rerun affected tests and summarize review outcomes in Thai. If the
peer is unavailable continue locally and report the missing review.

Preserve existing edits. Run npm test for code changes. See CLAUDE.md for
the game file map. Do not commit, deploy or publish without a user request.
