import { replaceDraft } from "./draft";
import {
  compactBrand,
  compactModel,
  compactProduct,
  compactTemplateProduct,
  sanitizeStoredMediaUrl,
} from "./storageSafe";

/** Prepare session draft for checkout from a template product purchase. */
export function startTemplateCheckout({
  template,
  brand,
  model,
  product,
  mockupTemplateId = null,
  quantity = 1,
  price: explicitPrice,
}) {
  if (!brand?.id || !model?.id || !product?.id) {
    throw new Error("Selected device (brand, model) and case type are required");
  }

  const compactTpl = compactTemplateProduct(template, model?.name);
  const designUrl =
    sanitizeStoredMediaUrl(template?.thumbnail || template?.images?.[0])
    || compactTpl?.thumbnail
    || null;
  const price = explicitPrice ?? product.price ?? compactTpl?.effective_price ?? compactTpl?.sale_price ?? compactTpl?.price ?? 0;
  const pricedProduct = compactProduct({ ...product, price });
  const lightBrand = compactBrand(brand);
  const lightModel = compactModel(model);

  const line = {
    cart_id: crypto.randomUUID(),
    template_product: compactTpl,
    template_product_id: template.id,
    brand: lightBrand,
    model: lightModel,
    product: pricedProduct,
    design_url: designUrl,
    preview_url: designUrl,
    design_transform: null,
    template_id: mockupTemplateId,
    quantity,
  };

  // Full replace — keep selected device at top-level AND in items[]
  // so checkout/order always use Brand + Model from "Select your device"
  return replaceDraft({
    source: "template_product",
    brand: lightBrand,
    model: lightModel,
    product: pricedProduct,
    template_product: compactTpl,
    template_product_id: template.id,
    design_url: designUrl,
    preview_url: designUrl,
    design_transform: null,
    template_id: mockupTemplateId,
    items: [line],
  });
}
