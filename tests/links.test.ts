// Links printed in the book and shared by readers can't be fixed later. These tests pin them:
// if one fails, the change broke links that are already out in the world.

import { describe, expect, it } from 'vitest';
import { decodeCircuit, encodeCircuit } from '../src/codec';
import { addressFor, readLocation } from '../src/links';
import { PRESETS, presetById } from '../src/presets';

/** Every example id the book may print as ?ex=…, with the circuit it must open. */
const PINNED: Record<string, string> = {
  twoH: '1/h0/h0',
  interferometer: '1/h0/rz0_1.047198/h0',
  bell: '2/h0/x1c0',
  ghz: '3/h0/x1c0/x2c1',
  bomb: '1/h0/m0/h0/m0',
  paths32: '5/h0,h1,h2,h3,h4/z1,z2,z4/h0,h1,h2,h3,h4',
  deutschJozsa: '5/x4/h0,h1,h2,h3,h4/x4c0/x4c2/x4c3/h0,h1,h2,h3/m0,m1,m2,m3',
  bernsteinVazirani: '7/x6/h0,h1,h2,h3,h4,h5,h6/x6c0/x6c2/x6c3/x6c5/h0,h1,h2,h3,h4,h5/m0,m1,m2,m3,m4,m5',
  grover2: '2/h0,h1/z1c0/h0,h1/z0,z1/z1c0/h0,h1',
  grover3: '3/h0,h1,h2/x1/z2c01/x1/h0,h1,h2/x0,x1,x2/z2c01/x0,x1,x2/h0,h1,h2/x1/z2c01/x1/h0,h1,h2/x0,x1,x2/z2c01/x0,x1,x2/h0,h1,h2',
  qft3: '3/x0,h2/h2/s1c2/t0c2/h1/s0c1/h0/sw02',
  teleport: '3/ry0_2.094395,h1/x2c1/x1c0/h0/m0,m1/x2c1/z2c0',
};

describe('printed links keep working', () => {
  it('every pinned example id still exists and opens the same circuit', () => {
    for (const [id, code] of Object.entries(PINNED)) {
      const start = readLocation(`?ex=${id}&lang=ru`, '', 'grover2');
      expect(start.bad, id).toBe(false);
      expect(start.presetId, id).toBe(id);
      expect(encodeCircuit(start.circuit), id).toBe(code);
    }
  });

  it('every pinned circuit string still decodes to the same circuit', () => {
    for (const [id, code] of Object.entries(PINNED)) {
      const c = decodeCircuit(code);
      expect(c, id).not.toBeNull();
      expect(encodeCircuit(c!), id).toBe(code);
    }
  });

  it('every example is pinned, so a new one gets a frozen link too', () => {
    expect(Object.keys(PINNED).sort()).toEqual(PRESETS.map((p) => p.id).sort());
  });
});

/** Circuits the book links to directly by hash, not as an example. */
const PINNED_HASHES = ['1/h0/z0/h0'];

describe('printed circuit links keep working', () => {
  it('decode to the same circuit', () => {
    for (const code of PINNED_HASHES) {
      const s = readLocation('?lang=en', '#' + code, 'grover2');
      expect(s.bad, code).toBe(false);
      expect(encodeCircuit(s.circuit), code).toBe(code);
    }
  });
});

describe('reading the address', () => {
  it('opens an example in the language the link asks for', () => {
    const s = readLocation('?ex=bell&lang=es', '', 'grover2');
    expect(s).toMatchObject({ presetId: 'bell', lang: 'es', bad: false });
  });

  it('lets an edited circuit in the hash win over the example, and drops its title', () => {
    const s = readLocation('?ex=bell', '#2/h0', 'grover2');
    expect(encodeCircuit(s.circuit)).toBe('2/h0');
    expect(s.presetId).toBeNull();
  });

  it('keeps the example title while the hash is still that example (a reload)', () => {
    const s = readLocation('?ex=bell', '#' + PINNED.bell, 'grover2');
    expect(s.presetId).toBe('bell');
  });

  it('forgives punctuation copied from the end of a printed sentence', () => {
    expect(readLocation('?ex=bell&lang=es;', '', 'grover2')).toMatchObject({ presetId: 'bell', lang: 'es', bad: false });
    expect(readLocation('?ex=bell.', '', 'grover2')).toMatchObject({ presetId: 'bell', bad: false });
    expect(encodeCircuit(readLocation('?lang=ru', '#1/h0/z0/h0.', 'grover2').circuit)).toBe('1/h0/z0/h0');
  });

  it('ignores an unknown language and flags an unknown example', () => {
    expect(readLocation('?lang=de', '', 'grover2').lang).toBeNull();
    const s = readLocation('?ex=nope', '', 'grover2');
    expect(s).toMatchObject({ presetId: 'grover2', bad: true });
  });

  it('writes back what it reads', () => {
    const bell = presetById('bell')!.make();
    const address = addressFor(bell, 'bell', 'ru');
    expect(address).toBe('?ex=bell&lang=ru#2/h0/x1c0');
    const [search, hash] = [address.slice(0, address.indexOf('#')), address.slice(address.indexOf('#'))];
    expect(readLocation(search, hash, 'grover2')).toMatchObject({ presetId: 'bell', lang: 'ru', bad: false });
  });
});
