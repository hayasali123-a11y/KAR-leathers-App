import logoAsset from "@/assets/cds-logo-v2.jpg.asset.json";

export const BRAND_LOGO_URL = logoAsset.url;

export function BrandLogo({
  size = 40,
  className = "",
  alt = "CDS CHISTY logo",
}: { size?: number; className?: string; alt?: string }) {
  return (
    <img
      src={BRAND_LOGO_URL}
      alt={alt}
      width={size}
      height={size}
      loading="eager"
      className={`object-contain shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
