import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  compactCartItem,
  compactDraft,
  compactTemplateProduct,
  createSafeStorage,
  sanitizeStoredMediaUrl,
} from "./storageSafe.js";
import {
  isModelOutOfStock,
  materialLabel,
  maxPurchasableQuantity,
} from "../constants/templateProducts.js";

describe("storageSafe compaction & QuotaExceededError resilience", () => {
  it("strips data: and blob: URLs while preserving normal server/CDN URLs", () => {
    assert.equal(sanitizeStoredMediaUrl("data:image/png;base64,iVBORw0KGgoAAA"), null);
    assert.equal(sanitizeStoredMediaUrl("blob:https://caseboxstore.com/1234"), null);
    assert.equal(
      sanitizeStoredMediaUrl("/api/uploads/template-products/blackhearts.jpg"),
      "/api/uploads/template-products/blackhearts.jpg"
    );
  });

  it("compacts a multi-megabyte template detail payload to <1KB while keeping stock & material behavior", () => {
    const thousandModels = Array.from({ length: 1000 }, (_, i) => `Model ${i + 1}`);
    const thousandVariants = thousandModels.map((model_name, i) => ({
      variant_id: `var-${i}`,
      model_name,
      brand: "Samsung",
      stock_quantity: model_name === "Model 42" ? 7 : 25,
      is_out_of_stock: false,
      price: 608,
      sale_price: null,
    }));

    const bloatedTemplate = {
      id: "tpl-gloss-1",
      slug: "blackhearts-gloss-shell",
      title: "Blackhearts Gloss Shell Case",
      description: "x".repeat(5000),
      short_description: "y".repeat(300),
      case_type: "gloss-shell-case",
      case_type_label: "Gloss Shell Case",
      material: "Premium Gloss Shell",
      price: 608,
      sale_price: null,
      effective_price: 608,
      stock: 500,
      in_stock: true,
      thumbnail: "/api/uploads/template-products/blackhearts.png",
      images: [
        "/api/uploads/template-products/blackhearts.png",
        "data:image/png;base64," + "A".repeat(200000),
      ],
      phone_models: thousandModels,
      compatibility: [{ brand: "Samsung", models: thousandModels }],
      variants: thousandVariants,
      variant_inventory: thousandVariants,
      material_variants: Array.from({ length: 5 }, (_, m) => ({
        id: `mat-${m}`,
        variants: thousandVariants,
        compatibility: [{ brand: "Samsung", models: thousandModels }],
      })),
      related: Array.from({ length: 8 }, (_, r) => ({
        id: `rel-${r}`,
        variants: thousandVariants,
        material_variants: Array.from({ length: 5 }, () => ({ variants: thousandVariants })),
      })),
    };

    const rawBytes = JSON.stringify(bloatedTemplate).length;
    assert.ok(rawBytes > 5_000_000, `Expected bloated payload >5MB, got ${rawBytes}`);

    const compacted = compactTemplateProduct(bloatedTemplate, "Model 42");
    const compactBytes = JSON.stringify(compacted).length;
    assert.ok(compactBytes < 1024, `Expected compacted payload <1KB, got ${compactBytes}`);
    assert.equal(compacted.related, undefined);
    assert.equal(compacted.material_variants, undefined);
    assert.equal(compacted.compatibility, undefined);
    assert.equal(compacted.phone_models, undefined);
    assert.equal(compacted.images, undefined);
    assert.equal(compacted.variants.length, 1);
    assert.equal(maxPurchasableQuantity(compacted, "Model 42"), 7);
    assert.equal(isModelOutOfStock(compacted, "Model 42"), false);

    const cartItem = compactCartItem({
      template_product: bloatedTemplate,
      template_product_id: bloatedTemplate.id,
      brand: { id: "b1", name: "Samsung", slug: "samsung", logo_url: "data:image/png;base64,AAA" },
      model: { id: "m42", name: "Model 42", brand_id: "b1" },
      product: { id: "p1", name: "Gloss Shell Case", slug: "gloss-shell-case", price: 608, description: "long" },
      design_url: "data:image/png;base64," + "B".repeat(100000),
      preview_url: "data:image/png;base64," + "C".repeat(100000),
      quantity: 1,
    });
    assert.equal(cartItem.design_url, "/api/uploads/template-products/blackhearts.png");
    assert.equal(cartItem.preview_url, "/api/uploads/template-products/blackhearts.png");
    assert.equal(materialLabel(cartItem), "Gloss Shell Case");

    const draft = compactDraft({
      source: "template_product",
      brand: cartItem.brand,
      model: cartItem.model,
      product: cartItem.product,
      template_product: bloatedTemplate,
      items: [cartItem],
    });
    assert.ok(JSON.stringify(draft).length < 2048);
  });

  it("recovers from QuotaExceededError by pruning bloated keys or falling back to memory without throwing", () => {
    const backingMap = new Map();
    let maxBytes = 1500;
    const mockQuotaStorage = {
      get length() {
        return backingMap.size;
      },
      key(i) {
        return Array.from(backingMap.keys())[i] ?? null;
      },
      getItem(k) {
        return backingMap.has(k) ? backingMap.get(k) : null;
      },
      setItem(k, v) {
        const currentTotal = Array.from(backingMap.entries())
          .filter(([ek]) => ek !== k)
          .reduce((sum, [, ev]) => sum + ev.length, 0);
        if (currentTotal + v.length > maxBytes) {
          const err = new Error("Failed to execute 'setItem' on 'Storage': Setting the value exceeded the quota.");
          err.name = "QuotaExceededError";
          throw err;
        }
        backingMap.set(k, v);
      },
      removeItem(k) {
        backingMap.delete(k);
      },
    };

    // Pre-fill storage with stale popup dismissal + bloated cart so initial write exceeds quota (1490 + 35 > 1500)
    backingMap.set("form_popup_dismissed_old1", "x".repeat(1490));
    const safe = createSafeStorage("session", mockQuotaStorage);

    const res1 = safe.setItem("form_draft", JSON.stringify({ source: "template_product", id: "1" }));
    assert.equal(res1.ok, true);
    assert.equal(res1.persisted, true);
    assert.equal(res1.recovered, true);
    assert.equal(backingMap.has("form_popup_dismissed_old1"), false);

    // Simulate zero-quota / private browsing mode where every setItem throws
    maxBytes = 0;
    const res2 = safe.setItem("form_draft", JSON.stringify({ source: "custom", notes: "incognito" }));
    assert.equal(res2.ok, true);
    assert.equal(res2.persisted, false);
    assert.equal(res2.fallback, "memory");
    assert.deepEqual(JSON.parse(safe.getItem("form_draft")), { source: "custom", notes: "incognito" });
  });
});
