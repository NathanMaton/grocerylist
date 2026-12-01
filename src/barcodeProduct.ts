export function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [system, a, b, c, d, e, selector, check] = code;
  if ('012'.includes(selector)) return `${system}${a}${b}${selector}0000${c}${d}${e}${check}`;
  if (selector === '3') return `${system}${a}${b}${c}00000${d}${e}${check}`;
  if (selector === '4') return `${system}${a}${b}${c}${d}00000${e}${check}`;
  return `${system}${a}${b}${c}${d}${e}0000${selector}${check}`;
}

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

export async function lookupScannedProduct(code: string, upcE: boolean, signal?: AbortSignal, request = fetch) {
  const expanded = upcE ? expandUpcE(code) : null;
  if (expanded) {
    const name = await lookupProduct(expanded, signal, request);
    if (name || signal?.aborted) return name;
  }
  return lookupProduct(code, signal, request);
}
