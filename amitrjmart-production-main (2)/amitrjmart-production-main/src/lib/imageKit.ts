const DEFAULT_IMAGEKIT_BASE_URL = "https://ik.imagekit.io/YOUR_IMAGEKIT_ID";

export const IMAGEKIT_BASE_URL = (
  (import.meta as any).env?.VITE_IMAGEKIT_BASE_URL ||
  DEFAULT_IMAGEKIT_BASE_URL
).replace(/\/+$/, "");

export type OptimizedImageType = "thumb" | "card" | "detail" | "banner" | "category";

export const IMAGE_WIDTHS: Record<OptimizedImageType, number> = {
  thumb: 120,
  card: 320,
  detail: 900,
  banner: 1400,
  category: 220,
};

export const IMAGE_QUALITY: Record<OptimizedImageType, number> = {
  thumb: 70,
  card: 75,
  detail: 80,
  banner: 80,
  category: 72,
};

export const isAbsoluteImageUrl = (value?: string) =>
  /^https?:\/\//i.test(String(value || "").trim()) ||
  String(value || "").trim().startsWith("/") ||
  String(value || "").trim().startsWith("data:image/");

export const isImageKitConfigured = () => !IMAGEKIT_BASE_URL.includes("YOUR_IMAGEKIT_ID");

const cleanPublicId = (publicId?: string) => {
  return String(publicId || "")
    .trim()
    .replace(/^\/+/, "")
    .replace(/\s+/g, "-");
};

const withTransformation = (url: string, width: number, quality: number) => {
  if (!/^https?:\/\//i.test(url)) return url;
  if (!url.includes("ik.imagekit.io")) return url;
  const joiner = url.includes("?") ? "&" : "?";
  return `${url}${joiner}tr=w-${width},f-webp,q-${quality}`;
};

export function getProductImage(publicId?: string, width = 320, quality = 75) {
  const cleanId = cleanPublicId(publicId);
  if (!cleanId) return getPlaceholderImage();

  // If a full URL was pasted into ImageKit Public ID field, use it safely.
  if (/^https?:\/\//i.test(cleanId)) {
    return withTransformation(cleanId, width, quality);
  }

  // If a local public path was pasted into ImageKit Public ID field, render it as-is.
  if (String(publicId || "").trim().startsWith("/")) {
    return String(publicId || "").trim();
  }

  // Do not create broken YOUR_IMAGEKIT_ID URLs.
  if (!isImageKitConfigured()) {
    return getPlaceholderImage();
  }

  return `${IMAGEKIT_BASE_URL}/${cleanId}?tr=w-${width},f-webp,q-${quality}`;
}

export function getProductThumb(publicId?: string) {
  return getProductImage(publicId, IMAGE_WIDTHS.thumb, IMAGE_QUALITY.thumb);
}

export function getProductCardImage(publicId?: string) {
  return getProductImage(publicId, IMAGE_WIDTHS.card, IMAGE_QUALITY.card);
}

export function getProductDetailImage(publicId?: string) {
  return getProductImage(publicId, IMAGE_WIDTHS.detail, IMAGE_QUALITY.detail);
}

export function getCategoryImage(publicId?: string) {
  return getProductImage(publicId, IMAGE_WIDTHS.category, IMAGE_QUALITY.category);
}

export function getBannerImage(publicId?: string) {
  return getProductImage(publicId, IMAGE_WIDTHS.banner, IMAGE_QUALITY.banner);
}

export function getPlaceholderImage() {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
      <rect width="640" height="480" rx="42" fill="#f3f8f5"/>
      <circle cx="320" cy="190" r="76" fill="#dceee4"/>
      <path d="M202 346c43-61 82-91 118-91 35 0 74 30 118 91" fill="none" stroke="#145c35" stroke-width="24" stroke-linecap="round"/>
      <text x="320" y="420" text-anchor="middle" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="#145c35">Amit RJ Mart</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function getImageByType(publicId: string | undefined, type: OptimizedImageType) {
  if (type === "thumb") return getProductThumb(publicId);
  if (type === "card") return getProductCardImage(publicId);
  if (type === "detail") return getProductDetailImage(publicId);
  if (type === "banner") return getBannerImage(publicId);
  return getCategoryImage(publicId);
}

export function getImageSrcSet(publicId: string | undefined, type: OptimizedImageType) {
  const cleanId = cleanPublicId(publicId);
  if (!cleanId || !isImageKitConfigured()) return undefined;

  // srcSet only for proper ImageKit public IDs.
  if (/^https?:\/\//i.test(cleanId) || String(publicId || "").trim().startsWith("/")) return undefined;

  const widths =
    type === "detail"
      ? [480, 720, 900, 1200]
      : type === "banner"
        ? [640, 960, 1400]
        : type === "thumb"
          ? [80, 120, 180]
          : [160, 240, 320, 480];

  const quality = IMAGE_QUALITY[type];

  return widths
    .map((width) => `${getProductImage(cleanId, width, quality)} ${width}w`)
    .join(", ");
}

export function getImageSizes(type: OptimizedImageType) {
  if (type === "detail") return "(max-width: 768px) 92vw, 900px";
  if (type === "banner") return "(max-width: 768px) 92vw, 1400px";
  if (type === "thumb") return "120px";
  if (type === "category") return "220px";
  return "(max-width: 480px) 42vw, 320px";
}
