# Contributing

Run `npm run validate` before you open a pull request.

- `src/core` is pure TypeScript with no browser, React or map. New analysis goes there, with a test.
- `src/map` draws. It decides nothing about the data.
- `src/views` holds one file per question the app answers.

## Rules the project keeps

1. **Say what the number is.** Listings are not sales, people or demand. A missing record is not proof of absence.
2. **Keep precision visible.** A city-level point is not a shop on a street, and it never enters a distance count.
3. **Test a score before you show it.** It has to beat a plain count by a margin set in advance. `node scripts/evaluate.ts your-files.geojson` gives the figures to beat.
4. **No requests by default.** Anything that contacts another host is off until the user turns it on, and says which host.
5. **No real brand data.** Do not add store lists, logos or brand names of real companies. Use the generator for examples.

Report a security problem privately to the maintainer, not in a public issue.
