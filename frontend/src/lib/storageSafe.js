const memoryStores = {
  local: new Map(),
  session: new Map(),
};

const memoryFallbackKeys = {
  local: new Set(),
  session: new Set(),
};

function resolveBrowserStorage(kind) {
  if (typeof window === "undefined") return null;
  try {
    return kind === "session" ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Strip inline base64 data URLs and ephemeral blob URLs so large binary
 * image payloads are never serialized into Web Storage.
 */
export function sanitizeStoredMediaUrl(url) {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^(data:|blob:)/i.test(trimmed)) return null;
  return trimmed;
}

export function compactBrand(brand) {
  if (!brand || typeof brand !== "object") return null;
  return {
    id: brand.id ?? null,
    name: brand.name ?? "",
    slug: brand.slug ?? null,
  };
}

export function compactModel(model) {
  if (!model || typeof model !== "object") return null;
  return {
    id: model.id ?? null,
    name: model.name ?? "",
    slug: model.slug ?? null,
    brand_id: model.brand_id ?? null,
  };
}

export function compactProduct(product) {
  if (!product || typeof product !== "object") return null;
  return {
    id: product.id ?? null,
    name: product.name ?? "",
    slug: product.slug ?? null,
    price: Number(product.price) || 0,
    material: product.material ?? null,
  };
}

/**
 * Keep only lightweight template metadata needed by Cart and Checkout,
 * plus at most the single variant_inventory entry for the chosen model
 * (so stock caps & model pricing work without storing 1,000+ model rows,
 * sibling material_variants[], or related[] product trees).
 */
export function compactTemplateProduct(template, modelName = null) {
  if (!template || typeof template !== "object") return null;

  const sourceVariants = Array.isArray(template.variants) && template.variants.length > 0
    ? template.variants
    : (Array.isArray(template.variant_inventory) ? template.variant_inventory : []);

  let variants;
  if (modelName && sourceVariants.length > 0) {
    const target = String(modelName).trim().toLowerCase();
    const matched = sourceVariants.find(
      (v) => String(v?.model_name || "").trim().toLowerCase() === target
    );
    if (matched) {
      variants = [
        {
          model_name: matched.model_name,
          stock_quantity: Number(matched.stock_quantity) || 0,
          is_out_of_stock: Boolean(matched.is_out_of_stock),
          ...(matched.price != null && matched.price !== "" ? { price: Number(matched.price) } : {}),
          ...(matched.sale_price != null && matched.sale_price !== "" ? { sale_price: Number(matched.sale_price) } : {}),
        },
      ];
    }
  }

  const price = Number(template.price) || 0;
  const salePrice =
    template.sale_price != null && template.sale_price !== ""
      ? Number(template.sale_price)
      : null;
  const effectivePrice =
    template.effective_price != null && template.effective_price !== ""
      ? Number(template.effective_price)
      : (salePrice != null && salePrice > 0 && salePrice < price ? salePrice : price);

  const thumbnail = sanitizeStoredMediaUrl(
    template.thumbnail || (Array.isArray(template.images) ? template.images[0] : null)
  );

  const compacted = {
    id: template.id ?? null,
    slug: template.slug ?? null,
    title: template.title ?? "",
    case_type: template.case_type ?? null,
    case_type_label: template.case_type_label ?? null,
    material: template.material ?? null,
    price,
    sale_price: salePrice,
    effective_price: effectivePrice,
    stock: template.stock != null ? Number(template.stock) : null,
    in_stock: template.in_stock !== false,
    thumbnail,
  };

  if (variants) {
    compacted.variants = variants;
  }

  return compacted;
}

export function compactCartItem(item) {
  if (!item || typeof item !== "object") return null;
  const modelName = item.model?.name || null;
  const compactTpl = item.template_product
    ? compactTemplateProduct(item.template_product, modelName)
    : null;
  const compactProd = compactProduct(item.product);
  const price =
    item.price != null
      ? Number(item.price)
      : (compactProd?.price ?? compactTpl?.effective_price ?? 0);

  const designUrl =
    sanitizeStoredMediaUrl(item.design_url) || compactTpl?.thumbnail || null;
  const previewUrl =
    sanitizeStoredMediaUrl(item.preview_url) || designUrl || null;

  return {
    cart_id: item.cart_id || (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
    template_product: compactTpl,
    template_product_id: item.template_product_id ?? compactTpl?.id ?? null,
    brand: compactBrand(item.brand),
    model: compactModel(item.model),
    product: compactProd ? { ...compactProd, price } : null,
    price,
    design_url: designUrl,
    preview_url: previewUrl,
    design_transform: item.design_transform ?? null,
    template_id: item.template_id ?? null,
    case_color: item.case_color ?? null,
    notes: item.notes ? String(item.notes).slice(0, 500) : null,
    quantity: Math.max(1, Number(item.quantity) || 1),
  };
}

function compactOrderSummary(order) {
  if (!order || typeof order !== "object") return null;
  return {
    id: order.id ?? null,
    order_id: order.order_id ?? null,
    amount: order.amount ?? null,
    subtotal: order.subtotal ?? null,
    shipping_fee: order.shipping_fee ?? null,
    discount_amount: order.discount_amount ?? null,
    discount_percent: order.discount_percent ?? null,
    promo_code: order.promo_code ?? null,
    currency: order.currency ?? "INR",
    payment_method: order.payment_method ?? null,
    payment_status: order.payment_status ?? null,
    delivery_status: order.delivery_status ?? null,
    created_at: order.created_at ?? null,
  };
}

export function compactDraft(draft) {
  if (!draft || typeof draft !== "object") return {};
  const next = {};

  if (draft.source !== undefined) next.source = draft.source;
  if (draft.brand !== undefined) next.brand = compactBrand(draft.brand);
  if (draft.model !== undefined) next.model = compactModel(draft.model);
  if (draft.product !== undefined) next.product = compactProduct(draft.product);
  if (draft.template_product !== undefined) {
    next.template_product = draft.template_product
      ? compactTemplateProduct(draft.template_product, draft.model?.name)
      : null;
  }
  if (draft.template_product_id !== undefined) {
    next.template_product_id = draft.template_product_id;
  }
  if (draft.design_url !== undefined) {
    next.design_url = sanitizeStoredMediaUrl(draft.design_url);
  }
  if (draft.preview_url !== undefined) {
    next.preview_url = sanitizeStoredMediaUrl(draft.preview_url) || next.design_url || null;
  }
  if (draft.design_transform !== undefined) next.design_transform = draft.design_transform;
  if (draft.template_id !== undefined) next.template_id = draft.template_id;
  if (draft.case_color !== undefined) next.case_color = draft.case_color;
  if (draft.case_color_id !== undefined) next.case_color_id = draft.case_color_id;
  if (draft.notes !== undefined) {
    next.notes = draft.notes ? String(draft.notes).slice(0, 500) : null;
  }
  if (Array.isArray(draft.items)) {
    next.items = draft.items.map(compactCartItem).filter(Boolean);
  }
  if (draft.order !== undefined) {
    next.order = compactOrderSummary(draft.order);
  }

  return next;
}

function pruneStorage(storage, excludeKey) {
  if (!storage) return;
  try {
    const keysToRemove = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (!k || k === excludeKey) continue;
      if (k.startsWith("form_popup_dismissed_")) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      storage.removeItem(k);
    }

    // Re-compact existing cart or draft entries if legacy bloated JSON is occupying quota
    if (excludeKey !== "form_cart") {
      const rawCart = storage.getItem("form_cart");
      if (rawCart && rawCart.length > 8192) {
        try {
          const parsed = JSON.parse(rawCart);
          if (Array.isArray(parsed)) {
            storage.setItem("form_cart", JSON.stringify(parsed.map(compactCartItem).filter(Boolean)));
          }
        } catch {
          storage.removeItem("form_cart");
        }
      }
    }

    if (excludeKey !== "form_draft") {
      const rawDraft = storage.getItem("form_draft");
      if (rawDraft && rawDraft.length > 8192) {
        try {
          const parsed = JSON.parse(rawDraft);
          storage.setItem("form_draft", JSON.stringify(compactDraft(parsed)));
        } catch {
          storage.removeItem("form_draft");
        }
      }
    }
  } catch {
    // Ignore storage inspection failures in restricted browsing contexts
  }
}

export function createSafeStorage(kind = "local", customStorage = undefined) {
  const mem = customStorage !== undefined ? new Map() : (memoryStores[kind] || new Map());
  const fallbackSet = customStorage !== undefined ? new Set() : (memoryFallbackKeys[kind] || new Set());
  const getBacking = () => (customStorage !== undefined ? customStorage : resolveBrowserStorage(kind));

  return {
    getItem(key) {
      if (fallbackSet.has(key) && mem.has(key)) {
        return mem.get(key);
      }
      const storage = getBacking();
      if (storage) {
        try {
          const val = storage.getItem(key);
          if (val !== null) {
            mem.set(key, val);
            return val;
          }
        } catch {
          // Fall through to in-memory store
        }
      }
      return mem.has(key) ? mem.get(key) : null;
    },

    setItem(key, value) {
      const str = String(value);
      mem.set(key, str);
      const storage = getBacking();
      if (!storage) {
        fallbackSet.add(key);
        return { ok: true, persisted: false, fallback: "memory" };
      }

      try {
        storage.setItem(key, str);
        fallbackSet.delete(key);
        return { ok: true, persisted: true };
      } catch {
        // Attempt quota recovery by pruning stale/bloated entries and retrying
        pruneStorage(storage, key);
        try {
          storage.setItem(key, str);
          fallbackSet.delete(key);
          return { ok: true, persisted: true, recovered: true };
        } catch {
          // Keep full state in memory for the active session so UI/checkout never crashes
          try {
            storage.removeItem(key);
          } catch {
            // ignore
          }
          fallbackSet.add(key);
          return { ok: true, persisted: false, fallback: "memory" };
        }
      }
    },

    removeItem(key) {
      mem.delete(key);
      fallbackSet.delete(key);
      const storage = getBacking();
      if (storage) {
        try {
          storage.removeItem(key);
        } catch {
          // ignore
        }
      }
    },
  };
}

export const safeLocalStorage = createSafeStorage("local");
export const safeSessionStorage = createSafeStorage("session");
