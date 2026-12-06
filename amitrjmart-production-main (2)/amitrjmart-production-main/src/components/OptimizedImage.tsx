import React, { useMemo, useState } from "react";
import {
  getImageByType,
  getImageSizes,
  getImageSrcSet,
  getPlaceholderImage,
  type OptimizedImageType,
} from "../lib/imageKit";

type OptimizedImageProps = {
  publicId?: string;
  src?: string;
  alt: string;
  type?: OptimizedImageType;
  className?: string;
  priority?: boolean;
};

const cleanText = (value?: string) => String(value || "").trim();

export default function OptimizedImage({
  publicId,
  src,
  alt,
  type = "card",
  className = "",
  priority = false,
}: OptimizedImageProps) {
  // 0 = try ImageKit publicId, 1 = try old/direct src, 2 = placeholder
  const [fallbackStep, setFallbackStep] = useState(0);

  const hasPublicId = Boolean(cleanText(publicId));
  const hasSrc = Boolean(cleanText(src));

  const imageSrc = useMemo(() => {
    if (fallbackStep === 0 && hasPublicId) return getImageByType(publicId, type);
    if (fallbackStep <= 1 && hasSrc) return cleanText(src);
    return getPlaceholderImage();
  }, [fallbackStep, hasPublicId, hasSrc, publicId, src, type]);

  const srcSet =
    fallbackStep === 0 && hasPublicId
      ? getImageSrcSet(publicId, type)
      : undefined;

  const sizes = srcSet ? getImageSizes(type) : undefined;

  return (
    <img
      src={imageSrc}
      srcSet={srcSet}
      sizes={sizes}
      alt={cleanText(alt) || "Product image"}
      className={`optimized-image ${className}`.trim()}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      onError={() => {
        if (fallbackStep === 0 && hasSrc) {
          setFallbackStep(1);
          return;
        }
        setFallbackStep(2);
      }}
    />
  );
}
