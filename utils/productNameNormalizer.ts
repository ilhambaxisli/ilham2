// Shared product name normalization, search matching, and synonym canonicalization.
// Ensures equivalent terms like (sosis / sosika / sosiska) and (tablet / kapsul)
// are treated as the same product name in search, price comparison, and opportunities.

export const normalizeTextForSearch = (text: string): string => {
  if (!text) return '';
  return text
    .replace(/[İIı\u0130\u0131\u0406\u0456]/g, 'i')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ğ/g, 'g')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/ch/g, 'c')
    .replace(/sh/g, 's')
    .replace(/\s+/g, ' ')
    .trim();
};

const foldAzerbaijaniText = (text: string): string => {
  if (!text) return '';
  return text
    .replace(/[İIı\u0130\u0131\u0406\u0456]/g, 'i')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ğ/g, 'g')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/\s+/g, ' ')
    .trim();
};

export const applyProductNameSynonyms = (foldedText: string): string => {
  if (!foldedText) return '';
  return foldedText
    .replace(
      /(^|[^a-z0-9])(?:sosiska|sosika|sosiski|sosis)(?:lar|ler|lari|leri|si|i|a|u|e|da|de|dan|den|la|le)?(?=$|[^a-z0-9])/g,
      '$1sosis'
    )
    .replace(
      /(^|[^a-z0-9])(?:tabletka|tablets|tablet|kapsula|kapsul|capsules|capsule)(?:lar|ler|lari|leri|si|i|a|u|e|da|de|dan|den|la|le)?(?=$|[^a-z0-9])/g,
      '$1tablet'
    )
    .replace(
      /(^|[^a-z0-9])(?:mayonez|maynez)(?:lar|ler|lari|leri|si|i|a|u|e|da|de|dan|den|la|le)?(?=$|[^a-z0-9])/g,
      '$1mayonez'
    )
    .replace(/\s+/g, ' ')
    .trim();
};

/**
 * Canonical key for comparing / grouping products across different markets
 * (Fürsətlər, cheaper alternative badge, ProductDetailModal comparisons, etc.).
 */
export const normalizeProductNameForMatch = (productName?: string): string => {
  if (!productName) return '';
  return applyProductNameSynonyms(foldAzerbaijaniText(productName));
};

export const prepareProductSearchQuery = (query: string) => {
  const qNorm = normalizeTextForSearch(query);
  const qCanon = applyProductNameSynonyms(qNorm);
  return { qNorm, qCanon };
};

export const matchesNormalizedProductSearch = (
  normName: string,
  canonName: string,
  qNorm: string,
  qCanon: string
): boolean => {
  if (!qNorm) return true;
  if (normName.includes(qNorm)) return true;
  if (qCanon && canonName.includes(qCanon)) return true;
  return false;
};

export const matchesProductSearch = (productName: string, query: string): boolean => {
  const { qNorm, qCanon } = prepareProductSearchQuery(query);
  if (!qNorm) return true;
  const normName = normalizeTextForSearch(productName || '');
  const canonName = applyProductNameSynonyms(normName);
  return matchesNormalizedProductSearch(normName, canonName, qNorm, qCanon);
};
