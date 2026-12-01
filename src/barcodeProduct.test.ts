import { expect, it, vi } from 'vitest';
import { lookupProduct } from './barcodeProduct';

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
