"""Public evidence only. No site returns or restricted register downloads."""

import re, json, csv, io, zipfile, time
from pathlib import Path
from collections import Counter, defaultdict
from inputs import raw
import requests

here = Path(__file__).parent
manifest = json.loads((here / "sources.json").read_text())
cache = raw / "evidence"
permit = re.compile(r"(?<![A-Z0-9])[A-Z]{2}\d{4}[A-Z]{2}(?![A-Z0-9])")
postal = re.compile(r"\b[A-Z]{1,2}\d[A-Z0-9]?\s*\d[A-Z]{2}\b")
office = re.compile(
    r"\b(head office|headquarters|registered office|administrative office|reg office|corporate office|company office|registered address)\b",
    re.I,
)


def fetch(key, url):
    f = cache / key
    if not f.exists():
        f.parent.mkdir(exist_ok=True, parents=True)
        r = requests.get(url, timeout=170)
        r.raise_for_status()
        f.write_bytes(r.content)
        time.sleep(0.35)
    return f


def ids(lic):
    return sorted(set(permit.findall(lic.upper())))


def identity(lic, pc):
    codes = ids(lic)
    if len(codes) == 1:
        return codes[0]
    if not codes and re.fullmatch(r"\d{4,7}", lic.strip()) and postal.fullmatch(pc):
        return lic.strip() + "-" + pc
    return ""


def archive():
    # Presence in another year is a repetition check, never a second witness.
    past = defaultdict(int)
    totals = {}
    for year, key in enumerate(
        ["q6", "q10", "q9", "q8", "q7", "q5", "q4", "q3", "q2", "q1"]
    ):
        f = fetch(key, manifest[key])
        pairs = set()
        records = {}
        with f.open(encoding="utf-8-sig", errors="replace", newline="") as h:
            reader = csv.reader(h)
            header = next(reader)
            if header[0].strip() != "WasteProcessorId":
                header = next(reader)
            assert (
                header[16].strip() == "FacilityLicence"
                and header[20].strip() == "TotalTonnes"
            )
            for r in reader:
                if len(r) < 21 or not r[0].isdigit():
                    continue
                k = int(r[2]) or -int(r[0])
                if (
                    k in records
                    or float(
                        r[20].replace(",", "").strip()
                        if r[20].strip() not in ("", "-")
                        else 0
                    )
                    <= 0
                ):
                    continue
                records[k] = (
                    r[4].strip(),
                    int(r[3]) or -int(r[0]),
                    identity(r[16], r[15].upper().replace(" ", "")),
                    r[8].strip(),
                )
        for k, (a, p, dest, stream) in records.items():
            if not dest:
                continue
            source = "" if k < 0 else records.get(p, ("", "", "", ""))[2]
            if k > 0 and not source:
                continue
            pairs.add((a, source, dest, stream))
        totals[2014 + year] = len(pairs)
        for pair in pairs:
            past[pair] |= 1 << year
    print("Archived pairs", totals, flush=True)
    return past


def published():
    # Only explicit permit identifiers on GOV.UK publications. Discard ambiguous pages.
    found = defaultdict(list)
    search = manifest["search"]
    pages = {}
    for offset in range(0, 10000, 500):
        obj = json.loads(
            fetch("issued" + str(offset), search + "&start=" + str(offset)).read_text()
        )
        for r in obj["results"]:
            pages[r["link"]] = r
        if offset + 500 >= obj["total"]:
            break
    wanted = set()
    with (raw / "q100").open(encoding="utf-8-sig", errors="replace") as f:
        for row in csv.reader(f):
            if len(row) > 16:
                wanted.add(row[15].strip().upper().replace(" ", ""))
    for path, r in pages.items():
        if (
            not path.startswith("/government/publications/")
            or "permit issued" not in r["title"].lower()
        ):
            continue
        hit = postal.search(r["title"].upper())
        if not hit:
            continue
        pc = hit[0].replace(" ", "")
        codes = ids(r["title"])
        if not codes and pc in wanted:
            detail = json.loads(
                fetch(
                    "pub/" + path.split("/")[-1] + ".json",
                    "https://www.gov.uk/api/content" + path,
                ).read_text()
            )["details"]
            names = " ".join(
                str(a.get("title", "")) + " " + str(a.get("url", "")).replace("_", " ")
                for a in detail.get("attachments", [])
            )
            codes = ids(names)
        if len(codes) == 1:
            found[codes[0]].append((pc, path, r["public_timestamp"][:10]))
    print("Permit publications", len(pages), len(found), flush=True)
    return found


