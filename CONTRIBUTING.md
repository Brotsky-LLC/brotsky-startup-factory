# Contributing

Thanks for your interest. Issues and pull requests are welcome.

## Before you start

- For anything larger than a small fix, open an issue first so we can agree on the approach.
- Security problems go through private reporting, not issues. See [SECURITY.md](SECURITY.md).

## Development setup

```bash
cp .env.example .env
npm install
docker compose up -d db
npm run db:migrate
npm run dev
```

`npm run db:seed:demo` loads the fictional demo company if you want data to look at. `npm run db:reset` empties the database again.

## Ground rules for changes

These are product rules, not style preferences. Pull requests that break them will not be merged.

- **No invented numbers.** Revenue and paying customers come only from a connected billing source. Unknown values render as "—", never as zero. Simulated or sample values carry a visible label.
- **The app makes no model calls** and stores no model keys. AI work happens in the user's own clients through the MCP server.
- **MCP rules live in one place.** UI actions and MCP tools go through the same engine functions, so a rule enforced in one is enforced in both.
- **The audit log is append-only.** Every MCP call, allowed or refused, is recorded.
- **No real credentials, personal data or real company names** in code, fixtures, screenshots or tests. Use the fictional demo company or obviously fake data.

## Checks

Run these before opening a pull request:

```bash
npm run typecheck
npm run lint
npm run build
npm run mcp:smoke   # with the app running
```

If you change the schema, run `npm run db:generate` and commit the migration. If you change the UI, check it in light and dark mode and at phone width.

## Pull requests

- Keep each pull request focused on one change.
- Describe what changed and how you verified it.
- By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
