"""Writes src/migrations/data/0004_course_segments.sql from import/courses/falun-2027-courses.json: each
race's segments (the diagram of its loops), and a corrected course name where the JSON keeps the one it
replaces ("name_before"). data/0003_courses.sql, made from the same file before, is applied and stays as it
is. A migration a database has applied must not change: run this before the file is first deployed.
  python3 import/build-courses-migration.py"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "src", "migrations", "data", "0004_course_segments.sql")
q = lambda v: "null" if v is None else ("'" + str(v).replace("'", "''") + "'" if isinstance(v, str) else str(v))
data = json.load(open(os.path.join(HERE, "courses", "falun-2027-courses.json")))
schema = []
for f in ("0001_initial.sql", "0003_courses.sql", "0004_course_segments.sql"):
    for line in open(os.path.join(HERE, "..", "src", "migrations", "podium", f)).read().splitlines():
        if line.startswith(("create table if not exists races ", "create table courses ", "create table course_segments ")):
            schema.append(line if " if not exists " in line else line.replace("create table ", "create table if not exists ", 1))
out = ["""-- The Falun 2027 races' segments: the loops each race is skied on, as the organisers' press release
-- (7 October 2026) lists them, with laps only where it states them; they draw the race's course diagram.
-- Also the relay's course name, said as the release says it. A course with segments of its own keeps them;
-- a race without a course gets none.
-- The tables it changes, as migrations/podium/ makes them: nothing on a database that set has prepared;
-- they let this file be checked on its own."""] + schema
for c in data["courses"]:
    seg = json.dumps([{k: v for k, v in s.items()} for s in c.get("segments", [])], separators=(",", ":"))
    for key in c["keys"]:
        race = f"(select id from races where season = '2026-27' and key = {q(key)})"
        out.append(f"insert or ignore into course_segments (race_id, segments) select race_id, {q(seg)} from courses where race_id = {race};")
        if c.get("name_before"):
            out.append(f"update courses set name = {q(c['name'])} where race_id = {race} and name = {q(c['name_before'])};")
open(OUT, "w").write("\n".join(out) + "\n")
print(sum(len(c["keys"]) for c in data["courses"]), "races ->", os.path.relpath(OUT))