def fuel():
    from python_calamine import CalamineWorkbook

    z = zipfile.ZipFile(fetch("ship2", manifest["ship2"]))
    workbooks = [
        z.read(next(i for i in z.namelist() if "2024.Notifier" in i)),
        fetch("ship1", manifest["ship1"]).read_bytes(),
    ]
    names = {
        "The Netherlands": "NL",
        "Netherlands": "NL",
        "Sweden": "SE",
        "Germany": "DE",
        "Denmark": "DK",
        "Finland": "FI",
        "Norway": "NO",
        "Belgium": "BE",
        "France": "FR",
        "Latvia": "LV",
        "Ireland": "IE",
        "Portugal": "PT",
        "Spain": "ES",
        "Turkey": "TR",
        "Estonia": "EE",
        "Poland": "PL",
        "Cyprus": "CY",
        "Italy": "IT",
        "Greece": "GR",
    }
    totals = Counter()
    for book in workbooks:
        sheet = CalamineWorkbook.from_filelike(io.BytesIO(book)).get_sheet_by_index(
            0, load_merged_cells=False
        )
        for date, notifier, kind, country, amount in sheet.iter_rows():
            if not hasattr(date, "year") or not (
                202404 <= date.year * 100 + date.month <= 202503
            ):
                continue
            if country.strip() in names:
                totals[names[country.strip()]] += round(amount * 1000)
    return totals


accounts = {
    ("Birmingham City Council", "WP3239SJ"): "tyseley",
    ("West London Waste Authority", "ZP3937KL"): "avonmouth",
    ("Merseyside WDA (MBC)", "XP3436WB"): "wilton",
    ("Leeds City Council MBC", "GP3334CX"): "leeds",
    ("Lincolnshire County Council", "FP3739FS"): "lincoln",
    ("Suffolk County Council", "WP3438HZ"): "suffolk",
}
streamid = ["2", "1", "3", "4", "6", "5"]


def business(v):
    return re.sub(
        r"[^A-Z0-9]",
        "",
        re.sub(r"\b(LIMITED|LTD|PLC|THE|LLP)\b", "", v.upper().replace("&", "AND")),
    )


def registers():
    # Match facility names or identifiers alongside a full postcode. Never assign
    # a site from a postcode or company name in isolation.
    industrial = defaultdict(list)
    with fetch("prtrfile", manifest["prtr"]).open(
        encoding="utf-8-sig", errors="replace", newline=""
    ) as f:
        for row in list(csv.reader(f))[1:]:
            pc = row[8].upper().replace(" ", "")
            if not postal.fullmatch(pc):
                continue
            codes = ids(row[0] + " " + row[4])
            industrial[pc].append(
                (row[0], codes, business(row[3]), row[4], row[9], row[10])
            )
    processors = defaultdict(set)
    offices = defaultdict(set)
    with fetch("pkgnewfile", manifest["pkg"]).open(
        encoding="utf-8-sig", errors="replace", newline=""
    ) as f:
        for row in list(csv.reader(f))[1:]:
            name = business(row[1])
            if len(name) < 4:
                continue
            for idx, table in [(4, offices), (8, processors)]:
                if idx == 8 and row[0] != "Reprocessor":
                    continue
                for hit in postal.findall(row[idx].upper()):
                    table[name].add(hit.replace(" ", ""))
    return industrial, processors, offices


