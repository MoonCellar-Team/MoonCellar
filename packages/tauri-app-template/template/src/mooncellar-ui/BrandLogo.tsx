import logoFullBlack from "./assets/logo-full-black.png";
import logoFull from "./assets/logo-full.png";
import logoIconBlack from "./assets/logo-icon-black.png";
import logoIcon from "./assets/logo-icon.png";
import logoTextBlack from "./assets/logo-text-black.png";
import logoText from "./assets/logo-text.png";

export type BrandLogoVariant = "text" | "icon" | "full";
export type BrandLogoTone = "light" | "dark";

const SOURCES: Record<BrandLogoVariant, Record<BrandLogoTone, string>> = {
  text: { light: logoText, dark: logoTextBlack },
  icon: { light: logoIcon, dark: logoIconBlack },
  full: { light: logoFull, dark: logoFullBlack },
};

/**
 * Official MoonCellar brand mark (see docs/branding.md):
 * - `text` — headers and navigation bars (never paired with "MoonCellar" typed next to it)
 * - `icon` — small square slots (app icon, toast mark, avatar placeholder)
 * - `full` — hero or splash banners
 */
export function BrandLogo({
  variant = "text",
  tone = "light",
  className = "",
  alt = "MoonCellar",
}: {
  variant?: BrandLogoVariant;
  tone?: BrandLogoTone;
  className?: string;
  alt?: string;
}) {
  return (
    <img
      src={SOURCES[variant][tone]}
      alt={alt}
      draggable={false}
      className={`mc-brand-logo mc-brand-logo--${variant} ${className}`.trim()}
    />
  );
}

export { logoFull, logoIcon, logoText };
