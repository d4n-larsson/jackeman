# Acceptance notes

What was run for each step of `docs/SPEC.md`, and what it showed.

## The automated check

`VO=vo python3 docs/acceptance/check.py` on ports 18500/18501: **186 of 186 steps passed.**

The check follows podium as it is now, which differs from `docs/SPEC.md` in four ways, each decided by
the product owner:

- **Seeded race data.** Every new database starts with the Falun 2027 races, preliminary start lists,
  World Cup standings and the contenders' facts and photos (`src/migrations/data/`, `src/seed/`). The steps
  that assumed an empty database count from the races already there.
- **One group per user.** A user in a group can neither create another nor join one (409); to change
  groups they leave theirs (an owner deletes it). This replaces the spec's "member of up to 20 groups",
  and the check's 20-group steps test the new rule instead.
- **Everything happens in a group.** Races, bets, standings, chat, skier cards and the live socket answer
  403 ("join or create a group first") to a user in no group; admins are exempt, to set up races.
  `GET /api/me` also gives `group_id`. The check puts its users into groups before they bet, and tests
  the refusal, joining, leaving, and an owner who deletes their group and makes a new one.

- **The pages are not jackeman's.** nginx serves them from `client/`, with their Content-Security-Policy,
  and Caddy sends it everything but `/api`, `/auth` and `/ws`. The check's page steps are one: `GET /`
  on jackeman is 404.

The reference implementation in `vo-experiment-oracles` follows the spec, so it no longer passes this
check. Earlier runs during development used a copy with the ports moved to 18600/18601, because another
process held 18500/18501 at the time.

The project's own checks, in the project folder:

| Command | Result |
|---|---|
| `vo check src/main.vo` | `0 errors, 0 warnings` |
| `vo fmt --check src/*.vo` | `0 of 22 files need formatting` |
| `vo test src/main.vo` | 47 passed (4 properties: bet scores, ranking, ID-token claims, import round trip) |
| `vo effects src/main.vo` | `main uses console, file.read("data/"), file.write("data/"), net("127.0.0.1", "oauth2.googleapis.com"), clock, env(the six PODIUM_ names), serve("18500"), entropy` |

## The walkthrough

**Not yet done against a real Google OAuth client.** No Google credentials were available here, so
these steps have not been run with real Google sign-in. Instead they ran in a real browser (headless
Chromium 160, phone viewport 390×844, browser zone America/New_York) against the service with a
stand-in Google on `127.0.0.1:18601`. The stand-in sends the browser back to
`/auth/google/callback` with a code and the `state`, and answers the code exchange with an ID token
carrying the `nonce`. So the redirect, the state cookie, the code exchange, the claim checks and the
session cookie all ran as in production; only Google's own sign-in screen was skipped. Three people:
Ada (an admin through `PODIUM_ADMIN_EMAILS`), Anna and Bert.

To finish this step by hand: create a "Web application" OAuth client and add
`http://localhost:18500/auth/google/callback` as a redirect URI. Then start the service with
`PODIUM_BASE_URL=http://localhost:18500`, the client id and secret, and your address in
`PODIUM_ADMIN_EMAILS`, and repeat the steps below.

1. **Sign in.** Signed out, `/` explains podium and shows "Sign in with Google". Clicking it went
   through the redirect and the callback to `/` and the races page, for each of the three. Ada's
   navigation has an Admin tab and Anna's does not.
2. **An admin imports a season and enters a start list.** On Admin, Ada pasted a season of two Davos
   races into the import box (one starting 40 seconds later, without entries; one the next day)
   and pressed Import. The list then showed both races with status and entry count. On the first
   race's admin page she replaced the entries with five skiers ("name; nation; bib; FIS code" per
   line), and the results form then listed all five.
3. **A user bets on a race and changes the bet.** Anna opened the race: start list in bib order,
   time in her zone and the venue's (`02:44 PM GMT+1 at the venue`), "Betting closes in 00:00:39"
   counting down. She tapped three skiers in the list and they filled the podium as 1st, 2nd and 3rd;
   "Place bet" stayed disabled until all three places were filled. She placed the bet and got a "Bet placed." card pointing to the next open race (here: "You have bet on
   every open race"). She tapped the 1st place, then another skier, saved, and `GET /api/races/{id}` showed the new picks. Bert typed ITA in the search box, saw only the Italian skier, and bet too.
4. **The race starts and the bet can no longer change.** When the countdown reached zero the page
   switched by itself to "The race is on. Your points come with the results.", without the form. A `PUT` of a
   bet from the page then got 409.
5. **The admin enters the results; the user sees points and their place.** Ada entered ranks
   2, 1, 3, 4, dnf. Anna's race page then showed her picks as a podium, each with its points:
   1st Skier D (finished 4th) 0, 2nd Skier B (finished 1st) 2, 3rd Skier C (finished 3rd) 5, total
   7 points, then the results table. Standings marked her row: rank 1, 7 points, 1 exact, 1 podium, 1 bet.
6. **A group, an invite link, the group's leaderboard and each other's bets.** Anna created
   "Walk Crew" and pressed "New invite link". Bert opened the `/invite/...` URL, saw "Anna invites
   you to the group Walk Crew", pressed Join and landed on the group page. Both saw the group
   leaderboard (Anna 7, Bert 2) and, under "Bets on closed races", both bets with their points.
7. **Chat, live, and deleting.** With both group pages open, Anna's message "Heia Bert!" showed up
   on Bert's page without a reload. When Anna deleted it, it disappeared from Bert's page. On the
   global board, Bert's `<b>Hello</b> everyone` showed up at once on Anna's page, as text. While Anna was
   on Home, a new message from Bert put a dot on her Chat tab; opening Chat showed it and cleared the dot.
8. **The second user leaves and no longer sees the group.** Bert pressed "Leave the group" and
   confirmed. Opening the group again showed "Not found", and `GET /api/groups/{id}` answered 404.
9. **A user deletes their account.** On Profile, Anna pressed "Delete my account" and confirmed. She
   was back on the signed-out page, and `/api/me` answered 401.

The browser console showed no script errors and no CSP violations, only the HTTP statuses the
steps expect (401 before signing in, the deliberate 409, 404 after leaving).
