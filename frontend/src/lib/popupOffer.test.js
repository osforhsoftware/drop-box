import assert from "node:assert/strict";
import test from "node:test";
import {
  POPUP_OFFER_DEFAULTS,
  formFromOffer,
  hasPromoCode,
  offerFromApi,
  payloadFromForm,
} from "./popupOffer.js";

test("offerFromApi maps snake_case records and fills defaults for legacy image offers", () => {
  const offer = offerFromApi({
    id: "1",
    title: "first offer",
    image_url: "/api/uploads/popups/old.webp",
    enabled: true,
  });
  assert.equal(offer.headline, POPUP_OFFER_DEFAULTS.headline);
  assert.equal(offer.promoCode, "FST20");
  assert.equal(offer.image_url, undefined);
});

test("hasPromoCode hides the copy box when the code is empty", () => {
  assert.equal(hasPromoCode({ promoCode: "FST20" }), true);
  assert.equal(hasPromoCode({ promoCode: "  " }), false);
  assert.equal(hasPromoCode({ promo_code: "" }), false);
});

test("payloadFromForm sends structured text fields and schedule dates", () => {
  const payload = payloadFromForm({
    ...formFromOffer({ title: "Launch", promo_code: "fst20" }),
    startsAt: "2026-12-01",
    endsAt: "2026-12-31",
    linkUrl: "/shop",
  });
  assert.equal(payload.title, "Launch");
  assert.equal(payload.promo_code, "fst20");
  assert.equal(payload.link_url, "/shop");
  assert.equal(payload.starts_at, new Date("2026-12-01T00:00:00").toISOString());
  assert.equal(payload.ends_at, new Date("2026-12-31T23:59:59").toISOString());
  assert.equal(payload.bg_color, "#0e120d");
  assert.equal(payload.bg_pattern, "glow");
});

test("offerFromApi maps background color and pattern", () => {
  const offer = offerFromApi({ bg_color: "#142016", bg_pattern: "grid" });
  assert.equal(offer.bgColor, "#142016");
  assert.equal(offer.bgPattern, "grid");
});
