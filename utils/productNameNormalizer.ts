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
    .replace(
      /(^|[^a-z0-9])(?:crax|krax)(?:lar|ler|lari|leri|si|i|a|u|e|da|de|dan|den|la|le)?(?=$|[^a-z0-9])/g,
      '$1crax'
    )
    .replace(
      /(^|[^a-z0-9])(?:cola|kola)(?:lar|ler|lari|leri|si|i|a|u|e|da|de|dan|den|la|le)?(?=$|[^a-z0-9])/g,
      '$1cola'
    )
    .replace(
      /(^|[^a-z0-9])(?:coca|koka)(?:lar|ler|lari|leri|si|i|a|u|e|da|de|dan|den|la|le)?(?=$|[^a-z0-9])/g,
      '$1coca'
    )
    .replace(
      /(^|[^a-z0-9])(?:pampers|pampres|panpres|panpers)(?:lar|ler|lari|leri|si|i|a|u|e|da|de|dan|den|la|le)?(?=$|[^a-z0-9])/g,
      '$1pampers'
    )
    .replace(
      /(^|[^a-z0-9])usaq\s+bez(?:leri|lari|ler|lar|li|lik|si|i|a|u|e|da|de|dan|den|la|le)?(?=$|[^a-z0-9])/g,
      '$1pampers'
    )
    .replace(/\bpampers(?:\s+pampers)+\b/g, 'pampers')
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

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const normalizeUnitsInText = (text: string): string => {
  if (!text) return '';
  return text
    .replace(/(\d+(?:[.,]\d+)?)\s*(?:kq|kg)\b/g, '$1 kg')
    .replace(/(\d+(?:[.,]\d+)?)\s*(?:qr|gr|q|g)\b/g, '$1 q')
    .replace(/(\d+(?:[.,]\d+)?)\s*(?:litr|lt|l)\b/g, '$1 l')
    .replace(/(\d+(?:[.,]\d+)?)\s*ml\b/g, '$1 ml')
    .replace(/(\d+(?:[.,]\d+)?)\s*(?:ededli|eded|ed|dene|packa|pack)\b/g, '$1 ed')
    .replace(/\s+/g, ' ')
    .trim();
};

const matchesNumericTokenInText = (textWithNormalizedUnits: string, numToken: string): boolean => {
  const normDec = numToken.replace(/,/g, '.');
  const altDec = normDec.replace(/\./g, ',');
  const numPattern =
    normDec === altDec
      ? escapeRegExp(normDec)
      : `(?:${escapeRegExp(normDec)}|${escapeRegExp(altDec)})`;
  const boundaryRe = new RegExp(`(?:^|[^0-9.,])${numPattern}(?=$|[^0-9.,])`);
  if (boundaryRe.test(textWithNormalizedUnits)) return true;

  // Standalone "kg"/"kq"/"lt"/"litr" without an explicit number represents 1 kg / 1 l
  if (normDec === '1') {
    const withoutNumberedUnits = textWithNormalizedUnits.replace(
      /\d+(?:[.,]\d+)?\s*(?:kq|kg|litr|lt|l|qr|gr|q|g|ml|ededli|eded|ed)\b/g,
      ' '
    );
    if (/(?:^|\s|\(|,|\/|-)(?:kq|kg|litr|lt)(?=$|\s|,|\.|\/|-|\))/.test(withoutNumberedUnits)) {
      return true;
    }
  }
  return false;
};

