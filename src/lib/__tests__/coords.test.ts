import { describe, expect, it } from 'vitest';
import { cornerAngles, crossingEdges, parseLocation, snapSquare } from '../coords';

describe('parseLocation', () => {
  const near = (r: { lat: number; lon: number } | null, lat: number, lon: number) => {
    expect(r).not.toBeNull();
    expect(r!.lat).toBeCloseTo(lat, 4);
    expect(r!.lon).toBeCloseTo(lon, 4);
  };
  it('reads plain decimal pairs, either order', () => {
    near(parseLocation('17.4123, 78.3456'), 17.4123, 78.3456);
    near(parseLocation('151.2093 -33.8688'), -33.8688, 151.2093); // first value cannot be a latitude
    near(parseLocation('-33.86,151.2'), -33.86, 151.2);
  });
  it('reads degrees-minutes-seconds with hemispheres', () => {
    near(parseLocation(`17°24'44.3"N 78°21'02.1"E`), 17 + 24 / 60 + 44.3 / 3600, 78 + 21 / 60 + 2.1 / 3600);
    near(parseLocation(`78°21'02.1"E 17°24'44.3"N`), 17 + 24 / 60 + 44.3 / 3600, 78 + 21 / 60 + 2.1 / 3600);
    near(parseLocation(`12°58'S 77°35'W`), -(12 + 58 / 60), -(77 + 35 / 60));
  });
  it('reads map links, preferring the pin over the viewport', () => {
    near(parseLocation('https://www.google.com/maps/place/X/@17.40,78.30,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d17.4123!4d78.3456'), 17.4123, 78.3456);
    near(parseLocation('https://www.google.com/maps/@17.4,78.3,15z'), 17.4, 78.3);
    near(parseLocation('https://maps.google.com/?q=17.41,78.35'), 17.41, 78.35);
    near(parseLocation('https://www.openstreetmap.org/?mlat=17.41&mlon=78.35#map=17/17.41/78.35'), 17.41, 78.35);
  });
  it('rejects junk', () => {
    expect(parseLocation('')).toBeNull();
    expect(parseLocation('Shankarpally')).toBeNull();
    expect(parseLocation('200, 300')).toBeNull();
  });
});

describe('boundary helpers', () => {
  it('snaps a nearly perpendicular edge to exactly 90°', () => {
    const p = snapSquare({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 104, y: 60 });
    expect(p.x).toBeCloseTo(100, 6);
    expect(p.y).toBeCloseTo(60, 6);
  });
  it('leaves clearly oblique edges alone', () => {
    expect(snapSquare({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 140, y: 60 })).toEqual({ x: 140, y: 60 });
  });
  it('finds crossing edges in a bow-tie and none in a square', () => {
    expect(crossingEdges([{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 0 }, { x: 0, y: 10 }])).toEqual([0, 2]);
    expect(crossingEdges([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }])).toEqual([]);
  });
  it('measures corner angles', () => {
    expect(cornerAngles([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]).map(Math.round)).toEqual([90, 90, 90, 90]);
  });
});
