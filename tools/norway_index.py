#!/usr/bin/env python3
"""norway_index.py - which one-degree boxes hold Norway's depth data: data/world/no.json (norway_depths.py).

The console must know, with nothing asked of anyone, whether Norway's depth service could chart a box: a US chart never waits
on it. The service counts the depth areas a box holds in about a second, so this asks for boxes of eight degrees, and for
the quarters of each that holds any, down to one degree - some hundreds of small requests, one at a time, PAUSE_S apart.

    python tools/norway_index.py            # about half an hour; rewrites data/world/no.json
"""
import json
import os
import ssl
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import norway_depths as N                        # noqa: E402

OUT = N.INDEX_PATH
PAUSE_S = 0.5
W0, S0, SIDE, ACROSS, UP = -16, 56, 8, 7, 4      # 16 W to 40 E, 56 to 88 N: past the service's own bounds on every side


def count(w, s, side):
    """How many depth areas reach into the box."""
    url = N.url_of("Dybdeareal", (w, s, w + side, s + side), hits=True)
    for again in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": N.AGENT})
            with urllib.request.urlopen(req, timeout=180, context=ssl.create_default_context()) as r:
                return N.read_hits(r.read())
        except (OSError, ValueError) as e:
            print("  %s at %d,%d (%d): %s" % ("asked again" if again < 3 else "GIVEN UP", w, s, side, e), flush=True)
            time.sleep(20.0 * (again + 1))
    raise SystemExit("the service did not answer: nothing written")


def main():
    out = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else OUT
    todo, held, asked = [(W0 + SIDE * i, S0 + SIDE * j, SIDE) for j in range(UP) for i in range(ACROSS)], [], 0
    while todo:
        w, s, side = todo.pop(0)
        if s >= 90:
            continue
        n, asked = count(w, s, side), asked + 1
        if n and side == 1:
            held.append((w, s))
        elif n:
            h = side // 2
            todo += [(w, s, h), (w + h, s, h), (w, s + h, h), (w + h, s + h, h)]
        if asked % 50 == 0:
            print("%d asked, %d to ask, %d boxes hold depths" % (asked, len(todo), len(held)), flush=True)
        time.sleep(PAUSE_S)
    rows = {}
    for w, s in sorted(held):
        row = rows.setdefault(str(s), [])
        if row and row[-1][1] == w - 1:
            row[-1][1] = w
        else:
            row.append([w, w])
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        f.write('{"as_of": "%s", "degrees": 1,\n "boxes": {\n' % time.strftime("%Y-%m-%d", time.gmtime()))
        f.write(",\n".join('  "%s": %s' % (s, json.dumps(rows[s])) for s in sorted(rows, key=int)))
        f.write("\n }\n}\n")
    print("%d boxes of one degree hold depths (%d asked): %s" % (len(held), asked, out))


if __name__ == "__main__":
    main()
