# Supabase handoff — lobby draft modes

> **Instruction d’intervention historique du lot 029, pas une demande à rejouer.**
> Pour la reprise actuelle et la vérification des migrations déjà appliquées, lire
> [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).

Repository: NicoHelemon/lol_drafter
Branch: feat/library-grid-lobby-modes
Project: zsmpdkjfjqgtjinzoexv

The UI, domain logic and migration are prepared on this branch. Do not merge
or deploy: the original chat will finish those steps after this intervention.

1. Verify the environment's SUPABASE_ACCESS_TOKEN can access this project.
   Never print the token or API keys.
2. Fetch this branch. Apply **only**
   `supabase/migrations/202612160029_lobby_draft_modes.sql`, after checking
   whether `public.set_lobby_mode(uuid,integer,text)` already exists. If it
   exists, compare the deployed functions with this file before doing anything.
   Migration 028 (scouting library) is already applied; do not reapply it.
3. Verify the five function definitions, retained trigger bindings and grants.
   The new RPC must be executable by authenticated participants and enforce
   membership, hosting, lobby phase and optimistic room version itself.
4. Where possible, perform a disposable transactional functional check and
   roll it back: select each lobby mode, reject a guest's change, reject mode
   switches during a live draft, return to lobby preserving both sides' pools
   and profile bindings, and reject screenshot imports outside Open mode.
5. Report the result, any errors and any code changes needed. Do not change
   frontend code, push main, deploy Netlify, or touch user accounts/rooms.

The migration is transactional and uses existing tables. It updates
`guard_guided_draft`, `control_draft`, `guard_room_lineups`, and
`import_draft_screenshot`, and adds `set_lobby_mode`. It does not remove data.
The internal Open preset uses draftMode=tournament plus openDraft=true; both
properties are locked during a draft. Return to lobby clears choices/history,
keeps the selected preset, and retains all preparation for both teams.

The original chat will check the resulting deployed revision, merge main and
verify Netlify after this database step. Until then production stays unchanged.
