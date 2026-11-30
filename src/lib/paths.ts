// Physical public asset folder; independent of Next.js routing basePath.
export const PUBLIC_ASSET_PREFIX = "/indiekonnect-web";

export const getAssetPath = (path: string): string => {
  if (/^(?:https?:|data:|blob:|\/\/)/i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (normalized === PUBLIC_ASSET_PREFIX || normalized.startsWith(`${PUBLIC_ASSET_PREFIX}/`)) return normalized;
  return `${PUBLIC_ASSET_PREFIX}${normalized}`;
};
export const getImagePath = getAssetPath;
export const isProduction = process.env.NODE_ENV === "production";
