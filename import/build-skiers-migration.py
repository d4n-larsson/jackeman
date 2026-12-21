"""Writes the Falun 2027 contenders' data:
- src/migrations/data/0002_skiers.sql, their facts (import/skiers-2026-12.json);
- src/seed/photos.bin and src/seed/photos.json, their photos (import/photos/FIS_CODE.jpg, already shrunk the
  way jackeman shrinks uploads) with the credits in import/photo-credits.json. vo keeps migrations to schema
  and small data (1 MiB), so the program loads this bundle itself, once (seed.vo).
  python3 import/build-skiers-migration.py
A migration or seed that a database has applied must not change: run this before they are first deployed."""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "src", "migrations", "data", "0002_skiers.sql")
PHOTOS_AT_MS = 1797724800000  # 2026-12-20, when the photos were taken from Wikimedia Commons
# The seed's name: a database loads each name once, adding only the photos it lacks. A new name makes a
# changed bundle load again ("photos-2026-12" had the first 28 photos).
SEED_NAME = "photos-2026-12-all"

q = lambda v: "null" if v is None else ("'" + str(v).replace("'", "''") + "'" if isinstance(v, str) else str(v))
skiers = json.load(open(os.path.join(HERE, "skiers-2026-12.json")))
credits = json.load(open(os.path.join(HERE, "photo-credits.json")))
schema = open(os.path.join(HERE, "..", "src", "migrations", "podium", "0002_skiers.sql")).read().splitlines()
tables = [l.replace("create table ", "create table if not exists ", 1) for l in schema if l.startswith("create table skiers ")]

out = ["""-- The Falun 2027 contenders: facts from their FIS biographies and English Wikipedia (as of 2026-12-20),
-- as jackeman shows them on a skier's card (their photos come with the program: seed.vo). It merges with
-- what a database has: a skier's facts that exist stay as they are.
-- The tables it fills, as migrations/podium/0002_skiers.sql makes them: nothing on a database that set has
-- prepared (it runs first); they let this file be checked on its own."""] + tables
keys = ["fis_code", "birth_date", "club", "wc_wins", "wc_podiums", "wch_gold", "wch_silver", "wch_bronze", "oly_gold",
        "oly_silver", "oly_bronze"]
rows = ",\n  ".join("(" + ", ".join(q(s[k]) for k in keys) + ", '2026-12-20')" for s in skiers)
out.append(f"insert or ignore into skiers ({', '.join(keys)}, as_of) values\n  {rows};")
bundle, index = bytearray(), []
for fis_code, c in sorted(credits.items()):
    path = os.path.join(HERE, "photos", fis_code + ".jpg")
    if not os.path.exists(path):
        continue
    image = open(path, "rb").read()
    index.append({"fis_code": fis_code, "offset": len(bundle), "length": len(image), "credit": c["credit"],
                  "source_url": c["source_url"]})
    bundle += image
seed = os.path.join(HERE, "..", "src", "seed")
os.makedirs(seed, exist_ok=True)
open(os.path.join(seed, "photos.bin"), "wb").write(bundle)
json.dump({"name": SEED_NAME, "at_ms": PHOTOS_AT_MS, "photos": index},
          open(os.path.join(seed, "photos.json"), "w"), indent=1, ensure_ascii=False)
n = len(index)
open(OUT, "w").write("\n".join(out) + "\n")
print(f"{len(skiers)} skiers -> {os.path.relpath(OUT)} ({os.path.getsize(OUT) // 1024} KiB); "
      f"{n} photos -> src/seed/photos.bin ({len(bundle) // 1024} KiB)")
