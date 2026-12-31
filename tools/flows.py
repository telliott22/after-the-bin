"""Build the reporting areas and Q100 trees exclusively from open inputs."""

from collections import defaultdict, Counter
import csv, re
import geopandas as gp
from shapely.geometry import shape
from inputs import raw, read


def polys(g, prec=3):
    if g.is_empty:
        return []
    if hasattr(g, "geoms"):
        return [ring for geom in g.geoms for ring in polys(geom, prec)]
    if g.geom_type != "Polygon":
        return []
    return [
        [[round(a, prec), round(b, prec)] for a, b, *_ in r.coords]
        for r in [g.exterior, *g.interiors]
        if len(r.coords) > 3
    ]


def boundaries():
    return [
        (x["properties"], shape(x["geometry"]).buffer(0))
        for x in read("lad")["features"]
    ]


def clean(s):
    return re.sub(
        r"[^a-z]",
        "",
        re.sub(
            r"\b(BC|LB|MBC|District|City|Borough|Council|Metropolitan|DC|MDC)\b", "", s
        )
        .lower()
        .replace("&", "and"),
    )


# Joint and county reporting authorities use approximate map anchors.
EXTRA = {
    "Cambridge City and South Cambs Councils": (0.12, 52.2),
    "Mid Suffolk and Babergh District Council": (0.98, 52.14),
    "East London Waste Authority": (0.15, 51.55),
    "North London Waste Authority": (-0.1, 51.61),
    "West London Waste Authority": (-0.36, 51.52),
    "Western Riverside Waste Authority": (-0.19, 51.47),
    "Greater Manchester WDA (MBC)": (-2.245, 53.48),
    "Merseyside WDA (MBC)": (-2.93, 53.43),
}
for k, x, y in [
    ("Cambridgeshire", 0.04, 52.32),
    ("Derbyshire", -1.6, 53.1),
    ("Devon", -3.85, 50.75),
    ("East Sussex", 0.24, 50.93),
    ("Essex", 0.55, 51.78),
    ("Gloucestershire", -2.16, 51.85),
    ("Hampshire", -1.3, 51.07),
    ("Hertfordshire", -0.23, 51.83),
    ("Kent", 0.69, 51.23),
    ("Lancashire", -2.65, 53.85),
    ("Leicestershire", -1.2, 52.64),
    ("Lincolnshire", -0.29, 53.15),
    ("Norfolk", 1, 52.67),
    ("Nottinghamshire", -1, 53.1),
    ("Oxfordshire", -1.28, 51.79),
    ("Staffordshire", -2.03, 52.86),
    ("Suffolk", 1.04, 52.19),
    ("Surrey", -0.39, 51.25),
    ("Warwickshire", -1.56, 52.3),
    ("West Sussex", -0.43, 50.99),
    ("Worcestershire", -2.21, 52.2),
]:
    EXTRA[k + " County Council"] = (x, y)


def pc(s):
    return re.sub("[^0-9A-Z]", "", s.upper())


def number(s):
    return round(float(s.replace(",", "") or 0) * 1000)


def geography(names):
    geom = boundaries()
    districts = {
        clean(p["LAD24NM"]): [p["LONG"], p["LAT"], p["LAD24CD"]]
        for p, g in geom
        if p["LAD24CD"][0] == "E"
    }
    also = {
        "bristol": "bristolof",
        "herefordshire": "herefordshirecountyof",
        "kingstonuponhull": "kingstonuponhullof",
        "royalofkensingtonandchelsea": "kensingtonandchelsea",
        "royalofkingstonuponthames": "kingstonuponthames",
        "rutlandcounty": "rutland",
        "oftheislesofscilly": "islesofscilly",
        "stalbansand": "stalbans",
    }

    auth = {}
    codes = {}
    for name in sorted(names):
        a = clean(name)
        if name in EXTRA:
            xy = EXTRA[name]
        else:
            x, y, code = districts[also.get(a, a)]
            codes[code] = name
            xy = x, y
        auth[name] = list(xy)
    codes.update(
        {
            "E07000008": "Cambridge City and South Cambs Councils",
            "E07000012": "Cambridge City and South Cambs Councils",
            "E07000200": "Mid Suffolk and Babergh District Council",
            "E07000203": "Mid Suffolk and Babergh District Council",
        }
    )

    areas = {
        p["LAD24CD"]: [
            codes[p["LAD24CD"]],
            polys(g.simplify(0.0004 if p["LAD24CD"].startswith("E09") else 0.001), 4),
        ]
        for p, g in geom
        if p["LAD24CD"].startswith("E")
    }
    return auth, areas


