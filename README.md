# RelStatus

A Persian, right-to-left web app for couples to use a shared calendar and private journal. It includes date ideas and a shared space for personal routines. The app uses Next.js, TypeScript, PostgreSQL, and Drizzle.

## Local development

1. Run `npm ci`.
2. Create a local PostgreSQL database and copy `.env.example` to `.env.local`. Set `DATABASE_URL` and generate long random values for `OTP_PEPPER` and `SESSION_SECRET`.
3. Export the same local `DATABASE_URL` in the shell and run `npx drizzle-kit migrate`. Start the app with `npm run dev` and open [localhost:3000](http://localhost:3000).

`npm test` runs the automated test suite. SMS and payment integrations require your own credentials and test accounts.

Source code is under the [MIT license](LICENSE). [Estedad](public/fonts/OFL-Estedad.txt) and [Lalezar](public/fonts/OFL-Lalezar.txt) are distributed under their own SIL Open Font Licenses.
