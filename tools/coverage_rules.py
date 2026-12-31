"""Reconcile the reported flow tree without assigning any input kilogram twice."""

from collections import defaultdict, Counter
import io, re, unicodedata, zipfile
from inputs import raw

# Stable indices in the score table and the per-branch ledger.
DOMESTIC, ABROAD, LOSS, PARTIAL, UNKNOWN, REVIEW = range(6)
GENERIC = {"EU", "nonEU", "abroad", ""}
END_TYPES = {
    "Reprocessor - recycling",
    "Reuse",
    "Windrow or other composting",
    "In vessel composting",
    "Anaerobic or Aerobic Digestion Segregated",
    "Incineration with energy recovery",
    "Incineration without energy recovery",
    "Advanced thermal treatment",
}


def norm(s):
    return " ".join(
        re.findall(
            "[a-z0-9]+",
            unicodedata.normalize("NFKD", s.lower()).encode("ascii", "ignore").decode(),
        )
    )


def localities(data):
    labels = {
        norm(a[0]): k for k, a in data["world"].items() if len(k) == 2 and k != "GB"
    }
    labels.update(
        {
            "turkiye": "TR",
            "turkey": "TR",
            "holland": "NL",
            "south korea": "KR",
            "the netherlands": "NL",
            "united states": "US",
            "taiwan": "TW",
            "uae": "AE",
            "vietnam": "VN",
        }
    )
    # Avoid lexical matches to companies, urban names or references to UK exporters.
    explicit = re.compile(
        r"\b(?:export|export to|exported to) (?:to )?("
        + "|".join(sorted(labels, key=len, reverse=True))
        + r")\b"
    )
    final = re.compile(r"\b(" + "|".join(sorted(labels, key=len, reverse=True)) + r")$")
    codes = set()
    for rec in data["stops"]:
        n, t, a, p, l, c = rec
        if not c:
            continue
        s = norm(
            a.replace("EUExport", "EU Export").replace("EuropeExport", "Europe Export")
        )
        if c in GENERIC:
            choices = {
                labels[match[1]]
                for pattern in (explicit, final)
                for match in pattern.finditer(s)
                if match[1] != "georgia"
            }
            if len(choices) == 1 and "europe china" not in s:
                c = choices.pop()
            if "oosterhorn 38" in s and "farmsum" in s:
                c = "NL"
            if "helmstedt" in s and "schoninger" in s:
                c = "DE"
            if "oslonorway" in s and "klemetsrud" in s:
                c = "NO"
            if "netherlands3196" in s and "rotterdam" in s:
                c = "NL"
            rec[5] = c
        codes.add(c)
    gaz = defaultdict(lambda: defaultdict(dict))
    with zipfile.ZipFile(raw / "cities1000.zip") as z:
        for line in io.TextIOWrapper(z.open("cities1000.txt")):
            r = line.split("\t")
            if r[8] not in codes:
                continue
            for name in set([r[1], r[2]]):
                gaz[r[8]][norm(name)][r[0]] = [
                    r[2],
                    round(float(r[5]), 4),
                    round(float(r[4]), 4),
                    "town",
                ]
    points = {}
    ignored = set(
        "paper mill plant industrial east west north south mills company highway road port hill village industrial area zone national district ltd limited state city export group green cross park international new market steel card waste recycling station main turkey india".split()
    )
    for i, (n, t, a, p, l, c) in enumerate(data["stops"]):
        if c in GENERIC:
            continue
        s = norm(a)
        if c == "NL" and "kranssteenweg 2 " in s and "farmsum" in s:
            points[i] = ["Farmsum", 6.97433023, 53.29412, "BAG address"]
            continue
        if c == "NL" and "oosterhorn 38" in s and "farmsum" in s:
            points[i] = ["Farmsum", 6.98828407, 53.30903577, "BAG address"]
            continue
        # Accept a single unambiguous exact place token or phrase per country.
        hits = {}
        tokens = s.split()
        for width in [4, 3, 2, 1]:
            for j in range(len(tokens) - width + 1):
                name = " ".join(tokens[j : j + width])
                if re.search(
                    r"\b"
                    + re.escape(name)
                    + r" (main road|road|highway|street|lane)\b",
                    s,
                ):
                    continue
                if len(name) < 4 or name in ignored or name in labels or name.isdigit():
                    continue
                if any((" " + name + " ") in (" " + longer + " ") for longer in hits):
                    continue
                items = gaz[c].get(name, {})
                if len(items) == 1:
                    hits[name] = next(iter(items.values()))
        if len(hits) == 1:
            points[i] = next(iter(hits.values()))
        if c == "CN" and "changshu" in hits:
            points[i] = hits["changshu"]
        if c == "IN" and "amritsar" in hits and "khanna paper" in s:
            points[i] = hits["amritsar"]
        if (
            c == "IN"
            and "vapi" in hits
            and ("agarwal industries" in s or "gayatrishakti" in s)
        ):
            points[i] = hits["vapi"]
        if c == "IN" and "wankaner" in hits and ("diyan paper" in s or "edicon" in s):
            points[i] = hits["wankaner"]
    return points


