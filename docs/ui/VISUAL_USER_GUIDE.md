# User guide

See the [UX-7B review and gallery](../ux7b/README.md) and [UX-7A inventory](../ux7a/README.md). The standalone route is `/guide`. The browser fragment identifies the article, for example `/guide#pick`. Keep existing fragments stable when editing a title. Add a redirect in `src/guide/search.ts` before retiring a fragment.

## Editing an article

1. Open the appropriate collection in [src/guide](../../src/guide). Give the article a unique lowercase ID, short navigation label, question, direct answer, search terms and related IDs. The renderer accepts **bold** and inline keyboard labels. It never evaluates HTML from the article.
2. Add steps for actions, sections for explanations and details for optional technical depth. Keep dialog names, button labels and capitalization aligned with the live component.
3. For an illustration, add its description to `illustrations` in `model.ts` and supply a WebP with the same stem in `public/guide`. Use a fictional setup. Check the frame for account identifiers, invitations and private pools. Review small screens and the enlarged view.
4. Run `npm test -- tests/guide.test.ts` and the browser checks in `tests/browser/user-guide.spec.ts` and `tests/browser/accounts-auth.spec.ts`. Review the curated links in `UserGuide.tsx` when editing titles. Both `/guide` and `/guide#overview` show these links.

## Review captures

With a local development server running, run `node scripts/capture-guide.mjs`. The optional first argument sets the output directory. The default is `test-results/guide`. Set `GUIDE_ORIGIN` for another server and `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` for a system Chromium installation. The script captures the rendered guide and practice session. Publishing approved media and replacing the recorded lesson remain separate editorial steps.

Keep the guide entry independent of App and authentication. Verify any new practice controls with an existing account and room marker in storage. Only use the synthetic dataset and in-memory actions.

## Video articles

In [videos.ts](../../src/guide/videos.ts), define the example title, accessible description, duration in seconds and timestamped instructions. Set the article’s `video` to the media ID. Its WebP poster, silent VP9 WebM and H.264 MP4 share that basename. The first step covers the intro until the second cue. Additional stills appear below the example in a disclosure. The flag `practice` links to the single isolated portrait exercise. Keep instructions useful with media disabled.

See [capture and encoding notes](../ux7b/README.md#regeneration) for the five new clips. Check that Overview loads no guide assets and that opening an article requests no video bytes before interaction. Browser controls support pause, seeking and fullscreen. The numbered captions describe individual gestures. An article step can span several gestures.