def traces():

    world = {
        r.ISO_A2_EH: [
            r.NAME,
            round(r.LABEL_X, 2),
            round(r.LABEL_Y, 2),
            polys(
                r.geometry.simplify(
                    0.015
                    if r.ISO_A2_EH
                    in {
                        "GB",
                        "FR",
                        "NL",
                        "IE",
                        "DE",
                        "BE",
                        "DK",
                        "LU",
                        "ES",
                        "NO",
                        "CH",
                        "AT",
                        "IT",
                        "PL",
                    }
                    else 0.14
                ),
                3,
            ),
        ]
        for _, r in gp.read_file((raw / "world").read_bytes()).iterrows()
        if r.ADMIN != "Antarctica"
    }
    names = {
        data[0].lower(): code
        for code, data in world.items()
        if code != "GB" and len(code) == 2
    }
    names.update(
        {
            "the netherlands": "NL",
            "united states": "US",
            "usa": "US",
            "turkiye": "TR",
            "türkiye": "TR",
            "republic of ireland": "IE",
            "south korea": "KR",
            "czech republic": "CZ",
            "u.a.e": "AE",
            "uae": "AE",
            "taiwan": "TW",
            "new zealand": "NZ",
        }
    )

    def overseas(name, addr, postcode):
        # Only code explicit country endings. A UK exporter alone is insufficient.
        end = addr.rstrip(" .;,").split(",")[-1].strip().lower()
        if end in names and (len(postcode) < 5 or "outside uk" in name.lower()):
            return names[end]
        if "outside uk" in name.lower():
            if "noneu" in clean(name).lower():
                return "nonEU"
            if "eu" in name.lower():
                return "EU"
            return "abroad"
        return ""

    places = {}
    sites = []
    nodes = {}
    owners = {}
    roots = {}
    streams = [
        "",
        "Separate recycling",
        "Mixed recycling",
        "Food waste",
        "Garden waste",
        "Residual waste",
        "Food & garden",
    ]
    with (raw / "q100").open(encoding="utf-8-sig", errors="replace") as f:
        next(f)
        for r in csv.DictReader(f):
            proc, out, parent = (
                int(r[x])
                for x in (
                    "WasteProcessorId",
                    "WasteProcessorOutputId",
                    "SenderWasteProcessorOutputId",
                )
            )
            key = out or -proc
            kg = number(r["TotalTonnes"])
            if key not in nodes:
                name = r["FacilityName"].strip()
                address = r["FacilityAddress"].strip()
                code = pc(r["FacilityPostCode"])
                if not code:
                    hit = re.search(
                        r"\b[A-Z]{1,2}[0-9][A-Z0-9]?\s*[0-9][A-Z]{2}\b", address.upper()
                    )
                    if hit:
                        code = pc(hit[0])
                ft = r["FacilityType"].replace(" (qu19)", "").replace(" (qu35)", "")
                loc = (
                    name,
                    ft,
                    address,
                    code,
                    r["FacilityLicence"].strip(),
                    overseas(name, address, code),
                )
                if loc not in places:
                    places[loc] = len(sites)
                    sites.append(loc)
                owners[key] = r["Authority"].strip()
                nodes[key] = [
                    key,
                    (parent or -proc) if out else 0,
                    places[loc],
                    kg,
                    r["OutputProcessType"],
                    Counter(),
                ]
                if not out:
                    roots[key] = [
                        0,
                        {"Apr": 0, "Jul": 1, "Oct": 2, "Jan": 3}[r["Period"][:3]],
                        streams[int(r["WasteStreamTypeId"])],
                        set(),
                    ]
            if r["Material"] and number(r["TonnesByMaterial"]):
                nodes[key][5][r["Material"]] += number(r["TonnesByMaterial"])
            if not out:
                roots[key][3].add(r["MaterialGroup"] or "Other materials")
    keep = set()
    for key, rec in nodes.items():
        if rec[3] <= 0:
            continue
        seen = set()
        cur = key
        while cur:
            assert cur not in seen and owners[cur] == owners[key]
            seen.add(cur)
            keep.add(cur)
            cur = nodes[cur][1]
    forest = defaultdict(list)
    for key, rec in nodes.items():
        if key not in keep:
            continue
        rec[5] = rec[5].most_common()
        if key < 0:
            fac, q, s, cats = roots[key]
            rec.extend(
                [fac, q, sorted(cats) if s == "Separate recycling" and rec[5] else [s]]
            )
        forest[owners[key]].append(rec)
    active = sorted(set(n[2] for group in forest.values() for n in group))
    lookup = {s: i for i, s in enumerate(active)}
    sites = [list(sites[i]) for i in active]
    for group in forest.values():
        for n in group:
            n[2] = lookup[n[2]]
    print("Q100", len(keep), len(sites), len(forest), flush=True)
    return dict(forest=forest, stops=sites, world=world)
