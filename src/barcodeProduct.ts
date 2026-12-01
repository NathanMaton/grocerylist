export async function lookupProduct(code: string, signal?: AbortSignal, request = fetch): Promise<string | null> {
  if (!/^\d{8,14}$/.test(code)) return null;
  const response = await request(
    `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_en`,
    { signal }
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Open Food Facts is unavailable.');
  const { product } = await response.json();
  for (const name of [product?.product_name_en, product?.product_name]) {
    if (typeof name === 'string' && name.trim()) return name.trim();
  }
  return null;
}
