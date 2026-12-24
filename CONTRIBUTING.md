# Contributing to OutLawZ Radio Studio

Thank you for helping improve **OutLawZ Radio Studio**!

## Local Setup

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` if you want to configure optional server-side Social Publish API tokens locally (never commit `.env*` files).
3. Start the development server:
   ```bash
   npm run dev
   ```
   The app runs on `http://localhost:3000`.

## Before Opening a Pull Request

Run the same checks enforced by GitHub Actions CI and Vercel deployment:

```bash
npm run typecheck
npm run lint
npm run build
```

## Guidelines

- Keep TypeScript types strict and avoid `any`.
- Follow existing Tailwind CSS v4 tokens in `src/styles.css`.
- Store public image assets under `public/assets/outlawz/` and keep filenames lowercase kebab-case.
- Never hardcode API keys, webhook secrets, or OAuth tokens in source files.
- Ensure external URL fetches use the server-side SSRF validation helpers.
