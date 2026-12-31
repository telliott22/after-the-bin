"""Revisit the cited public pages for manual review. Never change route grades."""

import csv
import hashlib
import json
from pathlib import Path
import sys
import time
from urllib.parse import urldefrag, urlsplit

import requests

here = Path(__file__).resolve().parent
cache = here.parent / ".cache" / "reports"
catalog = json.loads((here / "route_evidence.json").read_text())


def fetch(url):
    with requests.get(
        url,
        headers={"User-Agent": "AfterTheBinResearch/1.0 (+https://github.com/telliott22/after-the-bin)"},
        timeout=25,
        stream=True,
    ) as response:
        response.raise_for_status()
        body = bytearray()
        for block in response.iter_content(65536):
            body.extend(block)
            if len(body) > 24_000_000:
                raise ValueError("File exceeds 24 MB")
    if body.startswith(b"%PDF"):
        ext = "pdf"
    elif "html" in response.headers.get("Content-Type", "").lower():
        if ".pdf" in url.lower() or "download=1" in url:
            raise ValueError("Expected PDF. Check the publication link")
        ext = "html"
    else:
        raise ValueError("Unexpected content type")
    key = hashlib.sha256(body).hexdigest()
    filename = cache / f"{key}.{ext}"
    filename.write_bytes(body)
    return filename.name


def main():
    cache.mkdir(parents=True, exist_ok=True)
    links = {}
    for key, entry in catalog.items():
        links.setdefault(urldefrag(entry["url"]).url, []).append(key)
    out = csv.writer(sys.stdout)
    out.writerow(["publication_ids", "url", "cached_copy", "error"])
    last = {}
    for url, ids in links.items():
        domain = urlsplit(url).netloc
        if domain in last:
            time.sleep(max(0, 2 - (time.monotonic() - last[domain])))
        try:
            out.writerow([" ".join(ids), url, fetch(url), ""])
        except (requests.RequestException, ValueError) as err:
            out.writerow([" ".join(ids), url, "", str(err)])
        last[domain] = time.monotonic()


if __name__ == "__main__":
    main()