def evidence(site, point):
    n, t, addr, p, lic, c = site
    # Require a located, identified receiver, not simply a region or trading name.
    if "Exporter" in t or "UNKNOWN POINT OF EXPORT" in addr.upper():
        return False
    if c:
        if c in GENERIC:
            return False
        rest = re.sub(
            "^facility outside the uk(?: and not within the eu| but within the eu| and not within europe| but within europe)?",
            "",
            norm(addr),
        )
        rest = re.sub(r"^\s*export (?:to )?\w+ ", "", rest)
        return bool(
            point
            and (
                point[3] == "BAG address"
                or (
                    len(rest.split()) >= 5
                    and re.search(
                        r"\d|paper|mill|factory|recycl|ltd|gmbh|corp|industr|plast|kraft|sarl|company",
                        rest,
                    )
                )
            )
        )
    valid = bool(re.fullmatch(r"[A-Z]{1,2}\d[A-Z0-9]?\d[A-Z]{2}", p))
    name = norm(n) not in (
        "",
        "other exempt",
        "unknown",
        "various",
        "multiple",
        "other",
        "not known",
        "not specified",
        "n a",
    )
    return valid and (
        name or bool(re.search(r"\b[A-Z]{2}\d{4}[A-Z]{2}\b", lic.upper()))
    )


def enrich(w):
    pts = localities(w)
    w["pins"] = pts
    classified = [evidence(s, pts.get(i)) for i, s in enumerate(w["stops"])]
    summary = {}
    ledger = {}
    audit = Counter()
    for a, rows in w["forest"].items():
        children = defaultdict(list)
        monthly = defaultdict(lambda: [0] * 6)
        for r in rows:
            children[r[1]].append(r)

        def walk(r, kg, prev=None):
            id, _, k, rawkg, action = r[:5]
            nexts = children[id]
            t = w["stops"][k][1]
            if not kg:
                return
            if nexts:
                total = sum(x[3] for x in nexts)
                if total > kg:
                    # Largest-remainder distribution caps each branch at the assigned parent mass.
                    parts = [divmod(kg * x[3], total) for x in nexts]
                    assigned = [p[0] for p in parts]
                    for j in sorted(range(len(parts)), key=lambda i: -parts[i][1])[
                        : kg - sum(assigned)
                    ]:
                        assigned[j] += 1
                    audit["scaled"] += 1
                else:
                    assigned = [x[3] for x in nexts]
                if total < kg:
                    record(r, kg - total, UNKNOWN, k, "Unallocated balance")
                for x, v in zip(nexts, assigned):
                    walk(x, v, k)
                return
            facility = prev if t in ("", "Final Destination") else k
            site = w["stops"][facility]
            country = site[5]
            ft = site[1]
            loss = action in ("Process loss", "Moisture loss")
            end = t == "Final Destination" or "landfill" in t.lower() or loss
            if not end or action == "Treatment unknown":
                bucket = UNKNOWN
            elif country == "CN":
                bucket = REVIEW
            elif not classified[facility] or (
                not loss and ft not in END_TYPES and "landfill" not in ft.lower()
            ):
                bucket = PARTIAL
            elif loss:
                bucket = LOSS
            else:
                bucket = ABROAD if country else DOMESTIC
            record(
                r, kg, bucket, facility, action if t in ("", "Final Destination") else t
            )

        def record(r, v, b, fac, why):
            assert r[0] not in ledger
            ledger[r[0]] = [b, v, fac, why]
            totals[b] += v

        for root in children[0]:
            totals = [0] * 6
            walk(root, root[3])
            assert sum(totals) == root[3]
            stream = (
                root[8][0]
                if root[8][0]
                in (
                    "Food waste",
                    "Garden waste",
                    "Mixed recycling",
                    "Residual waste",
                    "Food & garden",
                )
                else "Separate recycling"
            )
            group = monthly[root[7], stream]
            for i, v in enumerate(totals):
                group[i] += v
            root[9:] = [stream, totals]
        summary[a] = [[q, stream, *counts] for (q, stream), counts in monthly.items()]
    w["audit"] = summary
    w["ledger"] = ledger
    print("Localities", len(pts), "ledger", len(ledger), audit)
    return w
