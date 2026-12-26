const test = require("node:test");
const assert = require("node:assert/strict");
const {
  DEFAULT_POPUP_OFFER,
  isPopupOfferActive,
  parsePopupOfferFields,
  popupOfferMigrationPatch,
  serializePopupOffer,
  withPopupDefaults,
} = require("./popupOffers");

test("create parse fills code-rendered defaults and ignores image fields", () => {
  const parsed = parsePopupOfferFields({
    title: "First purchase",
    image_url: "/api/uploads/popups/old.webp",
    file: "ignored",
  });
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.fields.title, "First purchase");
  assert.equal(parsed.fields.brand_label, DEFAULT_POPUP_OFFER.brand_label);
  assert.equal(parsed.fields.promo_code, "FST20");
  assert.equal(parsed.fields.bg_color, "#0e120d");
  assert.equal(parsed.fields.bg_pattern, "glow");
  assert.equal(parsed.fields.image_url, undefined);
});

test("accepts camelCase admin fields and empty promo codes", () => {
  const parsed = parsePopupOfferFields({
    title: "Now online",
    brandLabel: "CASEBOX.",
    badgeText: "NOW ONLINE",
    headline: "Welcome to CASEBOX",
    description: "Shop artist cases.",
    promoCode: "",
    offerNote: "Free shipping on prepaid orders",
    buttonText: "SHOP THE COLLECTION",
    linkUrl: "/shop",
    enabled: true,
  });
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.fields.badge_text, "NOW ONLINE");
  assert.equal(parsed.fields.promo_code, "");
  assert.equal(parsed.fields.link_url, "/shop");
});

test("partial patch can toggle enabled without requiring title", () => {
  const parsed = parsePopupOfferFields({ enabled: false }, { partial: true });
  assert.deepEqual(parsed.fields, { enabled: false });
});

test("rejects invalid promo codes and link URLs", () => {
  assert.equal(
    parsePopupOfferFields({ title: "Sale", promo_code: "BAD CODE!" }).error,
    "Promo code may only contain letters, numbers, hyphens, and underscores",
  );
  assert.match(
    parsePopupOfferFields({ title: "Sale", link_url: "javascript:alert(1)" }).error,
    /link_url/,
  );
});

test("serializePopupOffer fills missing text fields for legacy image records", () => {
  const serialized = serializePopupOffer({
    id: "abc",
    title: "first offer",
    image_url: "/api/uploads/popups/old.webp",
    enabled: true,
  });
  assert.equal(serialized.headline, DEFAULT_POPUP_OFFER.headline);
  assert.equal(serialized.promo_code, "FST20");
  assert.equal(serialized.image_url, "/api/uploads/popups/old.webp");
});

test("migration patch backfills text fields on image-only records", () => {
  const patch = popupOfferMigrationPatch({
    id: "abc",
    title: "first offer",
    image_url: "/api/uploads/popups/old.webp",
  });
  assert.equal(patch.brand_label, "CASEBOX.");
  assert.equal(patch.promo_code, "FST20");
  assert.equal(patch.image_url, undefined);
});

test("active check respects enabled flag and schedule window", () => {
  const now = new Date("2026-12-26T12:00:00.000Z");
  assert.equal(isPopupOfferActive({ enabled: false }, now), false);
  assert.equal(isPopupOfferActive({
    enabled: true,
    starts_at: "2026-12-27T00:00:00.000Z",
  }, now), false);
  assert.equal(isPopupOfferActive({
    enabled: true,
    ends_at: "2026-12-25T00:00:00.000Z",
  }, now), false);
  assert.equal(isPopupOfferActive({
    enabled: true,
    starts_at: "2026-12-01T00:00:00.000Z",
    ends_at: "2026-12-31T23:59:59.000Z",
  }, now), true);
});

test("withPopupDefaults keeps an explicitly empty promo code", () => {
  const text = withPopupDefaults({ promo_code: "" });
  assert.equal(text.promo_code, "");
});

test("parses background color and pattern and rejects invalid values", () => {
  const parsed = parsePopupOfferFields({
    title: "Theme",
    bgColor: "#142016",
    bgPattern: "dots",
  });
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.fields.bg_color, "#142016");
  assert.equal(parsed.fields.bg_pattern, "dots");
  assert.equal(
    parsePopupOfferFields({ title: "Theme", bg_color: "green" }).error,
    "Background color must be a 6-digit hex value like #0e120d",
  );
  assert.match(
    parsePopupOfferFields({ title: "Theme", bg_pattern: "sparkles" }).error,
    /pattern/,
  );
});

test("serializePopupOffer fills default background theme for older records", () => {
  const serialized = serializePopupOffer({ id: "abc", title: "first offer", enabled: true });
  assert.equal(serialized.bg_color, "#0e120d");
  assert.equal(serialized.bg_pattern, "glow");
});
