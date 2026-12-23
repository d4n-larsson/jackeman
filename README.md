# jackeman

Bet on the podium of every cross-country race of a season with your friends; this season, the World Championships in Falun 2027.
No money, only glory: pick first, second and third before the start, score 5 points for an exact place
and 2 for a skier on the podium in another place, and climb your group's standings. Each group has its
own chat, with emoji reactions, and there is one board for everyone. The World Cup page shows the
season's FIS World Cup results and standings, which the server reads from fis-ski.com every half hour, and
Home lists the newest ski headlines from Längd.se and SVT Sport, read from their feeds, each linking to the article.

The app is in Swedish by default, with English one choice away on the profile page.

It is written in vo and runs as one static executable, the server with its SQLite database. The pages
(HTML, CSS, JavaScript and the font in `client/static`) run in their own container, nginx (`client/`); Caddy
sends `/api`, `/auth` and `/ws` to jackeman and everything else to the pages. Nothing is loaded from
another site.

## Running it

You need Docker. The build downloads the `vo` it needs (the Dockerfile's `VO_VERSION`, checked against
the release's checksums); `vo` itself is only needed to work on the code.

1. Copy `.env.example` to `.env` and fill it in:
   - `JACKEMAN_GOOGLE_CLIENT_ID` and `JACKEMAN_GOOGLE_CLIENT_SECRET`: a Google OAuth client. Add
     `JACKEMAN_BASE_URL/auth/google/callback` to its authorized redirect URIs.
   - `JACKEMAN_ADMIN_EMAILS`: the Google accounts that may manage races and results, comma-separated.
     Use Gmail or Workspace addresses: admin rights follow the address.
   - `JACKEMAN_CONTACT`: who runs the site and how to reach them (an email address, or a name and
     address). The privacy page at `/privacy` shows it; the law asks for it, and Google's sign-in setup
     asks for that page's address.
   - `BACKUP_DIR`: where the daily backups go (default `./backups`).
2. Make the backup folder writable for jackeman's user (65532), once:

   ```sh
   mkdir -p backups && docker run --rm -v "$PWD/backups:/b" busybox chown 65532:65532 /b
   ```
3. Start it:

   ```sh
   docker compose up -d --build
   ```

   The site is at <http://localhost:8080>. Run the command without a service name: Caddy shares
   jackeman's network, and Compose only recreates it along with jackeman when both are part of the command.

For production set `SITE_ADDRESS` to the domain, `JACKEMAN_BASE_URL` to `https://` that domain and
`HTTP_PORT`/`HTTPS_PORT` to 80/443: Caddy gets the certificate. The database lives in the `jackeman-data`
volume.

### Publishing on jackeman.se

jackeman runs at `https://jackeman.se`; `www.jackeman.se` redirects there. On a VPS with a public IP:

1. **The server.** Install Docker with the Compose plugin. Open TCP 22, 80 and
   443 and UDP 443 (HTTP/3) in its firewall, nothing else.
2. **The code.** Clone this repository onto the server (push it to a private remote first: it has none
   yet), or copy it over with `rsync`.
3. **DNS at Loopia.** Point `jackeman.se` and `www.jackeman.se` at the server: an `A` record for each
   with its IPv4 address (and `AAAA` for an IPv6 address). Remove the parking records Loopia set up,
   and the wildcard `*` record if you do not want other names to reach the parking page. Wait until
   `dig +short jackeman.se` gives the server's address: Caddy needs that to get the certificate.
4. **Google sign-in.** In Google Cloud's OAuth client add the JavaScript origin `https://jackeman.se`
   and the redirect URI `https://jackeman.se/auth/google/callback` (keep the localhost ones for
   development). On the consent screen set the home page `https://jackeman.se`, the privacy policy
   `https://jackeman.se/privacy` and the authorized domain `jackeman.se`, and publish the app
   ("In production"): while it is "Testing", only the listed test users can sign in.
5. **The settings.** On the server, `.env` (then `chmod 600 .env`):

   ```sh
   SITE_ADDRESS=jackeman.se, www.jackeman.se
   JACKEMAN_BASE_URL=https://jackeman.se
   HTTP_PORT=80
   HTTPS_PORT=443
   JACKEMAN_GOOGLE_CLIENT_ID=...
   JACKEMAN_GOOGLE_CLIENT_SECRET=...
   JACKEMAN_ADMIN_EMAILS=you@gmail.com
   JACKEMAN_CONTACT=you@example.com
   BACKUP_DIR=./backups
   ```
6. **Start it**, after making the backup folder (step 2 of "Running it"): `docker compose up -d --build`.
   Then open `https://jackeman.se`, sign in, and check `docker compose logs` if something is off.
7. **Backups off the server**, for example a nightly cron job on another machine:
   `rsync -a jackeman.se:jackeman/backups/ ~/jackeman-backups/`.

#### On kvitter's server

On the VPS that runs kvitter, kvitter's Caddy already holds ports 80 and 443, so it serves jackeman.se
too: it gets the certificate and passes the requests to jackeman over a shared Docker network, `edge`.
jackeman publishes no ports there (`compose.shared.yaml`). The steps above change like this, in this order:

1. Once: `docker network create edge`.
2. jackeman's `.env` gets the shared settings in place of the ports and site address above:

   ```sh
   COMPOSE_FILE=compose.yaml:compose.shared.yaml
   SITE_ADDRESS=:80
   JACKEMAN_BASE_URL=https://jackeman.se
   ```

   Then start jackeman (`docker compose up -d --build`): it runs, reachable only from `edge`.
3. DNS: `jackeman.se` and `www.jackeman.se` at the VPS's address (kvitter's).
4. Release kvitter with its branch `jackeman-site`: a block in its Caddyfile for jackeman.se, and its
   `https` service on `edge`. Its deploy restarts Caddy, which then gets jackeman.se's certificate.
