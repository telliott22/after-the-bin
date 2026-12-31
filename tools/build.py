"""Create a static map snapshot with no API keys or client-side requests."""

import json, re, zipfile, io, gzip, base64
from collections import Counter, defaultdict
from flows import geography, traces
from inputs import acquire, root, raw
from coverage_rules import enrich
from evidence import attach

STREAMS = [
    "Mixed recycling",
    "Separate recycling",
    "Food waste",
    "Garden waste",
    "Food & garden",
    "Residual waste",
]


def postcodes(stops):
    wanted = {
        r[3]
        for r in stops
        if not r[5] and re.fullmatch("[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}", r[3])
    }
    prefix = {k[:-3] for k in wanted}
    groups = defaultdict(lambda: [0, 0, 0])
    coords = {}
    with zipfile.ZipFile(raw / "gb") as z, z.open("GB_full.txt") as f:
        for line in io.TextIOWrapper(f):
            a = line.split("\t")
            k = a[1].replace(" ", "")
            if k[:-3] not in prefix:
                continue
            lon, lat = float(a[10]), float(a[9])
            if not (-9 < lon < 2.1 and 49 < lat < 61):
                continue
            if k in wanted:
                coords[k] = [lon, lat, "postcode"]
            g = groups[k[:-3]]
            g[0] += lon
            g[1] += lat
            g[2] += 1
    for k in wanted - set(coords):
        x, y, n = groups[k[:-3]]
        if n:
            coords[k] = [round(x / n, 4), round(y / n, 4), "district"]
    return coords


def destinations(w):
    coords = postcodes(w["stops"])
    result = []
    firms = {
        "kranssteenweg 2": "N+P · Subcoal",
        "oosterhorn 38": "EEW Delfzijl",
        "khanna paper": "Khanna Paper Mills",
        "diyan paper": "Diyan Papers",
        "changshu": "Changshu · reported address",
        "edicon paper": "Edicon Paper",
        "mehali papers": "Mehali Papers",
        "agarwal industries": "N R Agarwal Industries",
    }
    for i, (name, kind, address, pc, lic, c) in enumerate(w["stops"]):
        xy = []
        label = ""
        if c:
            country = (
                w["world"][c][0]
                if c in w["world"]
                else {
                    "EU": "EU · unspecified",
                    "nonEU": "Non-EU · unspecified",
                    "abroad": "Overseas · unspecified",
                }[c]
            )
            town, *xy = w["pins"].get(i, [""])
            if not xy and c in w["world"]:
                xy = [*w["world"][c][1:3], "country"]
            label = " · ".join(v for v in (town, country) if v)
            name = next((v for k, v in firms.items() if k in address.lower()), "")
            if not name:
                name = town or country
                label = country if town else ""
        else:
            xy = coords.get(pc, [])
            if xy:
                label = pc[:-3]
            if name in (
                "Other/Exempt",
                "",
                "Multiple destinations",
                "Site details not known",
            ):
                name = kind or "Unspecified"
            if pc == "CR44NA" and "AB3307LK" in lic:
                name = "Riverside AD · Mitcham"
            if pc == "DA14HQ" and "crayford" in address.lower():
                name = "Crayford MRF"
        result.append([name[:82], kind, c, label, *xy])
    return result


def compact(w):
    auth, areas = geography(w["forest"])
    locations = destinations(w)
    out = []
    for authority, xy in auth.items():
        rows = w["forest"][authority]
        child = defaultdict(list)
        for r in rows:
            child[r[1]].append(r)
        records = []
        groups = {}
        mass = 0

        def visit(r, parent, stream, quarter):
            key, _, k, kg, action = r[:5]
            sig = parent, k, stream, action
            if sig not in groups:
                groups[sig] = len(records)
                records.append([parent, k, 0, stream, action, [0] * 6, Counter(), 0])
            j = groups[sig]
            entry = records[j]
            entry[2] += kg
            if kg > 0:
                entry[7] |= 1 << quarter
            for material, v in r[5]:
                entry[6][material] += v
            if key in w["ledger"]:
                bucket, v, _, _ = w["ledger"][key]
                entry[5][bucket] += v
            for sub in child[key]:
                visit(sub, j, stream, quarter)

        for r in child[0]:
            visit(r, -1, STREAMS.index(r[9]), r[7])
            mass += r[3]
        for j in range(len(records) - 1, -1, -1):
            p, k, v, s, act, bands, materials, _ = records[j]
            if p >= 0:
                for i, m in enumerate(bands):
                    records[p][5][i] += m
            else:
                assert sum(bands) == v
            records[j][6] = [n for n, v in materials.most_common(3)]
        assert mass == sum(sum(x[2:]) for x in w["audit"][authority])
        out.append([authority, xy, records])
    world = {k: [a[0], a[3]] for k, a in w["world"].items() if a[3]}
    return dict(
        authorities=out, areas=areas, sites=locations, world=world, streams=STREAMS
    )


def build():
    acquire()
    w = enrich(traces())
    payload = attach(w, compact(w))
    b = json.dumps(
        payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).encode()
    file = root / "docs" / "flows.js"
    file.write_text(
        'window.WASTE_DATA="'
        + base64.b64encode(gzip.compress(b, compresslevel=7, mtime=0)).decode()
        + '";\n'
    )
    print(len(b), "bytes before compression", file.stat().st_size, "bytes shipped")


if __name__ == "__main__":
    build()
