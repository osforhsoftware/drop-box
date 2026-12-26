export const POPUP_OFFER_DEFAULTS = {
  brandLabel: "CASEBOX.",
  badgeText: "FIRST PURCHASE OFFER",
  headline: "Welcome to CASEBOX",
  description: "Premium custom phone cases, printed in India. Copy your first-order code and shop the collection.",
  promoCode: "FST20",
  offerNote: "Use this code on your first order • Free Shipping",
  buttonText: "SHOP THE COLLECTION",
  bgColor: "#0e120d",
  bgPattern: "glow",
};

export const POPUP_BG_PRESETS = ["#0e120d", "#111111", "#142016", "#1a1a1a", "#0b1f14", "#1c140c"];

export const POPUP_PATTERNS = [
  { id: "glow", label: "Glow" },
  { id: "solid", label: "Solid" },
  { id: "dots", label: "Dots" },
  { id: "grid", label: "Grid" },
  { id: "diagonal", label: "Diagonal" },
  { id: "mesh", label: "Mesh" },
];

export function normalizeHexColor(value, fallback = POPUP_OFFER_DEFAULTS.bgColor) {
  const raw = String(value ?? "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw.toLowerCase()}`;
  return fallback;
}

export function normalizePattern(value, fallback = POPUP_OFFER_DEFAULTS.bgPattern) {
  const pattern = String(value ?? "").trim().toLowerCase();
  return POPUP_PATTERNS.some((item) => item.id === pattern) ? pattern : fallback;
}

export function isLightColor(hex) {
  const color = normalizeHexColor(hex).slice(1);
  const r = parseInt(color.slice(0, 2), 16);
  const g = parseInt(color.slice(2, 4), 16);
  const b = parseInt(color.slice(4, 6), 16);
  return ((r * 299) + (g * 587) + (b * 114)) / 1000 > 160;
}

export function hasPromoCode(offer) {
  return Boolean(String(offer?.promoCode || offer?.promo_code || "").trim());
}

export function offerFromApi(raw = {}) {
  return {
    id: raw.id || "",
    title: raw.title || "",
    linkUrl: raw.link_url || raw.linkUrl || "",
    enabled: raw.enabled !== false,
    startsAt: raw.starts_at || raw.startsAt || "",
    endsAt: raw.ends_at || raw.endsAt || "",
    brandLabel: raw.brand_label || raw.brandLabel || POPUP_OFFER_DEFAULTS.brandLabel,
    badgeText: raw.badge_text || raw.badgeText || POPUP_OFFER_DEFAULTS.badgeText,
    headline: raw.headline || POPUP_OFFER_DEFAULTS.headline,
    description: raw.description || POPUP_OFFER_DEFAULTS.description,
    promoCode: raw.promo_code ?? raw.promoCode ?? POPUP_OFFER_DEFAULTS.promoCode,
    offerNote: raw.offer_note ?? raw.offerNote ?? POPUP_OFFER_DEFAULTS.offerNote,
    buttonText: raw.button_text || raw.buttonText || POPUP_OFFER_DEFAULTS.buttonText,
    bgColor: normalizeHexColor(raw.bg_color || raw.bgColor),
    bgPattern: normalizePattern(raw.bg_pattern || raw.bgPattern),
  };
}

export function emptyPopupForm() {
  return {
    title: "",
    linkUrl: "",
    startsAt: "",
    endsAt: "",
    enabled: true,
    ...POPUP_OFFER_DEFAULTS,
  };
}

export function formFromOffer(offer) {
  const normalized = offerFromApi(offer);
  return {
    title: normalized.title,
    linkUrl: normalized.linkUrl,
    startsAt: normalized.startsAt ? String(normalized.startsAt).slice(0, 10) : "",
    endsAt: normalized.endsAt ? String(normalized.endsAt).slice(0, 10) : "",
    enabled: normalized.enabled,
    brandLabel: normalized.brandLabel,
    badgeText: normalized.badgeText,
    headline: normalized.headline,
    description: normalized.description,
    promoCode: normalized.promoCode,
    offerNote: normalized.offerNote,
    buttonText: normalized.buttonText,
    bgColor: normalized.bgColor,
    bgPattern: normalized.bgPattern,
  };
}

export function payloadFromForm(form) {
  return {
    title: String(form.title || "").trim(),
    link_url: String(form.linkUrl || "").trim(),
    enabled: Boolean(form.enabled),
    starts_at: form.startsAt ? new Date(`${form.startsAt}T00:00:00`).toISOString() : "",
    ends_at: form.endsAt ? new Date(`${form.endsAt}T23:59:59`).toISOString() : "",
    brand_label: String(form.brandLabel || "").trim(),
    badge_text: String(form.badgeText || "").trim(),
    headline: String(form.headline || "").trim(),
    description: String(form.description || "").trim(),
    promo_code: String(form.promoCode || "").trim(),
    offer_note: String(form.offerNote || "").trim(),
    button_text: String(form.buttonText || "").trim(),
    bg_color: normalizeHexColor(form.bgColor),
    bg_pattern: normalizePattern(form.bgPattern),
  };
}

export async function copyPromoCode(code) {
  const value = String(code || "");
  if (!value) return false;

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Fall through to execCommand for non-HTTPS or blocked clipboard access.
    }
  }

  if (typeof document === "undefined") return false;
  const input = document.createElement("textarea");
  input.value = value;
  input.setAttribute("readonly", "");
  input.style.position = "fixed";
  input.style.left = "-9999px";
  document.body.appendChild(input);
  input.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(input);
  return ok;
}
