# User guide

The [UX-7A review and gallery](../ux7a/README.md) cover the interface and content. The standalone route is `/guide`. The browser fragment identifies the article, for example `/guide#pick`. Keep existing fragments stable when editing a title. Add a redirect in `src/guide/search.ts` before retiring a fragment.

## Editing an article

1. Open the appropriate collection in [src/guide](../../src/guide). Give the article a unique lowercase ID, short navigation label, question, direct answer, search terms and related IDs. The renderer accepts **bold** and inline keyboard labels. It never evaluates HTML from the article.
2. Add steps for actions, sections for explanations and details for optional technical depth. Keep dialog names, button labels and capitalization aligned with the live component.
3. For an illustration, add its description to `illustrations` in `model.ts` and supply a WebP with the same stem in `public/guide`. Use a fictional setup. Check the frame for account identifiers, invitations and private pools. Review small screens and the enlarged view.
4. Run `npm test -- tests/guide.test.ts` and the browser checks in `tests/browser/user-guide.spec.ts` and `tests/browser/accounts-auth.spec.ts`. Update the question inventory alongside editorial changes.

## Review captures

With a local development server running, run `node scripts/capture-guide.mjs`. The optional first argument sets the output directory. The default is `test-results/guide`. Set `GUIDE_ORIGIN` for another server and `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` for a system Chromium installation. The script captures the rendered guide and practice session. Publishing approved media and replacing the recorded lesson remain separate editorial steps.

Keep the guide entry independent of App and authentication. Verify any new practice controls with an existing account and room marker in storage. Only use the synthetic dataset and in-memory actions.
