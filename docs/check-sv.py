# Checks that every text the pages translate has a Swedish entry in client/static/js/sv.js, and that sv.js has
# no entry nothing uses. The texts: the string literals in t(...) calls, the server's error messages (an
# err("...") literal outside the tests, without its "code: "; the season import's are left out, as they
# reach the page with the place in the JSON in front), and the keys translated through a variable, listed
# in INDIRECT.
#     python3 docs/check-sv.py      exits 1 and lists what is missing or unused
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
JS = ROOT / "client/static/js"

# Texts passed to t() through a variable: tab names, section titles, labels of data values and so on.
INDIRECT = [
    "Home", "Races", "Standings", "Friends", "Chat", "Not found", "Something went wrong",
    "Bet now", "Your bets", "Waiting for results", "Latest results", "You can change them until the start.",
    "first", "second", "third", "All", "Men", "Women",
    "men", "women", "sprint", "distance", "mass start", "pursuit", "skiathlon", "relay", "team sprint",
    "classic", "free", "both", "scheduled", "running", "finished", "cancelled",
    "name", "venue", "country", "zone", "gender", "format", "technique",
    "red", "blue", "green", "black",
    "Lap", "Height difference", "Max climb", "Total climb",
    "The length of one lap, and how many laps the race has", "Between the highest and the lowest point of the course",
    "The biggest single climb, without a break", "All the climbing in one lap",
    "World Cup wins", "World Cup podiums", "Overall", "Distance", "Sprint",
    "Loop", "Lap length (m)", "Laps", "Height difference (m)", "Max climb (m)", "Total climb (m)", "Source", "Lap length",
    "Individual Neutral Athletes", "request failed", "Save changes", "Saved", "the request is too large", "sign in",
]

STRING = r'"(?:[^"\\]|\\.)*"'
CODES = r"(?:bad_request|not_found|conflict|forbidden|unauthorized|too_many|bad_gateway): "
# Server messages a person never sees as they are.
SERVER_IGNORED = {"no such script", "the socket is for this site's pages", "a JSON object is expected"}


def call_texts(src):
    """The string literals inside each t(...) call, adjacent ones joined by + as one text."""
    out = []
    for m in re.finditer(r"\bt\(", src):
        i, depth, parts, cur = m.end(), 1, [], None
        while i < len(src) and depth:
            c = src[i]
            if c == '"' and depth > 1:
                i += len(re.match(STRING, src[i:]).group(0))
                continue
            if c == '"':
                lit = re.match(STRING, src[i:]).group(0)
                cur = (cur or "") + json.loads(lit)
                i += len(lit)
                continue
            if c in "({[":
                depth += 1
            elif c in ")}]":
                depth -= 1
            elif c not in " \n+" and cur is not None:
                parts.append(cur)
                cur = None
            i += 1
        if cur is not None:
            parts.append(cur)
        out += [p for p in parts if p]
    return out


def main():
    keys = set(INDIRECT)
    for f in JS.glob("*.js"):
        if f.name != "sv.js":
            code = "\n".join(l for l in f.read_text().splitlines() if not l.lstrip().startswith("//"))
            keys.update(call_texts(code))
    flags = (JS / "flags.js").read_text()
    keys.update(re.findall(r'^\s*[A-Z]{3}: \["([^"]+)"', flags, re.M))
    for f in (ROOT / "src").glob("*.vo"):
        if f.name in ("seasons.vo", "standings.vo", "oidc.vo"):
            continue
        for line in f.read_text().splitlines():
            if "expect" in line:
                continue
            for msg in re.findall(r'err\("(?:' + CODES + r')?([^"]+)"\)', line):
                if msg not in SERVER_IGNORED:
                    keys.add(msg)
    src = (JS / "sv.js").read_text()
    sv = json.loads(src[src.index("{"):src.rindex("}") + 1])
    missing = sorted(k for k in keys if k not in sv)
    unused = sorted(k for k in sv if k not in keys)
    for k in missing:
        print("missing:", json.dumps(k, ensure_ascii=False))
    for k in unused:
        print("unused: ", json.dumps(k, ensure_ascii=False))
    print(f"{len(keys)} texts, {len(missing)} missing, {len(unused)} unused")
    sys.exit(1 if missing or unused else 0)


main()
