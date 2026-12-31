"""Public inputs only. The site does not read local atlas snapshots."""

from pathlib import Path
import os, json, requests

root = Path(__file__).resolve().parents[1]
raw = Path(os.environ.get("BIN_CACHE", root / ".cache"))
sources = {
    "q100": "https://s3.eu-west-1.amazonaws.com/data.defra.gov.uk/Waste/Q100+Waste+Collectink+data+England+2024-25.csv",
    "gb": "https://download.geonames.org/export/zip/GB_full.csv.zip",
    "cities1000.zip": "https://download.geonames.org/export/dump/cities1000.zip",
    "world": "https://naturalearth.s3.amazonaws.com/50m_cultural/ne_50m_admin_0_countries.zip",
    "lad": "https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_December_2024_Boundaries_UK_BGC/FeatureServer/0/query?where=1%3D1&outFields=*&outSR=4326&maxAllowableOffset=0.005&f=geojson",
}


def read(key):
    return json.loads((raw / key).read_bytes())


def acquire():
    raw.mkdir(exist_ok=True, parents=True)
    for name, url in sources.items():
        path = raw / name
        if path.exists():
            continue
        print("Fetching", name, flush=True)
        response = requests.get(url, timeout=150)
        response.raise_for_status()
        path.write_bytes(response.content)
