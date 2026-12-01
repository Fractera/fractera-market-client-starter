# Anti-patterns

Dead ends this element has already paid for. One entry per measured failure, newest on top: the symptom, the cause, the cure — and in
the cure, the sign that warns before the same failure comes again. An entry is written after a failure was measured, never as a
precaution: the template hands every new element this table empty.

| Symptom | Cause | Cure |
|---|---|---|
- 2026-11-27 · A door's shape learned by probing a purchase door made a real order (ord-be889…). Ask the core for a paying or ordering door's contract before calling it with valid input.
- 2026-11-27 · `npm run eyes --click` on a button whose request takes time proves nothing: the window closes before the fetch. Send the button's exact request to its door, and use eyes only to see the result.
- 2026-11-28 · A guest answer added in a door's handler never ran: `proxy.ts` cuts `/api/*` with 401 before the handler, and localhost hides it (the owner at the machine passes). A door a guest reads is named in `PUBLIC_API_PREFIXES`, and checked on the public address.
- 2026-12-01 · Files written by shell heredocs (`cat > f <<EOF`, `python3 - <<EOF`): the core's boundary guard reads a relative import in the text (`../_libs/market`) as a path outside this folder and stops the call for the core's permission. Write and edit files with the Write and Edit tools.
- 2026-12-01 · K10's commit 2e4cebf did not build: `steps-done/10.md` was edited after the last prebuild, its words guard failed on the Mac's deploy and on aifa.dev's 1.3.8 update. Run the whole prebuild after the last documents' edit, read RC=0, then commit; the guard also reads the verb «blocks» as the old word — write «refuses» or «stops».
