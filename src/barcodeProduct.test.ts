import { expect, it, vi } from 'vitest';
import { expandUpcE, lookupProduct, lookupScannedProduct } from './barcodeProduct';

it.each([
  ['04252614', '042100005264'],
  ['01234531', '012300000451'],
  ['01234543', '012340000053'],
  ['01234565', '012345000065'],
])('expands UPC-E %s to UPC-A %s', (compressed, expanded) => {
  expect(expandUpcE(compressed)).toBe(expanded);
});

it('rejects missing or invalid UPC-E input', () => {
  expect(expandUpcE('')).toBeNull();
  expect(expandUpcE('24252614')).toBeNull();
  expect(expandUpcE('0425261')).toBeNull();
});

it('tries the expanded UPC-A first and falls back to the scanned UPC-E', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ product: { product_name: 'Milk' } })));
  await expect(lookupScannedProduct('04252614', true, undefined, request)).resolves.toBe('Milk');
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[0][0]).toContain('/042100005264.json');
  expect(request.mock.calls[1][0]).toContain('/04252614.json');
});

it('does not look up the raw UPC-E if the expanded code matches', async () => {
  const request = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ product: { product_name: 'Milk' } })));
  await expect(lookupScannedProduct('04252614', true, undefined, request)).resolves.toBe('Milk');
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][0]).toContain('/042100005264.json');
});

it('queries an EAN-8 without expanding it and propagates lookup errors', async () => {
  const request = vi.fn<typeof fetch>(async () => new Response(null, { status: 503 }));
  await expect(lookupScannedProduct('04252614', false, undefined, request)).rejects.toThrow('Open Food Facts is unavailable.');
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][0]).toContain('/04252614.json');
});

it('preserves the UPC exactly and reads the Open Food Facts product name', async () => {
  const request = vi.fn(async () => new Response(JSON.stringify({
    product: { product_name: ' Porridge oats ', product_name_en: '' },
  })));
  const signal = new AbortController().signal;
  await expect(lookupProduct('001234567890', signal, request)).resolves.toBe('Porridge oats');
  expect(request).toHaveBeenCalledWith(
    'https://world.openfoodfacts.org/api/v2/product/001234567890.json?fields=product_name,product_name_en',
    { signal }
  );
});

it('handles unrecognized barcodes and missing product names', async () => {
  const request = vi.fn(async () => new Response(null, { status: 404 }));
  await expect(lookupProduct('invalid', undefined, request)).resolves.toBeNull();
  expect(request).not.toHaveBeenCalled();
  await expect(lookupProduct('12345678', undefined, request)).resolves.toBeNull();
  await expect(lookupProduct('12345678', undefined, async () =>
    new Response(JSON.stringify({ product: {} })))).resolves.toBeNull();
});

it('surfaces API and network errors rather than treating them as a missing product', async () => {
  await expect(lookupProduct('12345678', undefined, async () =>
    new Response(null, { status: 503 }))).rejects.toThrow('Open Food Facts is unavailable.');
  await expect(lookupProduct('12345678', undefined, async () => {
    throw new Error('offline');
  })).rejects.toThrow('offline');
});
