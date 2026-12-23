#!/usr/bin/env python3
"""Turns a jackeman database into the middle of the championship, for trying the site locally.

  python3 docs/mid-game.py jackeman.db

Moves the season's races so the first six started in the past (the last of them within a day) and the
rest follow on as in the real calendar; gives those six results; adds eight made-up players (four in the
first group, four in a group of their own) with bets on them and on the next two races, championship
answers, and some chat. The real users' bets stay as they are. Run it again to re-anchor to now.

On the Compose stack's database (in the jackeman_data volume), with jackeman stopped and a copy kept in
the volume's before-mid-game/:

  docker compose stop jackeman
  docker run --rm -v jackeman_data:/data -v /tmp:/out busybox sh -c 'mkdir -p /data/before-mid-game &&
    cp -p /data/jackeman.db* /data/before-mid-game/ && cp /data/jackeman.db* /out/ && chown -R '$(id -u)' /out/jackeman.db*'
  python3 docs/mid-game.py /tmp/jackeman.db
  docker run --rm -v jackeman_data:/data -v /tmp:/in:ro busybox sh -c 'rm -f /data/jackeman.db-wal /data/jackeman.db-shm &&
    cp /in/jackeman.db /data/ && chown 65532:65532 /data/jackeman.db'
  docker compose up -d

To undo it, stop jackeman again and copy before-mid-game/* back over the database, removing its -wal and -shm.
"""
import random
import sqlite3
import sys
import time

SEASON = "2026-27"
FINISHED = 6
HOUR = 3600_000
rng = random.Random(27)
db = sqlite3.connect(sys.argv[1])
now = int(time.time() * 1000)

races = db.execute(
    "select id, start_ms, format from races where season = ? and status != 'cancelled' order by start_ms, id",
    (SEASON,),
).fetchall()
shift = (now - races[FINISHED - 1][1]) // (24 * HOUR) * 24 * HOUR  # whole days: the real times of day
db.execute("update races set start_ms = start_ms + ? where season = ?", (shift, SEASON))
races = [(rid, start + shift, fmt) for rid, start, fmt in races]


def discipline(fmt):
    return "sprint" if fmt == "sprint" else "" if fmt in ("relay", "team_sprint") else "distance"


def entries(rid, fmt):
    """(id, nation, fis_code, weight): favourites by World Cup rank, teams in their seeded order."""
    rows = db.execute(
        "select e.id, e.nation, e.fis_code, s.rank from entries e left join standings s"
        " on s.fis_code = e.fis_code and s.season = ? and s.discipline = ? where e.race_id = ? order by e.id",
        (SEASON, discipline(fmt), rid),
    ).fetchall()
    return [(i, nat, code, 1 / ((rank or (n + 1 if not code else 60)) + 2) ** 2) for n, (i, nat, code, rank) in enumerate(rows)]


def weighted_order(es):
    return sorted(es, key=lambda e: rng.random() ** (1 / e[3]), reverse=True)


# Results for the first six.
for rid, _, fmt in races[:FINISHED]:
    order = weighted_order(entries(rid, fmt))
    dnf = set(rng.sample([e[0] for e in order[len(order) // 2:]], 2 if discipline(fmt) == "distance" else 0))
    db.execute("delete from results where race_id = ?", (rid,))
    place = 0
    for e in order:
        if e[0] in dnf:
            rank = "dnf"
        else:
            place += 1
            rank = str(place)
        db.execute("insert into results (race_id, entry_id, rank) values (?, ?, ?)", (rid, e[0], rank))
    db.execute("update races set status = 'finished' where id = ?", (rid,))

# The players: four join the first group, four make their own.
PLAYERS = ["Kalle", "Lisa", "Ove", "Maja", "Sven-Erik", "Frida", "Bosse", "Elin"]
ids = {}
for name in PLAYERS:
    db.execute(
        "insert or ignore into users (sub, email, name, nickname, nick_key, created_ms) values (?, ?, ?, ?, ?, ?)",
        ("mid-game-" + name, name.lower() + "@example.com", name, name, name.lower(), now - 30 * 24 * HOUR),
    )
    ids[name] = db.execute("select id from users where sub = ?", ("mid-game-" + name,)).fetchone()[0]
first_group = db.execute("select id from teams order by id limit 1").fetchone()
db.execute(
    "insert or ignore into teams (name, name_key, owner_id, created_ms) values ('Skidgänget', 'skidgänget', ?, ?)",
    (ids["Sven-Erik"], now - 20 * 24 * HOUR),
)
own_group = db.execute("select id from teams where name_key = 'skidgänget'").fetchone()[0]
groups = {}
for name in PLAYERS:
    groups[name] = first_group[0] if first_group and PLAYERS.index(name) < 4 else own_group
    if not db.execute("select 1 from members where user_id = ?", (ids[name],)).fetchone():
        db.execute("insert into members (group_id, user_id, joined_ms) values (?, ?, ?)", (groups[name], ids[name], now - 20 * 24 * HOUR))

# Their bets: most of the finished races, some of the next two.
for name in PLAYERS:
    for n, (rid, _, fmt) in enumerate(races[: FINISHED + 2]):
        if rng.random() > (0.85 if n < FINISHED else 0.6):
            continue
        es = entries(rid, fmt)
        first, second, third = (e[0] for e in weighted_order(es)[:3])
        swedes = [e for e in es if e[1] == "SWE"] if discipline(fmt) else []
        swede = weighted_order(swedes)[0][0] if len(swedes) >= 2 else None
        db.execute(
            "insert or replace into bets (user_id, race_id, first, second, third, swede) values (?, ?, ?, ?, ?, ?)",
            (ids[name], rid, first, second, third, swede),
        )

# Their championship answers.
favourites = [r[0] for r in db.execute("select fis_code from standings where season = ? and rank <= 5", (SEASON,))]
for name in PLAYERS:
    db.execute(
        "insert or replace into season_bets (user_id, season, golds, swe_medals, nation) values (?, ?, ?, ?, ?)",
        (ids[name], SEASON, rng.choice(favourites), rng.randint(2, 9), rng.choice(["NOR", "NOR", "NOR", "SWE", "FIN"])),
    )

# Some chat after the races.
CHAT = [
    "Vilken spurt!", "Där rök min femma...", "Svahn är ju bäst, det visste vi", "Jag tar igen det i stafetten",
    "Hur kan Bosse leda?", "Tur, inget annat", "Snyggt tippat!", "Imorgon blir det norskt igen",
    "Någon mer som missade starten?", "Tre rätt, äntligen 🎉",
]
db.execute("delete from messages where author_id in (%s)" % ",".join("?" * len(ids)), list(ids.values()))
for rid, start, _ in races[:FINISHED]:
    for name in rng.sample(PLAYERS, 3):
        board = "group-%d" % groups[name] if rng.random() < 0.7 else "global"
        at = start + rng.randint(1, 5) * HOUR // 2
        if at < now:
            db.execute("insert into messages (board, author_id, text, at_ms) values (?, ?, ?, ?)", (board, ids[name], rng.choice(CHAT), at))

db.commit()
db.execute("pragma wal_checkpoint(truncate)")  # all of it in the database file, to copy back alone
print("%d races finished, the next starts %s; %d players added" % (
    FINISHED, time.strftime("%a %H:%M", time.localtime(races[FINISHED][1] / 1000)), len(PLAYERS)))
