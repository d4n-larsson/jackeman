# podium

Bet on the podium of every cross-country race of the World Championships (Falun 2027) with your friends.
No money, only glory: pick first, second and third before the start, score 5 points for an exact place
and 2 for a skier on the podium in another place, and climb your group's standings. Each group has its
own chat, with emoji reactions, and there is one board for everyone.

The app is in Swedish by default, with English one choice away on the profile page.

It is written in vo and runs as one static executable: the server, the SQLite
database and the pages (HTML, CSS, JavaScript and the font, embedded in the binary) with nothing loaded
from another site.

## Running it

You need Docker, and the `vo` binary for the build.

1. Copy `.env.example` to `.env` and fill it in:
   - `PODIUM_GOOGLE_CLIENT_ID` and `PODIUM_GOOGLE_CLIENT_SECRET`: a Google OAuth client. Add
     `PODIUM_BASE_URL/auth/google/callback` to its authorized redirect URIs.
   - `PODIUM_ADMIN_EMAILS`: the Google accounts that may manage races and results, comma-separated.
   - `VO_DIR`: the directory that holds the `vo` binary itself (`dirname "$(readlink -f "$(which vo)")"`).
2. Start it:

   ```sh
   docker compose up -d --build
   ```

   The site is at <http://localhost:8080>. Run the command without a service name: Caddy shares
   podium's network, and Compose only recreates it along with podium when both are part of the command.

For production set `SITE_ADDRESS` to the domain, `PODIUM_BASE_URL` to `https://` that domain and
`HTTP_PORT`/`HTTPS_PORT` to 80/443: Caddy gets the certificate. The database lives in the `podium-data`
volume.

Without Docker: `vo run src/main.vo -- serve` serves on 127.0.0.1:18500, with the settings in the
`PODIUM_*` environment variables and the database in `data/`.

## Working on it

| Command | What it does |
|---|---|
| `vo check src/main.vo` | type and effect checks |
| `vo test src/main.vo` | the server's tests |
| `vo effects --update src/main.vo` | approves a function's new effects in `src/vo.effects` |
| `python3 docs/check-sv.py` | every text the pages translate has a Swedish entry, and none is unused |
| `python3 docs/acceptance/check.py` | the end-to-end acceptance check (about two minutes) |

Where things are:

- `src/*.vo`: the server. `app.vo` has the routes, `chat.vo` the chat, reactions and live events.
- `src/migrations/`: the database tables (`podium/`) and the seeded race data (`data/`).
- `src/static/`: the pages. One stylesheet (`app.css`, the "Vinterljus" theme with its snowfall), one
  script per view in `js/`, the Swedish texts in `js/sv.js`.
- `import/`: the scripts and sources that built the seeded skiers, photos and courses.
- `docs/SPEC.md`: what podium does; `docs/acceptance.md`: what the acceptance check showed.

Every text on the pages is written in English as `t("...")`; its Swedish version goes in `js/sv.js`, and
`docs/check-sv.py` tells you which one is missing.

## Licences

The pages use the Familjen Grotesk typeface by Familjen STHLM, under the SIL Open Font License 1.1
(`src/static/fonts/OFL.txt`). The skiers' photos carry their own credits and licences
(`import/photo-credits.json`).
