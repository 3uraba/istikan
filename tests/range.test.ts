import { describe, expect, it } from 'vitest';
import { byteRange } from '../src/lib/range';

describe('byteRange', () => {
  it('gives the bytes asked for', () => {
    expect(byteRange('bytes=0-1', 100)).toEqual([0, 1]); // Safari's first question
    expect(byteRange('bytes=0-', 100)).toEqual([0, 99]); // Chrome's
    expect(byteRange('bytes=40-', 100)).toEqual([40, 99]);
    expect(byteRange('bytes=-10', 100)).toEqual([90, 99]);
    expect(byteRange('bytes=50-500', 100)).toEqual([50, 99]);
  });
  it('gives the whole clip when there is no usable range', () => {
    for (const h of [null, '', 'bytes=-', 'bytes=0-1,5-6', 'bytes=200-', 'bytes=9-3']) expect(byteRange(h, 100)).toBeNull();
  });
});
