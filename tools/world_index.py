"""world_index.py - write data/world/<key>.json, the shipped index of another country's chart cells (world_cells.py, THE
INDEX): each set's cells and their footprints, read from the sets themselves.

  python tools/world_index.py nl wadden=<zip> zeeland=<zip> inland=<zip>
  python tools/world_index.py de WW11=<zip> WW12=<zip> ...
  python tools/world_index.py de --dir <folder of the sets as published: WW11_2026-08-03_0_47.zip ...>

A set not named keeps what the index holds of it. Run it when a publisher adds cells where none were (a console finds new
ones by itself once it has fetched their set for another) or adds a set, and give the sets the whole country's: the
console asks nothing of a publisher for water no cell named here reaches. tests/world_cells.py 1 reads what it wrote.
"""
import json
import os
import re
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import world_cells as W                                        # noqa: E402


def main(argv):
    if len(argv) < 2 or argv[0] not in {c.KEY for c in W.SOURCES}:
        raise SystemExit(__doc__)
    src = next(c for c in W.SOURCES if c.KEY == argv[0])
    sets = {}
    if argv[1] == "--dir":
        for n in sorted(os.listdir(argv[2])):
            m = re.match(r"^(WW\d+)_.*\.zip$", n)
            if m:
                sets[m.group(1)] = os.path.join(argv[2], n)
    else:
        sets = dict(a.split("=", 1) for a in argv[1:])
    path = os.path.join(W.INDEX_DIR, src.KEY + ".json")
    try:
        with open(path, "r", encoding="utf-8") as f:
            had = json.load(f)["sets"]
    except (OSError, ValueError, KeyError):
        had = {}
    for name, p in sorted(sets.items()):
        with open(p, "rb") as f:
            cells, other = W.read_set(f.read(), src.PRODUCERS)
        bare = [n for n, c in cells.items() if c["box"] is None]
        if bare:
            raise SystemExit("%s: no footprint for %s" % (p, ", ".join(bare)))
        had[name] = {"cells": {n: [round(v, 6) for v in c["box"]] for n, c in sorted(cells.items())}}
        print("%s: %d cells%s" % (name, len(cells), "; left out, another producer's: " + ", ".join(other) if other else ""))
    body = ['{"made": "%s", "publisher": %s, "sets": {' % (time.strftime("%Y-%m-%d"), json.dumps(src.PUBLISHER))]
    rows = []
    for s in sorted(had):
        rows.append(' "%s": {"cells": {\n%s}}' % (s, ",\n".join(
            '  "%s": %s' % (n, json.dumps(b)) for n, b in sorted(had[s]["cells"].items()))))
    body.append(",\n".join(rows))
    body.append("}}")
    os.makedirs(W.INDEX_DIR, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(body) + "\n")
    print("wrote %s: %d sets, %d cells" % (path, len(had), sum(len(v["cells"]) for v in had.values())))


if __name__ == "__main__":
    main(sys.argv[1:])
