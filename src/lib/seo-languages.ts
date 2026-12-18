// Add a translated URL only once its page is published and indexable.
export function languageAlternates(frenchUrl: string, translations: { ht?: string; en?: string } = {}) {
  return {
    "fr-HT": frenchUrl,
    ...(translations.ht ? { "ht-HT": translations.ht } : {}),
    ...(translations.en ? { en: translations.en } : {}),
    "x-default": frenchUrl,
  };
}
