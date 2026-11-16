export interface Branding {
  /** Stable identifier for the deployment, used in logs and filenames. */
  companyId: string;
  /** Product name shown in the interface. */
  productName: string;
  /** The customer's trading name. */
  companyName: string;
  /** Short descriptor shown under the product name. */
  titleModifier: string;
  logoUrl: string;
  brandImageUrl: string;
  faviconUrl: string;
  primaryColor: string;
  accentColor: string;
  /** ISO 4217 currency code used for all money formatting. */
  currencyCode: string;
  /** BCP 47 locale used for number, currency and date formatting. */
  currencyLocale: string;
  gstin: string;
  pan: string;
  address: string;
  contactEmail: string;
  contactPhone: string;
}

const env = import.meta.env;

/**
 * Every customer-facing string is configuration, never code.
 *
 * A deployment sets these in `.env` (see `.env.example`) or in the build
 * environment. Nothing here needs a rebuild to rebrand an instance that is
 * already running, because the values are baked in at build time from the
 * environment of the build that produced the image.
 */
export const branding: Branding = {
  companyId: env.VITE_COMPANY_ID || "default",
  productName: env.VITE_PRODUCT_NAME || "OpsLedger",
  companyName: env.VITE_COMPANY_NAME || "My Company",
  titleModifier: env.VITE_TITLE_MODIFIER || "Operations & Finance",
  logoUrl: env.VITE_LOGO_URL || "/assets/logo.svg",
  brandImageUrl: env.VITE_BRAND_IMAGE_URL || "/assets/logo.svg",
  faviconUrl: env.VITE_FAVICON_URL || "/favicon.svg",
  primaryColor: env.VITE_PRIMARY_COLOR || "#4f46e5",
  accentColor: env.VITE_ACCENT_COLOR || "#f59e0b",
  currencyCode: env.VITE_CURRENCY_CODE || "INR",
  currencyLocale: env.VITE_CURRENCY_LOCALE || "en-IN",
  gstin: env.VITE_GSTIN || "",
  pan: env.VITE_PAN || "",
  address: env.VITE_ADDRESS || "",
  contactEmail: env.VITE_CONTACT_EMAIL || "",
  contactPhone: env.VITE_CONTACT_PHONE || "",
};

/**
 * Mix a hex colour towards white (positive amount) or black (negative).
 * Used to derive a full tint/shade scale from one brand colour so a custom
 * brand still has usable hovers, borders and soft backgrounds.
 */
function shade(hex: string, amount: number): string {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return hex;

  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const target = amount < 0 ? 0 : 255;
  const ratio = Math.abs(amount);
  const mix = (channel: number) =>
    Math.round(channel + (target - channel) * ratio)
      .toString(16)
      .padStart(2, "0");

  return `#${mix(r)}${mix(g)}${mix(b)}`;
}

export function applyBrandingToDocument(): void {
  document.title = `${branding.productName} · ${branding.companyName}`;

  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    document.head.appendChild(link);
  }
  link.href = branding.faviconUrl;

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = branding.primaryColor;

  const root = document.documentElement;
  root.style.setProperty("--brand-25", shade(branding.primaryColor, 0.96));
  root.style.setProperty("--brand-50", shade(branding.primaryColor, 0.92));
  root.style.setProperty("--brand-100", shade(branding.primaryColor, 0.82));
  root.style.setProperty("--brand-200", shade(branding.primaryColor, 0.66));
  root.style.setProperty("--brand-300", shade(branding.primaryColor, 0.48));
  root.style.setProperty("--brand-400", shade(branding.primaryColor, 0.26));
  root.style.setProperty("--brand-500", branding.primaryColor);
  root.style.setProperty("--brand-600", shade(branding.primaryColor, -0.14));
  root.style.setProperty("--brand-700", shade(branding.primaryColor, -0.28));
  root.style.setProperty("--brand-800", shade(branding.primaryColor, -0.42));
  root.style.setProperty("--brand-900", shade(branding.primaryColor, -0.56));
  root.style.setProperty("--brand-950", shade(branding.primaryColor, -0.7));
  root.style.setProperty("--color-accent", branding.accentColor);
}