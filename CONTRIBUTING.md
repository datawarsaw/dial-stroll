# Contributing

Run `npm run validate` before you open a pull request.

- `src/core` is pure TypeScript with no browser, React or map. New analysis goes there, with a test.
- `src/map` draws. It decides nothing about the data.
- `src/views` holds one file per question the app answers.

## Rules the project keeps

1. **Say what the number is.** Listings are not sales, people or demand. A missing record is not proof of absence.
2. **Keep precision visible.** A city-level point is not a shop on a street, and it never enters a distance count.
3. **Test a score before you show it.** It has to beat a plain count by a margin set in advance. `node scripts/evaluate.ts your-files.geojson` gives the figures to beat.
4. **One outside host.** Only the street tiles come from elsewhere, and only after zooming in. The app must work without them.
5. **Only data that may be shared.** Real shops live in `public/data` and nowhere else, and every source must allow reuse. State the source and the licence in the pull request. No logos, no contact details. Do not copy lists from brand websites or other shop finders. Unit tests use invented brands.

Report a security problem [privately on GitHub](https://github.com/datawarsaw/dial-stroll/security/advisories/new), not in a public issue.
