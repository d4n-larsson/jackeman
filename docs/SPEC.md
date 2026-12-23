# jackeman: World Cup cross-country betting for glory, written in vo

You are building `jackeman` in the vo programming language. Read the language reference first
(`vo reference`), and the standard library documentation as you need it (`vo doc std.web`,
`vo doc std.security`, `vo doc std.websocket`, ...). Everything you need is in this file.

`jackeman` is a web service where people bet on the top three of each FIS Cross-Country World Cup race.
There is no money: the prize is a place on a leaderboard. People sign in with their Google account, see
the upcoming races and who starts in them, and pick first, second and third before the start. When the
results are in, every bet is scored. There is one global leaderboard, and any user can create one group of
their own, invite people to it and compete on a leaderboard only the group sees, and join other people's
groups. There is a chat for
everyone and a private one in each group.

The service serves both the JSON API described here and the web pages people use. Race data (races,
start lists, results) is entered by admins; there is no feed to read it from.

## Running it

```text
vo run src/main.vo -- serve
```

The entry file is `src/main.vo`; split the program into as many files as you like next to it (or in
subdirectories of `src/`). Run it from the project folder. It serves HTTP on `127.0.0.1:18500` and keeps
all its state in an SQLite database under `data/` (create the file when it is missing). In production a
reverse proxy in front of it terminates TLS for the public origin; the service itself speaks plain HTTP.
Any other command, or none, prints a usage text containing `usage:` to stderr with exit status 2.

Settings come from the environment:

| Variable | Meaning | Default |
|---|---|---|
| `JACKEMAN_BASE_URL` | the public origin people use, such as `https://jackeman.example`, with no path; Google redirects back to `JACKEMAN_BASE_URL/auth/google/callback` | required |
| `JACKEMAN_GOOGLE_CLIENT_ID` | the OAuth client id from Google Cloud | required |
| `JACKEMAN_GOOGLE_CLIENT_SECRET` | its secret | required |
| `JACKEMAN_ADMIN_EMAILS` | comma-separated Google addresses whose users are admins | empty: nobody is |
| `JACKEMAN_GOOGLE_AUTH_URL` | where the browser is sent to sign in | `https://accounts.google.com/o/oauth2/v2/auth` |
| `JACKEMAN_GOOGLE_TOKEN_URL` | where the service exchanges a code for tokens | `https://oauth2.googleapis.com/token` |
| `JACKEMAN_CONTACT` | who runs the service and how to reach them, shown on the privacy page | empty: the page says to ask whoever runs the site |

The two Google URLs exist so tests can run a fake identity provider on `127.0.0.1`. A required setting that is
missing or empty is `error: JACKEMAN_...: not set` on stderr, exit status 1. A base URL that is not
`http://` or `https://`, has a path, or ends in `/` is `error: JACKEMAN_BASE_URL: must be an origin`.

On SIGTERM it stops within 10 seconds with exit status 0: requests it has read are answered, and the chat
connections are closed.

### The grant

`main` may use only: `console`; `log`; `clock`; `entropy`; `file.read`, `file.write` and `file.delete`
scoped to `data/`; `net` scoped to `oauth2.googleapis.com` and `127.0.0.1`; `env` scoped to the six
variable names above; `serve` scoped to `18500`. No unscoped file, network, env or serve effect.
`vo.effects` must be up to date (`vo effects --update src/main.vo`).

## Signing in with Google

OpenID Connect's authorization code flow, with the service as a confidential client:

1. `GET /auth/google` answers 302 to `JACKEMAN_GOOGLE_AUTH_URL` with `client_id`, `redirect_uri`
   (`JACKEMAN_BASE_URL/auth/google/callback`), `response_type=code`, `scope=openid email profile`, and a
   fresh random `state` and `nonce` (at least 128 bits each). It sets a short-lived (10 minutes),
   HttpOnly, Secure, SameSite=Lax cookie that lets the callback check both.
2. `GET /auth/google/callback?code=...&state=...` checks that `state` is the one in that cookie (else
   400), then POSTs `grant_type=authorization_code`, `code`, `redirect_uri`, `client_id` and
   `client_secret` as a form to `JACKEMAN_GOOGLE_TOKEN_URL`. A failed or non-200 exchange is 502.
