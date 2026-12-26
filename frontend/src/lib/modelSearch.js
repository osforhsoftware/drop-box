export function filterModelsByQuery(models, query) {
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return Array.isArray(models) ? models : [];
  return (models || []).filter((model) => {
    const name = String(model?.name || "").toLowerCase();
    const brand = String(model?.brand_name || model?.brand || "").toLowerCase();
    return name.includes(needle) || brand.includes(needle);
  });
}