const matchesWordPrefixInText = (textWithNormalizedUnits: string, wordToken: string): boolean => {
  if (!wordToken) return true;
  const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(wordToken)}`);
  return re.test(textWithNormalizedUnits);
};

export const prepareProductSearchQuery = (query: string) => {
  const qNorm = normalizeTextForSearch(query);
  const qCanon = applyProductNameSynonyms(qNorm);
  const qWithUnits = normalizeUnitsInText(qNorm);
  const qTokens = qWithUnits.split(/\s+/).filter(Boolean);
  return { qNorm, qCanon, qWithUnits, qTokens };
};

export const matchesNormalizedProductSearch = (
  normName: string,
  canonName: string,
  qNorm: string,
  qCanon: string,
  qTokens?: string[]
): boolean => {
  if (!qNorm) return true;

  if (matchesWordPrefixInText(normName, qNorm)) return true;
  if (qCanon && matchesWordPrefixInText(canonName, qCanon)) return true;

  const normWithUnits = normalizeUnitsInText(normName);
  const canonWithUnits = normalizeUnitsInText(canonName);
  const qWithUnits = normalizeUnitsInText(qNorm);
  const qCanonWithUnits = applyProductNameSynonyms(qWithUnits);

  if (qWithUnits && matchesWordPrefixInText(normWithUnits, qWithUnits)) return true;
  if (qCanonWithUnits && matchesWordPrefixInText(canonWithUnits, qCanonWithUnits)) return true;

  const tokens = qTokens && qTokens.length > 0 ? qTokens : qWithUnits.split(/\s+/).filter(Boolean);
  const canonTokens = qCanonWithUnits.split(/\s+/).filter(Boolean);
  if (tokens.length === 0 && canonTokens.length === 0) return true;

  const matchSingleToken = (tok: string): boolean => {
    if (/^\d+(?:[.,]\d+)?$/.test(tok)) {
      return matchesNumericTokenInText(normWithUnits, tok);
    }
    const canonTok = applyProductNameSynonyms(tok);
    return (
      matchesWordPrefixInText(normWithUnits, tok) ||
      (Boolean(canonTok) && matchesWordPrefixInText(canonWithUnits, canonTok))
    );
  };

  if (tokens.length > 0 && tokens.every(matchSingleToken)) {
    return true;
  }

  // Also check canonicalized query tokens so multi-word synonyms (e.g. "usaq bezi 4" -> ["pampers", "4"]) match
  return canonTokens.length > 0 && canonTokens.every(matchSingleToken);
};

export const matchesProductSearch = (productName: string, query: string): boolean => {
  const { qNorm, qCanon, qTokens } = prepareProductSearchQuery(query);
  if (!qNorm) return true;
  const normName = normalizeTextForSearch(productName || '');
  const canonName = applyProductNameSynonyms(normName);
  return matchesNormalizedProductSearch(normName, canonName, qNorm, qCanon, qTokens);
};

/**
 * Extracts a comparable weight/volume score so search results can be sorted from
 * highest gramaj to lowest (e.g. 5lt -> 1kg/1lt -> 500q -> 200g -> pieces -> none).
 */
export const getProductWeightSortValue = (productName?: string): number => {
  if (!productName) return -1;
  const raw = productName.trim();

  // Match mass/volume or count expressions like "1 kg", "200q", "2x500 q", "1.5 lt", "12 əd."
  const qtyRe =
    /(?:^|\s|\()(\d+(?:[.,]\d+)?)\s*(?:[xX*]\s*(\d+(?:[.,]\d+)?))?\s*(kq|kg|qr|gr|q|g|ml|litr|lt|l|[əƏ]d[əƏ]dl[iİı]|[əƏ]d[əƏ]d|ededl[iİı]|eded|[əƏ]dl[iİı]|edl[iİı]|[əƏ]d\.?|[əƏ]d|ed\.?|dənə|dene|paçka|pack)(?=\)|$|\s|,|\.)/gi;

  let bestMassVol = -1;
  let bestPieceCount = -1;
  let match: RegExpExecArray | null;

  while ((match = qtyRe.exec(raw)) !== null) {
    const n1 = parseFloat((match[1] || '').replace(',', '.'));
    if (isNaN(n1) || n1 <= 0) continue;
    const n2 = match[2] ? parseFloat(match[2].replace(',', '.')) : NaN;
    const totalNum = !isNaN(n2) && n2 > 0 ? n1 * n2 : n1;
    const unit = (match[3] || '').toLowerCase();

    if (unit === 'kg' || unit === 'kq' || unit === 'l' || unit === 'lt' || unit === 'litr') {
      const scaled = totalNum * 1000;
      if (scaled > bestMassVol) bestMassVol = scaled;
    } else if (unit === 'q' || unit === 'g' || unit === 'qr' || unit === 'gr' || unit === 'ml') {
      if (totalNum > bestMassVol) bestMassVol = totalNum;
    } else {
      if (totalNum > bestPieceCount) bestPieceCount = totalNum;
    }
  }

  if (bestMassVol > 0) {
    return 1_000_000 + bestMassVol;
  }

  // Standalone "kg" / "kq" / "lt" / "litr" without explicit number => 1 kg / 1 lt (1000)
  if (/(?:^|\s|\(|,|\/|-)(?:kq|kg|litr|lt)\b/i.test(raw)) {
    return 1_000_000 + 1000;
  }

  if (bestPieceCount > 0) {
    return bestPieceCount;
  }

  return -1;
};
