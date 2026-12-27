"""Satellite and aerial pictures for the course scene's dive from the globe down to a venue.

    python3 scripts/venues/build_satellite.py nakayama [tokyo ...]   # needs Pillow
    python3 scripts/venues/build_satellite.py --globe                 # the whole-earth picture, once

Per venue it writes public/sat/<id>/z<zoom>.webp: square pictures (SIZE px) centred on the venue, one per zoom
level in ZOOMS (each 4x closer than the one before), and their corners (degrees) into src/overlay/intro/satellite.json.
The scene lays them over each other, on the globe and then flat under the course.

Sources (credit them on screen while they show):
- zoom 14-18: GSI Japan seamless aerial photos, zoom 9-13: GSI Landsat mosaic of Japan
  (https://maps.gsi.go.jp/development/ichiran.html: "国土地理院"; for 9-13 also "Landsat8画像（GSI,TSIC,GEO Grid/AIST）,
  Landsat8画像（courtesy of the U.S. Geological Survey）, 海底地形（GEBCO）");
- zoom 8 and wider, and the globe: NASA Blue Marble (GIBS).
"""
import io, json, math, sys, urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SIZE, ZOOMS = 2048, [5, 7, 9, 11, 13, 15, 17]
GSI = "https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg"
NASA = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg"
GLOBE = ("https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0"
         "&LAYERS=BlueMarble_ShadedRelief_Bathymetry&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=4096&HEIGHT=2048&FORMAT=image/jpeg")


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "venue-builder"})
    return Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=60).read())).convert("RGB")


def pixel(lat, lon, z):
    n = 256 * 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def lonlat(x, y, z):
    n = 256 * 2 ** z
    return x / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))


def patch(lat, lon, z):
    cx, cy = pixel(lat, lon, z)
    x0, y0 = round(cx - SIZE / 2), round(cy - SIZE / 2)
    img = Image.new("RGB", (SIZE, SIZE))
    for tx in range(x0 // 256, (x0 + SIZE - 1) // 256 + 1):
        for ty in range(y0 // 256, (y0 + SIZE - 1) // 256 + 1):
            img.paste(get((GSI if z > 8 else NASA).format(z=z, x=tx % 2 ** z, y=ty)), (tx * 256 - x0, ty * 256 - y0))
    west, north = lonlat(x0, y0, z)
    east, south = lonlat(x0 + SIZE, y0 + SIZE, z)
    return img, {"z": z, "west": round(west, 6), "east": round(east, 6), "south": round(south, 6), "north": round(north, 6)}


def main():
    out = ROOT / "public" / "sat"
    meta_file = ROOT / "src" / "overlay" / "intro" / "satellite.json"
    meta = json.loads(meta_file.read_text()) if meta_file.exists() else {}
    for vid in sys.argv[1:]:
        if vid == "--globe":
            get(GLOBE).save(out / "globe.jpg", quality=82)
            continue
        v = json.loads((ROOT / "src" / "venues" / f"{vid}.json").read_text())
        (out / vid).mkdir(parents=True, exist_ok=True)
        meta[vid] = []
        for z in ZOOMS:
            img, m = patch(v["lat"], v["lon"], z)
            img.save(out / vid / f"z{z}.webp", quality=78, method=6)
            meta[vid].append(m)
            print(vid, z, f"{(out / vid / f'z{z}.webp').stat().st_size / 1024:.0f} KB")
    meta_file.write_text(json.dumps(meta, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
