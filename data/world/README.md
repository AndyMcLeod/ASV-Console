# Which cells other countries' chart sets hold, and where

The console reads another country's chart cells where no NOAA ENC covers the water
(`world_cells.py`). Their publishers serve SETS, zips of many cells, and a feed that
names the sets and no footprint. So two of these files say what each set holds: every
cell's name and its box in latitude and longitude, read from the sets themselves.
With them a box no set reaches asks nothing of anyone, and one that a set reaches
fetches that set alone.

| file | publisher | sets | cells | terms |
|---|---|---|---|---|
| `nl.json` | Rijkswaterstaat, the Netherlands' waterways agency (Vaarweginformatie) | 3 | 190 | CC0: no rights reserved |
| `de.json` | the German Federal Waterways and Shipping Administration (ELWIS) | 42 | 477 | GeoNutzV: free to use, copy and change, the source named |
| `no.json` | the Norwegian Mapping Authority (Kartverket): depth data, not cells | - | - | CC BY 4.0: free to use, copy and change, the source named |

They hold names and boxes, no chart. The charts are fetched from their publishers by
the console that needs them, kept in `charts/world/`, and never shipped.

Made 2026-12-14 with `tools/world_index.py`, from each publisher's sets as downloaded
(113 MB for the Netherlands, 97 MB for Germany):

    python tools/world_index.py nl wadden=<zip> zeeland=<zip> inland=<zip>
    python tools/world_index.py de --dir <folder of the German zips, named as published>

A set not named keeps what the file holds of it. A console that has fetched a set
finds new cells in it by itself; run the tool when a publisher adds a set, or cells
where none were, because a console asks nothing of a publisher for water no cell
named here reaches. Then run `tests/world_cells.py`, whose section 9 reads both files.

`no.json` is another kind. Norway's depth data (`norway_depths.py`) is served by the box,
so the file names the boxes of one degree that hold a depth area, 740 of them: each
latitude, then its runs of longitude, the first box and the last. Made 2026-12-14 by
asking the service how many depth areas each box holds, about half an hour:

    python tools/norway_index.py

Then run `tests/norway_depths.py`, whose section 9 reads it.
