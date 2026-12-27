import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { hasSatellite, patchGeometry } from "../../src/overlay/intro/course3d";
import meta from "../../src/overlay/intro/satellite.json";
import { VENUES } from "../../src/lib/venues";

describe("satellite pictures", () => {
  it("each venue's pictures are centred on it, each 4x closer than the one before", () => {
    for (const [id, patches] of Object.entries(meta)) {
      const v = VENUES.find((x) => x.id === id)!;
      expect(hasSatellite(id)).toBe(true);
      patches.forEach((p, i) => {
        expect(Math.abs((p.west + p.east) / 2 - v.lon)).toBeLessThan((p.east - p.west) / 2048); // within a pixel
        expect(p.south).toBeLessThan(v.lat);
        expect(p.north).toBeGreaterThan(v.lat);
        if (i) expect((patches[i - 1].east - patches[i - 1].west) / (p.east - p.west)).toBeCloseTo(4, 3);
      });
    }
    expect(hasSatellite("kyoto")).toBe(false);
  });
  it("a picture's rows are placed like map tiles (Web Mercator), not evenly in degrees", () => {
    const b = { west: 100, east: 180, south: 0, north: 66.51326 }; // one zoom-2 tile and a bit: its middle row is at 40.98°N
    const g = patchGeometry(b, (lon, lat) => new Vector3(lon, lat, 0), true, 2, 2);
    const pos = g.getAttribute("position"), uv = g.getAttribute("uv");
    expect([pos.getX(0), pos.getY(0), uv.getX(0), uv.getY(0)]).toEqual([100, 0, 0, 0]); // south-west corner first
    expect(pos.getY(4)).toBeCloseTo(40.98, 1);
    expect(pos.getY(8)).toBeCloseTo(66.51326, 4);
    expect(patchGeometry(b, (lon, lat) => new Vector3(lon, lat, 0), false, 2, 2).getAttribute("position").getY(4)).toBeCloseTo(33.257, 2);
  });
});
