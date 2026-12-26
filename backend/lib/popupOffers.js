const DEFAULT_POPUP_OFFER = {
  brand_label: "CASEBOX.",
  badge_text: "FIRST PURCHASE OFFER",
  headline: "Welcome to CASEBOX",
  description: "Premium custom phone cases, printed in India. Copy your first-order code and shop the collection.",
  promo_code: "FST20",
  offer_note: "Use this code on your first order • Free Shipping",
  button_text: "SHOP THE COLLECTION",
  bg_color: "#0e120d",
  bg_pattern: "glow",
};

const POPUP_PATTERNS = ["glow", "solid", "dots", "grid", "diagonal", "mesh"];

const FIELD_LIMITS = {
  title: 120,
  brand_label: 40,
  badge_text: 60,
  headline: 80,
  description: 280,
  promo_code: 32,
  offer_note: 140,
  button_text: 40,
};

function readField(body, snake, camel) {
  if (!body || typeof body !== "object") return undefined;
  if (body[snake] !== undefined) return body[snake];
  if (camel && body[camel] !== undefined) return body[camel];
  return undefined;
}

function clipText(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

function normalizePromoCode(value) {
  return clipText(value, FIELD_LIMITS.promo_code).toUpperCase().replace(/\s+/g, "");
}

function normalizeHexColor(value, fallback = DEFAULT_POPUP_OFFER.bg_color) {
  const raw = String(value ?? "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw.toLowerCase()}`;
  return fallback;
}

function normalizePattern(value, fallback = DEFAULT_POPUP_OFFER.bg_pattern) {
  const pattern = String(value ?? "").trim().toLowerCase();
  return POPUP_PATTERNS.includes(pattern) ? pattern : fallback;
}

function parseOptionalIso(value) {
  if (value == null || value === "" || value === "null") return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function validateLinkUrl(url) {
  if (url == null || String(url).trim() === "") return null;
  const v = String(url).trim();
  if (v.startsWith("/")) return v;
  if (/^https?:\/\//i.test(v)) return v;
  return { error: "link_url must be a relative path (e.g. /customize) or http(s) URL" };
}

function parseBoolField(value, fallback = false) {
  if (value === undefined) return fallback;
  return value === true || value === "true" || value === 1 || value === "1";
}

function isPopupOfferActive(offer, now = new Date()) {
  if (!offer?.enabled) return false;
  if (offer.starts_at && new Date(offer.starts_at) > now) return false;
  if (offer.ends_at && new Date(offer.ends_at) < now) return false;
  return true;
}

function withPopupDefaults(offer = {}) {
  return {
    brand_label: clipText(offer.brand_label, FIELD_LIMITS.brand_label) || DEFAULT_POPUP_OFFER.brand_label,
    badge_text: clipText(offer.badge_text, FIELD_LIMITS.badge_text) || DEFAULT_POPUP_OFFER.badge_text,
    headline: clipText(offer.headline, FIELD_LIMITS.headline) || DEFAULT_POPUP_OFFER.headline,
    description: clipText(offer.description, FIELD_LIMITS.description) || DEFAULT_POPUP_OFFER.description,
    promo_code: offer.promo_code == null || offer.promo_code === ""
      ? (offer.promo_code === "" ? "" : DEFAULT_POPUP_OFFER.promo_code)
      : normalizePromoCode(offer.promo_code),
    offer_note: offer.offer_note == null
      ? DEFAULT_POPUP_OFFER.offer_note
      : clipText(offer.offer_note, FIELD_LIMITS.offer_note),
    button_text: clipText(offer.button_text, FIELD_LIMITS.button_text) || DEFAULT_POPUP_OFFER.button_text,
    bg_color: normalizeHexColor(offer.bg_color, DEFAULT_POPUP_OFFER.bg_color),
    bg_pattern: normalizePattern(offer.bg_pattern, DEFAULT_POPUP_OFFER.bg_pattern),
  };
}

function serializePopupOffer(offer) {
  if (!offer) return null;
  const text = withPopupDefaults(offer);
  return {
    id: offer.id,
    title: offer.title || "",
    link_url: offer.link_url || null,
    enabled: Boolean(offer.enabled),
    starts_at: offer.starts_at || null,
    ends_at: offer.ends_at || null,
    created_at: offer.created_at || null,
    updated_at: offer.updated_at || null,
    image_url: offer.image_url || null,
    ...text,
  };
}

function parsePopupOfferFields(body, { partial = false } = {}) {
  const fields = {};

  const titleRaw = readField(body, "title");
  if (titleRaw !== undefined || !partial) {
    const title = clipText(titleRaw, FIELD_LIMITS.title);
    if (!title) return { error: "Title is required" };
    fields.title = title;
  }

  const linkRaw = readField(body, "link_url", "linkUrl");
  if (linkRaw !== undefined || !partial) {
    const link = validateLinkUrl(linkRaw);
    if (link?.error) return { error: link.error };
    fields.link_url = link;
  }

  const enabledRaw = readField(body, "enabled");
  if (enabledRaw !== undefined || !partial) {
    fields.enabled = parseBoolField(enabledRaw, true);
  }

  const startsRaw = readField(body, "starts_at", "startDate");
  if (startsRaw !== undefined || !partial) {
    fields.starts_at = parseOptionalIso(startsRaw);
  }

  const endsRaw = readField(body, "ends_at", "endDate");
  if (endsRaw !== undefined || !partial) {
    fields.ends_at = parseOptionalIso(endsRaw);
  }

  const textKeys = [
    ["brand_label", "brandLabel", DEFAULT_POPUP_OFFER.brand_label],
    ["badge_text", "badgeText", DEFAULT_POPUP_OFFER.badge_text],
    ["headline", "headline", DEFAULT_POPUP_OFFER.headline],
    ["description", "description", DEFAULT_POPUP_OFFER.description],
    ["offer_note", "offerNote", DEFAULT_POPUP_OFFER.offer_note],
    ["button_text", "buttonText", DEFAULT_POPUP_OFFER.button_text],
  ];

  for (const [snake, camel, fallback] of textKeys) {
    const raw = readField(body, snake, camel);
    if (raw === undefined && partial) continue;
    const value = clipText(raw, FIELD_LIMITS[snake]);
    fields[snake] = value || (partial ? "" : fallback);
    if (!partial && !fields[snake]) fields[snake] = fallback;
  }

  const promoRaw = readField(body, "promo_code", "promoCode");
  if (promoRaw !== undefined || !partial) {
    const promo = normalizePromoCode(promoRaw == null ? (partial ? "" : DEFAULT_POPUP_OFFER.promo_code) : promoRaw);
    if (promo && !/^[A-Z0-9_-]+$/.test(promo)) {
      return { error: "Promo code may only contain letters, numbers, hyphens, and underscores" };
    }
    fields.promo_code = promo;
  }

  const colorRaw = readField(body, "bg_color", "bgColor");
  if (colorRaw !== undefined || !partial) {
    const color = String(colorRaw ?? "").trim();
    if (color && !/^#?[0-9a-fA-F]{6}$/.test(color)) {
      return { error: "Background color must be a 6-digit hex value like #0e120d" };
    }
    fields.bg_color = normalizeHexColor(color || DEFAULT_POPUP_OFFER.bg_color);
  }

  const patternRaw = readField(body, "bg_pattern", "bgPattern");
  if (patternRaw !== undefined || !partial) {
    const pattern = String(patternRaw ?? "").trim().toLowerCase();
    if (pattern && !POPUP_PATTERNS.includes(pattern)) {
      return { error: "Background pattern must be glow, solid, dots, grid, diagonal, or mesh" };
    }
    fields.bg_pattern = normalizePattern(pattern || DEFAULT_POPUP_OFFER.bg_pattern);
  }

  if (partial && Object.keys(fields).length === 0) {
    return { error: "No fields to update" };
  }

  return { fields };
}

function popupOfferMigrationPatch(offer) {
  if (!offer) return null;
  const patch = {};
  const defaults = withPopupDefaults({
    ...offer,
    promo_code: offer.promo_code == null ? DEFAULT_POPUP_OFFER.promo_code : offer.promo_code,
  });

  for (const key of Object.keys(DEFAULT_POPUP_OFFER)) {
    if (offer[key] == null || String(offer[key]).trim() === "") {
      if (key === "promo_code" && offer[key] === "") continue;
      if (key === "offer_note" && offer[key] === "") continue;
      patch[key] = defaults[key];
    }
  }

  return Object.keys(patch).length ? patch : null;
}

async function migratePopupOffers(db) {
  const items = await db.collection("popup_offers").find({}).toArray();
  let updated = 0;
  for (const item of items) {
    const patch = popupOfferMigrationPatch(item);
    if (!patch) continue;
    await db.collection("popup_offers").updateOne({ id: item.id }, { $set: patch });
    updated += 1;
  }
  return updated;
}

module.exports = {
  DEFAULT_POPUP_OFFER,
  POPUP_PATTERNS,
  FIELD_LIMITS,
  parseOptionalIso,
  validateLinkUrl,
  parseBoolField,
  isPopupOfferActive,
  withPopupDefaults,
  serializePopupOffer,
  parsePopupOfferFields,
  popupOfferMigrationPatch,
  migratePopupOffers,
  normalizePromoCode,
  normalizeHexColor,
  normalizePattern,
};
