# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability** ([GitHub private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability)).

Do not open a public issue, pull request or discussion for a security problem.

Include what you found, how to reproduce it, and the impact you expect. We will acknowledge the report, keep you informed while we work on a fix, and credit you in the advisory if you want.

## Supported versions

Only the latest commit on `main` is supported.

## Scope notes

Things that are especially relevant to this project:

- The MCP endpoint (`/api/mcp` and `/api/mcp/t/<token>`): token handling, authorization of tools per run, and the rules that keep revenue and customer fields unwritable.
- The append-only audit log and its database trigger.
- Sign-in: pages, server actions and API routes require a Clerk session.

Running the app without authentication on a public URL (for example through an open tunnel) is a known, documented risk, not a vulnerability.
