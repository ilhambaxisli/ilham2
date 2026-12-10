const MAX_TRACKED_URLS = 2500;
const loadedImageUrls = new Set<string>();
const failedImageUrls = new Set<string>();

export const isImageUrlLoaded = (url?: string | null): boolean => {
  if (!url) return false;
  return loadedImageUrls.has(url);
};

export const markImageUrlLoaded = (url?: string | null): void => {
  if (!url) return;
  if (loadedImageUrls.size >= MAX_TRACKED_URLS) {
    const first = loadedImageUrls.values().next().value;
    if (first !== undefined) loadedImageUrls.delete(first);
  }
  loadedImageUrls.add(url);
  failedImageUrls.delete(url);
};

export const isImageUrlFailed = (url?: string | null): boolean => {
  if (!url) return false;
  return failedImageUrls.has(url);
};

export const markImageUrlFailed = (url?: string | null): void => {
  if (!url) return;
  if (failedImageUrls.size >= MAX_TRACKED_URLS) {
    const first = failedImageUrls.values().next().value;
    if (first !== undefined) failedImageUrls.delete(first);
  }
  failedImageUrls.add(url);
};
