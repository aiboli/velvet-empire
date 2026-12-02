# Guidance for Claude

## Testing

- **Don't write test cases or test files.** No new `tools/test-*.ts` (or any other test file), no new
  checks added to existing tests, and no new `test:*` scripts in `package.json`.
- Check a change by type-checking and building (`npm run build`) and by running the game
  (`npm run dev`) and looking at it instead.
- The existing test scripts (`npm run test:home`, `test:rides`, `test:music`, `stress:rides`) can still
  be run to make sure nothing broke.