def attach(w, data):
    industrial, processors, offices = registers()
    keyed = defaultdict(list)
    for pc0, values in industrial.items():
        for row in values:
            for code in row[1]:
                keyed[code].append((pc0, row))
    lookup = published()
    past = archive()
    info = []
    identities = []
    for site, (name, kind, address, pc, lic, cc) in enumerate(w["stops"]):
        ident = identity(lic, pc) if not cc else ""
        identities.append(ident)
        path = date = ""
        risk = ""
        if office.search(address + " " + name):
            risk = "office"
        elif (
            re.search("exporter|broker|dealer", kind, re.I)
            or "UNKNOWN POINT OF EXPORT" in address.upper()
        ):
            risk = "broker"
        if cc == "CN":
            risk = "china"
        if ident:
            notices = sorted(lookup.get(ident, []), key=lambda p: p[2])
            same = [n for n in notices if n[0] == pc]
            if same:
                _, path, date = same[-1]
            elif notices:
                _, path, date = notices[-1]
                if postal.fullmatch(pc):
                    risk = "postcode"
        if ident == "BP3537VX" and pc == "B461DA":
            path = "/government/publications/b46-1da-environmental-permit-issued"
        prtr = pack = ""
        if not cc and postal.fullmatch(pc):
            firm = business(name)
            matches = [
                r
                for r in industrial.get(pc, [])
                if (ident and ident in r[1])
                or (
                    len(firm) >= 6
                    and firm == r[2]
                    and not (ident and r[1] and ident not in r[1])
                )
            ]
            if len(matches) == 1:
                row = matches[0]
                prtr = row[0]
                xy = data["sites"][site]
                if ident and ident in row[1] and len(xy) > 4 and not risk:
                    x, y = map(float, row[4:6])
                    if abs(x - xy[4]) < 0.05 and abs(y - xy[5]) < 0.035:
                        xy[4:] = [x, y, "UK PRTR site"]
            if pc in processors.get(firm, set()):
                pack = "site"
            elif pc in offices.get(firm, set()):
                pack = "office"
                if not risk and not prtr and not path and not ident:
                    risk = "office"
        # A national ID and operator can recover a point when the return's postcode is unusable.
        # Keep a mismatch warning visible. Do not silently relocate mapped addresses.
        xy = data["sites"][site]
        if (
            not cc
            and len(xy) == 4
            and len(keyed[ident]) == 1
            and risk in ("", "postcode")
        ):
            target, row = keyed[ident][0]
            if (
                len(business(name)) >= 6
                and business(name) == row[2]
                and len(row[1]) == 1
            ):
                x, y = map(float, row[4:6])
                if -9 < x < 2.2 and 49 < y < 61:
                    prtr = row[0]
                    xy[3] = target[:-3]
                    xy.extend([x, y, "UK PRTR fallback"])
                    risk = "fallback"
        info.append([ident.split("-")[0], risk, path, date, prtr, pack])
    data["evidence"] = info
    data["fuel"] = fuel()
    for a, point, records in data["authorities"]:
        for j, r in enumerate(records):
            parent, k, kg, s, act, _, _, quarters = r
            src = identities[records[parent][1]] if parent >= 0 else ""
            ref = identities[k]
            years = (
                past.get((a, src, ref, streamid[s]), 0)
                if ref and (parent < 0 or src)
                else 0
            )
            r.extend([years])
            if ref == "BP3537VX" and a == "Cornwall" and parent == -1 and s == 5:
                r.append("cornwall")
            elif (
                a == "Cornwall"
                and parent == -1
                and ref == "GP3433GH"
                and s == 5
                and "Incineration" in w["stops"][k][1]
            ):
                r.append("cerc")
            elif (
                a
                in [
                    "Sutton LB",
                    "Croydon LB",
                    "Merton LB",
                    "Royal Borough of Kingston upon Thames",
                ]
                and ref == "VP3039SW"
                and parent == -1
                and s == 5
            ):
                r.append("beddington")
            elif parent == -1 and s == 5 and (a, ref) in accounts:
                r.append(accounts[a, ref])
            elif (
                a
                in [
                    "Harrow LB",
                    "Hounslow LB",
                    "Brent LB",
                    "Hillingdon LB",
                    "Ealing LB",
                    "Richmond upon Thames LB",
                ]
                and ref == "AB3307LK"
                and parent == -1
                and s == 2
            ):
                r.append("west")
    print(
        "Site records with a permit publication",
        sum(bool(i[2]) for i in info),
        flush=True,
    )
    attach_publications(w["stops"], data)
    return data


def attach_publications(stops, data):
    """Fail closed if a new edition changes any manually reviewed record."""
    catalog = json.loads((here / "route_evidence.json").read_text())
    by_name = {a: rows for a, _, rows in data["authorities"]}
    citations = defaultdict(list)
    publications = {}
    for key, entry in catalog.items():
        rows = entry.pop("rows")
        if not entry["url"].startswith("https://") or not rows:
            raise ValueError(f"Missing publication for {key}")
        publications[key] = entry
        for expected in rows:
            a, j = expected[:2]
            records = by_name[a]
            parent, k, kg, stream = records[j][:4]
            name, kind, _, pc = stops[k][:4]
            actual = [a, j, parent, stream, name, pc, kind, kg]
            if parent >= 0:
                sender = stops[records[parent][1]]
                actual.extend([sender[0], sender[3]])
            if expected != actual:
                raise ValueError(f"Review source {key} again for {a} step {j}")
            citations[f"{a}|{j}"].append(key)
    data["publications"] = publications
    data["citations"] = citations