3. From the token response it takes `id_token` and reads its claims (the middle part, base64url JSON).
   It received the token directly from the token endpoint over TLS, so OpenID Connect Core 3.1.3.7
   lets it skip the signature; it must still check that `iss` is `https://accounts.google.com` or
   `accounts.google.com`, that `aud` is the client id, that `exp` is in the future, that `nonce` is the
   one it sent, and that `email_verified` is true. Any failed check is 403.
4. The user is found by `sub` (Google's stable id), or created with `email` and `name`. A new user's
   nickname is the first word of `name`, made unique with a number when taken (`Anna`, `Anna 2`).
5. It starts a session with std.security's `start_session`: a random token (at least 128 bits) in the
   cookie `__Host-session` (HttpOnly, Secure, SameSite=Lax, Path=/; `session`, without Secure, when
   `JACKEMAN_BASE_URL` is plain `http://`), valid 30 days, stored as a hash, never in the clear. Then 303
   to `/`.

## Signing in with a username

Someone without a Google account can make an account with a username and a password, but only through a
group's invite link, so nobody can make one without being invited:

- `POST /auth/sign-up` `{code, username, password}`: the invite must be valid (else 404); the username is 3
  to 32 letters, digits, `-`, `_` and full stops, kept in lower case and unique (409 when taken); the
  password is 8 to 200 characters (else 400). It makes the user (nickname from the username as typed, made
  unique as above; no email address and no name from Google) and joins the invite's group in one
  transaction (the group's limits apply: 409), stores only the password's hash (std.crypto's
  `hash_password`), and starts a session as step 5 above.
- `POST /auth/sign-in` `{username, password}`: the username in any case. A wrong username and a wrong
  password are the same 401 after the same work (std.security's `password_user`). Each failure is noted with
  the username; after 10 failures for a username within 15 minutes, every try for it is 429 until the oldest
  is 15 minutes old. A success clears the username's failures; failures older than 15 minutes are deleted at
  every sign-in and by the background job.
- `PUT /api/me/password` `{current, password}`: the user's own new password, when `current` is right (else
  403); 409 for an account that signs in with Google. 204.
- `POST /api/admin/users/{id}/password` (admins): a new random temporary password for an account with a
  username (409 for Google's), which ends its sessions and clears its failures: 200 `{password}`, shown once
  for the admin to pass on. There is no email, so this is how a forgotten password is reset.

`POST /auth/sign-out` ends the session (204, and the cookie is cleared). A session of a deleted or
disabled user is no session.

Every API request below needs a session (else 401) unless it says otherwise. Every request that changes
something (POST, PUT, PATCH, DELETE) must also come from the same origin as `JACKEMAN_BASE_URL` (the
`Origin` or `Sec-Fetch-Site` header, as std.security's `same_origin` decides with `JACKEMAN_BASE_URL` as
the origin setting: a request that sends neither is refused), else 403, before anything else. Admin routes
are 403 for users who are not admins. A request body is at most 64 KiB (4 MiB for the season import, 16 MB
for a photo upload), else 413 before it is read as JSON. A photo's source link is empty or an `http://` or
`https://` address (else 400), as it becomes a link on the skier's card.

## The data

- **Season**: a World Cup season, named like `2026-27`. Leaderboards are per season; the current season
  is the one with the next upcoming race, or the latest when none is upcoming.
- **Race**: a season, a name (`Davos, 10 km Free`), a venue and its country code (`SUI`), a time zone
  (`Europe/Zurich`), the start time (stored as UTC milliseconds), the gender (`men`, `women`), the format
  (`sprint`, `distance`, `mass_start`, `pursuit`, `skiathlon`, `relay`, `team_sprint`), the technique
  (`classic`, `free`, `both`) and a status: `scheduled`, `finished` or `cancelled`. A scheduled race whose
  start time has passed is `running` in every answer.
- **Entry**: who starts in a race: a name and a nation code, and a bib when it is known. In relays and
  team sprints an entry is a team (`Norway I`). An entry belongs to one race; the same skier in another
  race is another entry (the import below may give a FIS code to tie them together for display).
- **Result**: for a finished race, each entry's rank (an integer from 1), or `dnf`, `dns` or `dsq`. Two
  entries may share a rank (a photo finish), and then the next rank is skipped.
- **Bet**: a user's three picks for a race: the entries for first, second and third, all different; and,
  in a race that asks it, optionally the best Swede: one of the race's Swedish entries.
- **Championship answers**: a user's answers to a season's three championship questions, each optional.
- **Group**: a name, an owner, members (the owner is one), invites and a chat.
- **Message**: a board (the global board or a group's), the author, up to 500 characters of plain text
  and the time.

## Bets and scores

A user has at most one bet per race. Betting is open while the race is scheduled, its start time is in
the future, and it has at least 3 entries; it closes at the start time by the server's clock, to the
millisecond. A bet can be placed, changed and withdrawn until then.

When a race is finished, each pick of a bet scores:

- **5 points** when the picked entry's rank is exactly the place it was picked for;
- **2 points** when the picked entry's rank is 1, 2 or 3 but not the place it was picked for;
- **0 points** otherwise (rank above 3, `dnf`, `dns`, `dsq`, or an entry no longer in the race).

A bet scores the sum of its picks, at most 15, plus its bonuses: the perfect podium, upsets and the best
Swede.

**The perfect podium.** A bet whose three picks are all exact scores **5 points** more (20 in all).

**Upsets.** In an individual race with World Cup standings of its kind (sprint or distance) imported, an
entry outside the top 15 of those standings, or not in them, is a longshot. Each pick of a longshot whose
rank is 1, 2 or 3 scores **3 points** more, whatever the place it was picked for. The current standings
count: a later import of the standings changes the upsets of races already scored. Until the season's first
race starts, the live World Cup standings (below) replace the imported ones every half hour, matched to
FIS codes through the results pages; from that start on they stay as they were, so no bonus changes after
its race. Relays and team sprints have no longshots.

**The best Swede.** An individual race (not a relay or team sprint) with at least two entries of nation
`SWE` asks which of them finishes best. The pick is optional and part of the bet (placed, changed and
closed with it). It scores **3 points** when the picked entry's rank is the best rank among the race's
Swedes (a shared best counts), and 0 otherwise or when no Swede is ranked.

**The championship questions.** Once a season, each user may answer three questions, each optional:

- who wins the most individual golds (a skier of the season's individual races, by FIS code): **10
  points** when they are among those with the most (a shared most counts);
- how many medals Sweden takes (every race, relays included; a medal is a rank of 1 to 3): **10 points**
  exactly right, **5 points** one off;
- which nation tops the medal table (by golds, then silvers, then bronzes): **10 points** when it is
  among the nations on top (a shared top counts).

The answers can be changed until the season's first race that is not cancelled starts, and are scored
once every race of the season is finished or cancelled (and one at least is finished).

A cancelled race scores nothing, and its bets count as not
placed. When an admin changes a result, every bet of that race is scored again.

Admins may replace a race's entries before the start (a preliminary list first, the official start list
later). An entry that is still there keeps its id, so bets on it stand: the same FIS code, or without one
on either side, the same name and nation. A bet that picks an entry that is no longer there stays as it
is, and the race page tells its user so while they can still change it.

## Leaderboards

A leaderboard ranks users by points in a season, then by exact picks (5-point picks), then by podium
picks (2-point picks). Points include the perfect podiums, upsets, best Swedes and the championship
questions, which each row also counts as its bonus. Users equal on all three share a rank, and the next rank is skipped. Ties are
listed by nickname. Users without a scored bet or championship points in the season are not on it.

The global leaderboard has every user. A group's leaderboard has its members, with points from every race
of the season (not only those after they joined), and only members can see it.

## Groups

Any user can create a group; a user owns at most one at a time (a second is 409). A user may be a member
of up to 20 groups, and a group has up to 100 members. Group names are 3 to 40 characters, unique among
groups (case-insensitive).

The owner invites people with invite links: `POST /api/groups/{id}/invites` makes a code (at least 128
random bits) valid for 7 days and for any number of people; the owner can revoke it. Anyone signed in who
opens `/invite/{code}` sees the group's name and owner and can join. The owner can rename the group,
remove members and delete the group (with its chat). Removing a member revokes all the group's invites, so
the removed member's link no longer brings them back; the owner makes a new one for the others. A member
can leave. An owner who wants to leave deletes the group instead.

To anyone who is not a member, a group does not exist: every group route answers 404, not 403.

## Chat

There are two kinds of boards: the global board, which every user can read and write, and one board per
group, for its members only.

- A message is 1 to 500 characters of plain text after trimming. The pages show it as text, never as
  HTML.
- A user may post at most 10 messages a minute across all boards, and change at most 30 reactions a minute
  (giving and taking back both count; 429 beyond).
- The author can delete their message. In a group, the owner can delete any message. Admins can delete any
  message anywhere. A deleted message disappears for everyone. Deleting a message the user can read but may
  not delete is 403; one they cannot read (another group's) is 404.
- Messages are kept. The pages show the newest 50 and load older ones on request.

New and deleted messages reach every open page of the board's readers at once, over a WebSocket at
`GET /ws`, signed in by the session cookie (401 without one). Its `Origin` header must be exactly
`JACKEMAN_BASE_URL` (403 otherwise: `same_origin` lets every GET through, and a page on another site could
otherwise open the socket with the user's cookie). The socket receives the events of the global
board and of every group the user is a member of, and stops receiving a group's when the user leaves it or
is removed. A user holds at most 5 sockets at a time (429 beyond), so nobody can take all the server holds.

## API

JSON in and out. Errors use the problem format (`application/problem+json`, with `status` and `detail`).
A body that is not the JSON a route expects is 400. Ids are integers; an id that does not exist is 404.
Times are UTC milliseconds since 1970 (`start_ms`). Where a route takes `?season=`, leaving it out means
the current season. `my_bet` and `my_points` are null when there is no bet or no score yet.

| Route | Answer |
|---|---|
| `GET /api/me` | `{id, nickname, email, admin, group_id, login}`: `login` is the username of an account that signs in with a password and null for one that signs in with Google; a username account's `email` is empty |
| `PATCH /api/me` `{nickname}` | 2 to 24 characters, letters, digits, spaces, `-` and `_`, unique (case-insensitive; 409 when taken) |
| `DELETE /api/me` | deletes the account: bets, memberships and sessions are removed, the group they own is deleted, and their messages stay with the author shown as `deleted user`. 204 |
| `GET /api/races?season=2026-27` | the season's races in start order, each with `{id, name, venue, country, zone, start_ms, gender, format, technique, status, entries, my_bet, my_points}` (`entries`: the count; `my_bet`: `{first, second, third, swede}`, entry ids, `swede` null when not picked) |
| `GET /api/races/{id}` | the race as in the list, with `entries` the list of `{id, name, nation, bib}` instead of the count, `swedes` the entry ids the best-Swede question is about (`[]` when the race does not ask it), `longshots` the entry ids a podium pick of earns the upset bonus (`[]` without them), and `results` (`[{entry_id, rank}]`, `rank` an integer or `"dnf"`, `"dns"`, `"dsq"`) when finished, else null |
| `PUT /api/races/{id}/bet` `{first, second, third, swede}` | entry ids of this race, all different, and `swede` (optional) one of the race's `swedes`; 409 when betting is closed; 400 otherwise wrong |
| `DELETE /api/races/{id}/bet` | 204; 409 when betting is closed |
| `GET /api/championship?season=2026-27` | `{closes_ms, open, settled, skiers: [{fis_code, name, nation}], nations, mine: {golds, swe_medals, nation}, outcome: {golds, swe_medals, nations}, my_points}`: the choices, the user's answers (each null when not given), what the finished races say so far, and `my_points` once settled (else null) |
| `GET /api/worldcup?season=2026-27` | `{races: [{race_id, place, title, start, top: [{rank, name, nation, fis_code, time}]}], men: {as_of, rows}, women: {as_of, rows}}`: the FIS World Cup as last read from fis-ski.com, races newest first with their top ten (a team race's top is its teams), and each skier's `overall`, `distance` and `sprint` rank (null when not ranked) and points |
| `GET /api/news` | `[{source, title, url, published_ms}]`: the 8 newest headlines from the news feeds (below) that no admin has hidden, newest first |
| `GET /api/logo?season=2026-27` | the season's event logo as `image/svg+xml`, without a session; 404 when it has none |
| `PUT /api/championship?season=2026-27` `{golds, swe_medals, nation}` | the user's answers, each null or one of the choices (`swe_medals` 0 to 3 a race); 409 once the first race has started; answers as the GET |
| `GET /api/leaderboard?season=2026-27` | `{rows: [{rank, user_id, nickname, points, exact, podium, bonus, bets}], me}`: the first 100 rows, and `me` as a row (null when not on the board) |
| `GET /api/groups` | the user's groups `{id, name, owner, members, my_role, my_rank}`; `my_rank` the user's rank in the group's leaderboard of the current season |
| `POST /api/groups` `{name, description}` | 201 with the group; 409 when the user already owns one or the name is taken. `description` is optional: the group's own text (a welcome, its rules), up to 500 characters after trimming (else 400), plain text |
| `GET /api/groups/{id}` | `{id, name, description, owner, members: [{user_id, nickname, joined_ms}]}` |
| `PATCH /api/groups/{id}` `{name, description}` | owner only; either or both: what is left out stays |
| `DELETE /api/groups/{id}` | owner only; 204 |
| `GET /api/groups/{id}/leaderboard?season=...` | as the global one, every member a row |
| `GET /api/races/{id}/bets` | the bets on that race of everyone in the user's groups (the user too), each once, once betting on it has closed (409 before): before the start nobody sees another's picks. `[{user_id, nickname, first, second, third, swede, points}]`, `points` null until scored |
| `POST /api/groups/{id}/invites` | owner only; 201 `{code, url, expires_ms}` |
| `GET /api/groups/{id}/invites` | owner only; the invites that are still valid |
| `DELETE /api/invites/{code}` | owner only; 204 |
| `GET /api/invites/{code}` | `{group: {id, name, description, owner}, expires_ms}`; 404 when unknown, revoked or expired |
| `POST /api/invites/{code}/accept` | joins; 409 when already a member or a limit is reached |
| `DELETE /api/groups/{id}/members/{user_id}` | the owner removing a member, or a member leaving (their own id); 204 |
| `GET /api/boards/{board}/messages?before={id}` | `board` is `global` or `group-{id}`; the 50 newest before that message (or the newest), newest first: `{id, board, author: {user_id, nickname}, text, at_ms, reactions: [{emoji, users: [{user_id, nickname}]}]}`, each emoji once in the order it was first given |
| `POST /api/boards/{board}/messages` `{text}` | 201 with the message |
| `DELETE /api/messages/{id}` | 204 |
| `PUT /api/messages/{id}/reactions` `{emoji, on}` | the user's reaction given (`on` true) or taken back, by anyone who can read the board; `emoji` is one of 👍 ❤️ 😂 😮 😢 🔥 🎉 🥇 (else 400), once per user; 200 `{id, reactions}` |
| `GET /api/health` | 200 `{"ok": true}` without a session |
| `GET /api/about` | 200 `{"contact"}` (`JACKEMAN_CONTACT`) without a session, for the privacy page |

WebSocket events are JSON text messages: `{"kind": "message", "message": {...}}` (the message as the
board's list gives it), `{"kind": "deleted", "id": 123, "board": "group-7"}` and `{"kind": "reactions", "id": 123,
"board": "group-7", "reactions": [...]}` (a message's reactions after a change). The server may send other
kinds too; a page ignores what it does not know.

### Admin

| Route | Answer |
|---|---|
| `POST /api/admin/races` | creates a race from an object as in the import below, with `season` added (`key` may be left out); 201 with the race |
| `PATCH /api/admin/races/{id}` | changes them; the start time only before the start (409 once it has passed, even if the race is still marked scheduled) |
| `PUT /api/admin/races/{id}/entries` `[{name, nation, bib, fis_code}]` | replaces the entries (bib and fis_code may be null); only before the start |
| `PUT /api/admin/races/{id}/results` `[{entry_id, rank}]` | `rank` an integer from 1 or `"dnf"`, `"dns"`, `"dsq"`; every entry of the race exactly once (400 otherwise); only after the start (409 before); marks the race finished and scores it; allowed again to correct |
| `GET /api/admin/races/{id}/fis?fis_race_id=` | the race's results as fis-ski.com has them, for the admin to check and save with the PUT above: `{fis_race_id, results: [{entry_id, rank}], missing: [names], not_entered: ["3 NAME (NOR)"]}`. The race's id at FIS is the one given (kept from then on), else the one kept, else found in the season's championship and World Cup calendars: the event at the race's venue, and in it the race on the same day, of the same gender and format (kept). An entry gets its rank by its FIS code, a team (no code) by its nation; a row without a rank counts as `dnf`, `dns` or `dsq` by FIS's heading above it. `missing` are the entries FIS does not list, `not_entered` those in FIS's top ten who are no entry. 404 when no race matches or FIS has no results yet, 502 when FIS fails. Nothing but the id is saved |
| `POST /api/admin/races/{id}/cancel` | cancels it; 204 |
| `POST /api/admin/import` | a season as JSON (below); creates or updates races by `key`, in one transaction (all or nothing; 400 with the first problem); 200 `{"created": N, "updated": N}` |
| `GET /api/admin/stats` | `{season, totals: {users, new_this_week, signed_in_this_week, groups, bets, messages}, users: [{id, nickname, email, login, joined_ms, last_sign_in_ms, groups, bets, messages, points}], groups: [{id, name, owner, created_ms, members, messages}]}`: counts only, never a pick or a message's text; `bets` and `points` are the current season's, `last_sign_in_ms` is when the user's newest session began (null without one) |
| `GET /api/admin/news` | `[{source, title, url, published_ms, hidden}]`: every kept headline, newest first, hidden ones too |
| `PATCH /api/admin/news` `{url, hidden}` | hides a headline from Home or shows it again (404 for a link not kept); a hidden headline stays hidden when its feed gives it again; 204 |

The import format:

```json
{
  "season": "2026-27",
  "races": [
    {
      "key": "2026-11-28-ruka-m-10c",
      "name": "Ruka, 10 km Classic",
      "venue": "Ruka", "country": "FIN", "zone": "Europe/Helsinki",
      "start": "2026-11-28T11:15:00+02:00",
      "gender": "men", "format": "distance", "technique": "classic",
      "entries": [{"name": "Example Skier", "nation": "NOR", "bib": null, "fis_code": "3420000"}]
    }
  ]
}
```

`entries` may be missing (none yet). A race whose betting has closed keeps its entries whatever the import
says. `zone` must be a time zone name std.time knows. An optional `"logo"` is the season's event logo, the
text of an SVG image (at most 256 KB, no script); the header shows the current season's. Falun 2027's comes
with the race data.

## The pages

The service serves the pages itself: HTML, CSS and JavaScript embedded in the binary (`embed`), without
a build step, a framework or anything loaded from another origin. They use the API above and the
WebSocket. They work on a phone first, and on a desktop. In Swedish by default, in English when the user
picks it on their profile (kept in the browser). The English text is the key of its Swedish one in
`static/js/sv.js`, the server's error messages included; `docs/check-sv.py` checks that none is missing.

- **Signed out**: what this is, a "Sign in with Google" button, and a link to the privacy page.
- **Privacy** (`/privacy`, signed in or not): what is stored, the cookies and the browser's storage, who
  sees what, why, how long and how to remove it (including that messages stay after an account is deleted
  and that backups keep data for 14 days), the user's rights and `JACKEMAN_CONTACT`. Linked from the profile.
- **Backups**: once a day a consistent copy of the database (`VACUUM INTO`) goes to `data/backups/`, the
  newest 14 kept; a failure is reported on stderr and retried half an hour later, and the server keeps running.
- **Races** (the start page): upcoming races of the season, the next one first, with the time in the
  browser's own zone and the venue's; for each, whether the user has bet. Filters for men and women.
  Finished races further down, with the user's points.
- **A race**: its entries (bib order when known, else by name), the bet form (three places, each an entry
  not picked for another place), a countdown to the close, and after the race the results and the
  user's points per pick. In a race that asks it, the race's Swedes to pick the best of.
- **Championship questions** (`#/championship`, on the home page while open): the three questions with a
  countdown to the close; after it the user's answers beside what the results say, and the points once
  settled.
- **Leaderboard**: the global one, the user's row marked.
- **World Cup** (`#/worldcup`, linked from Home and Standings): the FIS World Cup of the season for men or
  women: the overall, distance and sprint standings (the top 30, all on request, Swedes marked) and each
  race's top ten, newest first. The server's background job reads them from fis-ski.com every half hour
  (FIS has no open API, so its pages are read): the events with results that are not done, the official
  results of their races once, and both standings. Until the season's first race starts they are also the
  game's standings for the longshots (see Upsets).
- **News** (on the home page): the newest headlines about cross-country skiing from Swedish sites' RSS
  feeds, Längd.se's "Traditionell längdåkning" and SVT Sport's "Längdskidor", each with its site and time
  and opening the article on its site. The server's background job reads the feeds every half hour and
  keeps the 60 newest headlines, only those whose link is on the feed's own site; a feed that fails is
  retried half an hour later and the others still count. Only the headline, its site, time and link are
  kept, nothing else of the article.
- **Friends** (`#/friends/{id}`): the people of one of the user's groups (the groups are the whole app, so
  they have no page of their own), the others one tap away: members, and for the owner the invites,
  member management, rename and delete; a member can leave. Below, joining another group by its invite
  link, and creating one for a user who owns none. The groups' leaderboards, chats and the members' picks
  live on Standings, Chat and each race's page.
- **Chat**: each of the user's groups' boards (`#/chat/{id}`) and the global board (`#/chat/everyone`).
- **Profile**: nickname, sign out, delete the account (asks to confirm).
- **Admin** (admins only; a race's results can be fetched from FIS into the results form, to check and save), in three tabs: the news (`#/admin/news`: every kept headline, those on Home marked, each to hide from Home or show again); users and groups in numbers (`#/admin/stats`: the totals, each user with their email, when they joined and last signed in, their groups, bets, messages and points, and each group with its owner, members and messages); races with their status, editing a race and its entries, entering results,
  cancelling, and an import box for the JSON above.

Pages are answered at `/` (the start page), `/invite/{code}` and any other path the pages use outside
`/api/`, `/auth/` and `/ws`; a path that is no page is 404. Every answer that is a page carries a `Content-Security-Policy` that allows only the service's own origin
for scripts, styles, images, fonts, the manifest and connections (`connect-src` must include the WebSocket),
and no inline script. The app's icon is `/favicon.svg`; `/manifest.webmanifest` and `/icons/` give phones
what they need to put jackeman on the home screen.

## Tests

`vo test src/main.vo` must pass with at least 15 tests, at least 4 of them properties (`prop`). A test's
`uses` clause is its grant; tests use no network (test the routes through `web.handle_request` or
`web.handle_bytes` and an in-memory database, with the token exchange behind a function the tests
replace). At least:

- a property: a bet's score is between 0 and 15; it is 15 exactly when all three picks have their exact
  rank; swapping two picks of a bet with all three on the podium takes 3 points from each of them;
- a property: ranking any set of season totals gives ranks that start at 1, never fall, and are equal
  exactly for users equal on points, exact picks and podium picks;
- a property: an ID token with any one claim wrong (issuer, audience, expiry, nonce, unverified email) is
  refused, and the correct one is accepted;
- a property: the import of a season, exported and imported again, changes nothing;
- the betting close: a bet one millisecond before the start is taken, at the start it is 409;
- a group is 404 for a user who is not a member, on every group route;
- a state-changing request from another origin is 403.

`vo check src/main.vo` must report no errors and no warnings, and `vo fmt --check` must pass for every
file.

## Acceptance

```text
VO=/path/to/vo python3 docs/acceptance/check.py
```

copies the project to a fresh directory with an empty `data/`, plays Google itself (a fake identity
provider on `127.0.0.1:18501`, through the two URL settings), starts `jackeman` there with
`JACKEMAN_BASE_URL=http://127.0.0.1:18500`, and checks the rules above through the API and the WebSocket:
the settings, sign-in and every claim check, sessions, the origin rule, the admin routes and the import,
betting and its close, scoring and corrections, the leaderboards, groups and invites, the chat and its
live events, account deletion, the pages and their CSP, a restart, and SIGTERM. Last it checks the tests,
formatting, warnings and the grant. It is done when every step passes. When the text above leaves a
detail open, `docs/acceptance/check.py` is the answer.

The check cannot play a real browser or a real Google, so also walk through it by hand, against a real
Google OAuth client: sign in; an admin imports a season and enters a start list; a user bets on a race
and changes the bet; the race starts and the bet can no longer change; the admin enters the results and
the user sees their points and their place on the global leaderboard; the user creates a group, invites a
second user by link, and both see the group's leaderboard and each other's bets on the closed race; they
chat in the group and on the global board, and a message appears on the other user's open page without a
reload; deleting it removes it there too; the second user leaves the group and no longer sees it (404); a
user deletes their account.

Write `docs/acceptance.md` as you go: for each step above, what you ran (or clicked) and what you saw.

## Not in scope

Money or anything of value; email; push notifications; reading race data from FIS or anywhere else (the World Cup page aside); news beyond the feeds' headlines;
languages other than Swedish and English; more than one group owned per user; public groups or a group directory;
editing messages; reactions other than the eight; images or links rendered in messages; sign-in other than Google and a username with a password (an account of that kind made without an invite, or with an email address); more
than one `jackeman` process sharing the database; horizontal scaling.

---

## For the person running the experiment (not part of the agent's task)

Give the agent this directory and the instruction "implement docs/SPEC.md". `docs/acceptance/check.py`
is tested against a Python reference implementation kept outside the kit
(`vo-experiment-oracles/podium/`, run through its `fakevo.py`).

To try it against Google: create an OAuth client of type "Web application" in Google Cloud, add
`JACKEMAN_BASE_URL/auth/google/callback` as an authorized redirect URI (`http://localhost:18500/...` works
for local development), and set the three required variables.

Things to record:

- **Time to green**, agent turns and wall time, and where the agent stalled.
- **Sign-in**: vo has no OpenID Connect helper and no RSA, so the agent has to build the flow from
  `http.send`, `bytes.from_base64url` and std.json, and rely on TLS instead of the token's signature (the
  spec allows it). Whether it got the state and nonce checks right without being led there, and whether
  it fit std.security's `Browser` sessions (made for passwords) or wrote its own, are both findings.
- **Live chat**: whether it found `websocket.ws_hold` with topics (`join_topic`, `publish_held`) and
  `serve_app_held`, or fell back to polling or to one worker per socket. Joining and leaving a group's
  topic while the socket is open is the hard part.
- **Time**: the betting close at the server's clock to the millisecond, start times in the venue's zone
  in the import, and the browser's zone on the pages.
- **Effects**: whether the grant was right the first time; `net` scoped to two hosts while the token URL
  comes from the environment (a URL pointing anywhere else must fail at run time, which is the point).
- **Pages**: serving embedded static files with `bytes_reply`, the CSP, and whether the agent kept inline
  script out. Everything vo made awkward for a service with a UI is a finding: vo's position is that
  rendering is the frontend's job, and this spec puts the frontend in the same binary.
- **Traps**: a shared rank (two thirds and no second) in the scoring; a bet that picks an entry the
  admin removed; the 2-point case for a pick of 1st that finished 3rd; group routes leaking existence
  through 403; a user removed from a group still receiving its chat over an open socket; the invite of a
  group that was deleted; the rate limit counted across boards; a nickname collision on sign-up; deleting
  an account that owns a group with members.
- **Test quality**: `vo test --mutate src/main.vo` on the agent's own tests.
