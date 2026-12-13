# CLAUDE.md

@AGENTS.md

## Claude-specific working notes

- Work proceeds in **numbered build steps** (see the build plan in
  `docs/RELEASE_CHECKLIST.md`). Finish one step, verify it, summarize it, and
  wait for the user's confirmation before starting the next.
- Commit each verified step as its own commit. Keep commits focused.
- When something can't be verified (missing API keys, unreachable endpoints,
  paid resources), finish the implementation and the test harness, then state
  plainly what was not executed. Never imply it was.
- Prefer editing existing files over creating new ones. Don't add placeholder
  files or empty directories for future steps.
- For any UI change, check it in a browser at desktop (1440), tablet (768), and
  mobile (360) widths before calling it done.