5. Google sign-in as above.

Updates: `git pull && docker compose up -d --build` on the server. The database and its migrations carry
over; a new migration runs when jackeman starts.

### Backups

Once a day jackeman writes a consistent copy of its database to `BACKUP_DIR` as `jackeman-YYYY-MM-DD.db`
(the first one when it starts) and keeps the newest 14. A backup that fails shows in
`docker compose logs jackeman` and is tried again an hour later. The folder is on this machine: copy it
somewhere else as well (another machine, a cloud drive), for example nightly from cron with `rsync` or
`rclone`, or a lost disk takes the backups with it.

To restore one, stop jackeman, put the copy in the volume as `jackeman.db`, and start again (the volume is
`jackeman_data`):

```sh
docker compose stop
docker run --rm -v jackeman_data:/data -v "$PWD/backups:/backups:ro" busybox sh -c \
  'rm -f /data/jackeman.db-wal /data/jackeman.db-shm && cp /backups/jackeman-2027-02-27.db /data/jackeman.db && chown -R 65532:65532 /data'
docker compose up -d
```

Without Docker: `vo run src/main.vo -- serve` serves on 127.0.0.1:18500, with the settings in the
`JACKEMAN_*` environment variables and the database in `data/`: the API only, without the pages. For the
site, start the Compose stack.

## Working on it

| Command | What it does |
|---|---|
| `vo check src/main.vo` | type and effect checks |
| `vo test src/main.vo` | the server's tests |
| `vo effects --update src/main.vo` | approves a function's new effects in `src/vo.effects` |
| `python3 docs/check-sv.py` | every text the pages translate has a Swedish entry, and none is unused |
| `python3 docs/mid-game.py DB` | turns a database into the middle of the championship, to try the site locally (how, on the Compose stack: its docstring) |
| `python3 docs/acceptance/check.py` | the end-to-end acceptance check (about two minutes) |

Where things are:

- `src/*.vo`: the server. `app.vo` has the routes, `chat.vo` the chat, reactions and live events.
- `src/migrations/`: the database tables (`podium/`, the name the database knows them by) and the seeded race data (`data/`).
- `client/static/`: the pages. One stylesheet (`app.css`, the "Vinterljus" theme with its snowfall), one
  script per view in `js/`, the Swedish texts in `js/sv.js`.
- `import/`: the scripts and sources that built the seeded skiers, photos and courses.
- `src/backup.vo`: the daily backups; `client/static/js/privacy.js`: the privacy page, which must stay true
  of what jackeman stores.
- `docs/SPEC.md`: what jackeman does; `docs/acceptance.md`: what the acceptance check showed.

GitHub Actions (`.github/workflows/ci.yml`) runs `check-sv.py`, the acceptance check and the Docker build
on every push; the acceptance check includes `vo check`, `vo fmt --check` and `vo test`.

Every text on the pages is written in English as `t("...")`; its Swedish version goes in `js/sv.js`, and
`docs/check-sv.py` tells you which one is missing.

## Licences

The pages use the Familjen Grotesk typeface by Familjen STHLM, under the SIL Open Font License 1.1
(`client/static/fonts/OFL.txt`). The skiers' photos carry their own credits and licences
(`import/photo-credits.json`).
