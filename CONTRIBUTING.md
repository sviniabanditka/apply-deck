# Contributing to ApplyDeck

Thanks for your interest in improving ApplyDeck.

## Getting started

1. Fork the repository and create a branch from `main`.
2. Install dependencies: `npm install`.
3. Copy `.env.example` to `.env` and set `DATABASE_URL`, `ENCRYPTION_KEY` and optionally provider keys.
4. Generate the Prisma client and prepare the database:
   ```sh
   npx prisma generate
   npx prisma migrate dev
   ```
5. Start the dev server: `npm run dev` (http://localhost:3737).

## Before opening a PR

- Keep changes focused; one feature or fix per PR.
- Run the checks:
  ```sh
  npx tsc --noEmit
  npm run lint
  npm test
  ```
- Add or update tests for behavior changes. Unit tests live in `__tests__/`; end-to-end tests live in `e2e/`.
- Update the README if you change configuration, features or setup steps.
- Never commit `.env`, database files, API keys or personal data.

## Code style

- TypeScript strict mode; prefer shared helpers and existing patterns.
- Use server actions for database mutations and keep ownership checks scoped to the authenticated user.
- Agent tools must take user/record ids from server context, never from model-generated arguments.
- Follow the existing component and naming conventions in `src/`.

## Reporting bugs / requesting features

Open an issue with a clear description, reproduction steps and environment details (OS, Node version, provider/model). For security issues, please report privately rather than opening a public issue.

## License

By contributing, you agree that your contributions are licensed under the MIT License.
