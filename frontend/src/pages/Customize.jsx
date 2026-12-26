import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useDropzone } from "react-dropzone";
import { toast } from "sonner";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { setDraft, getDraft, replaceDraft } from "../lib/draft";
import {
  CUSTOMIZE_STEP_KEYS,
  buildCustomizeSearch,
  canGoBackInHistory,
  maxReachableStep,
  parseCustomizeStep,
} from "../lib/customizeNavigation";
import { TemplateRenderer } from "../lib/caseTemplate";
import CatalogImage from "../components/CatalogImage";
import {
  ArrowLeft,
  ArrowRight,
  Upload,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Trash2,
  ShoppingBag,
  Check,
  Search,
  X,
} from "lucide-react";
import { filterModelsByQuery } from "../lib/modelSearch";

import { useCart } from "../lib/cart";
import { SHIPPING_FEE } from "../constants/shipping";
import { SHIPPING_INFO } from "../constants/company";
import {
  CASE_COLOR_OPTIONS,
  DEFAULT_CASE_COLOR_ID,
  getCaseColorById,
  getCaseColorHex,
  isLightCaseColor,
} from "../constants/caseColors";

const STEPS = ["Brand", "Model", "Case Type", "Design"];

async function uploadEditedPreview(renderer, fallbackUrl) {
  const dataUrl = (await renderer?.exportPreviewDataUrl(1)) || fallbackUrl;
  if (!dataUrl) return null;
  if (typeof dataUrl === "string" && !dataUrl.startsWith("data:")) {
    return dataUrl;
  }
  const blob = await (await fetch(dataUrl)).blob();
  const form = new FormData();
  form.append("file", new File([blob], "preview.png", { type: "image/png" }));
  const r = await api.post("/upload/preview", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return r.data.url;
}

export default function Customize() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const [brands, setBrands] = useState([]);
  const [models, setModels] = useState([]);
  const [products, setProducts] = useState([]);
  const [brand, setBrand] = useState(() => getDraft().brand || null);
  const [model, setModel] = useState(() => getDraft().model || null);
  const [product, setProduct] = useState(() => getDraft().product || null);
  const initialUrlSync = useRef(true);

  const stepParam = searchParams.get("step");
  const requestedStep = parseCustomizeStep(stepParam);
  const step = Math.min(requestedStep, maxReachableStep(brand, model, product));

  useEffect(() => {
    api.get("/brands").then((r) => setBrands(r.data));
  }, []);

  useEffect(() => {
    if (brand) api.get(`/models?brand_id=${brand.id}`).then((r) => setModels(r.data));
    else setModels([]);
  }, [brand]);

  useEffect(() => {
    let cancelled = false;
    if (!brand || !model) {
      setProducts([]);
      return undefined;
    }
    api.get("/products", { params: { brand_id: brand.id, model_id: model.id } }).then((r) => {
      if (cancelled) return;
      setProducts(r.data);
      setProduct((current) => {
        if (!current || r.data.some((p) => p.id === current.id)) return current;
        setDraft({ product: null });
        return null;
      });
    }).catch(() => {
      if (!cancelled) setProducts([]);
    });
    return () => { cancelled = true; };
  }, [brand, model]);

  // Canonicalize the step query param. Clamp unreachable steps only on first load
  // (deep links). After that, never replace the URL on popstate — that would skip
  // wizard steps and dump the user back to Shop/Home.
  useLayoutEffect(() => {
    const current = String(stepParam || "").trim().toLowerCase();
    const targetIndex = initialUrlSync.current ? step : requestedStep;
    initialUrlSync.current = false;
    const canonical = CUSTOMIZE_STEP_KEYS[targetIndex];
    if (current === canonical) return;
    navigate({ search: buildCustomizeSearch(searchParams, targetIndex) }, { replace: true });
  }, [step, requestedStep, stepParam, searchParams, navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  const goToStep = (index, { replace = false } = {}) => {
    const nextIndex = Math.max(0, Math.min(CUSTOMIZE_STEP_KEYS.length - 1, index));
    const canonical = CUSTOMIZE_STEP_KEYS[nextIndex];
    const current = String(stepParam || "").trim().toLowerCase();
    if (current === canonical) return;
    navigate({ search: buildCustomizeSearch(searchParams, nextIndex) }, { replace });
  };

  const handleBack = () => {
    if (canGoBackInHistory()) {
      navigate(-1);
      return;
    }
    if (step > 0) {
      goToStep(step - 1, { replace: true });
      return;
    }
    navigate("/");
  };

  const handleStepClick = (targetIndex) => {
    if (targetIndex >= step || targetIndex < 0) return;
    const delta = targetIndex - step;
    const historyIndex = window.history.state?.idx;
    if (typeof historyIndex === "number" && historyIndex + delta >= 0) {
      navigate(delta);
      return;
    }
    goToStep(targetIndex, { replace: true });
  };

  const selectBrand = (b) => {
    flushSync(() => {
      setBrand(b);
      setModel(null);
      setProduct(null);
    });
    setDraft({ brand: b, model: null, product: null });
    goToStep(1);
  };
  const selectModel = (m) => {
    flushSync(() => {
      setModel(m);
      setProduct(null);
    });
    setDraft({ model: m, product: null });
    goToStep(2);
  };
  const selectProduct = (p) => {
    flushSync(() => {
      setProduct(p);
    });
    setDraft({ product: p });
    goToStep(3);
  };

  return (
    <div data-testid="customize-page" className="max-w-7xl mx-auto px-6 lg:px-10 py-10">
      {/* Stepper */}
      <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex shrink-0 items-center gap-2 self-start text-sm leading-none text-white/60 hover:text-white"
          data-testid="back-btn"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
          Back
        </button>
        <nav aria-label="Customization steps" className="min-w-0 flex-1 overflow-x-auto no-scrollbar">
          <ol className="flex items-center gap-2 sm:justify-center sm:gap-3">
            {STEPS.map((s, i) => (
              <li key={s} className="flex shrink-0 items-center gap-2 sm:gap-3">
                <span
                  className={`step-dot shrink-0 ${i <= step ? "active" : ""}`}
                  aria-current={i === step ? "step" : undefined}
                  aria-hidden={i === step ? undefined : true}
                />
                {i < step ? (
                  <button
                    type="button"
                    onClick={() => handleStepClick(i)}
                    className="whitespace-nowrap font-mono text-[10px] uppercase tracking-widest text-white/70 hover:text-white sm:text-xs"
                  >
                    {s}
                  </button>
                ) : (
                  <span
                    className={`whitespace-nowrap font-mono text-[10px] uppercase tracking-widest sm:text-xs ${
                      i === step ? "text-white" : "text-white/30"
                    }`}
                  >
                    {s}
                  </span>
                )}
                {i < STEPS.length - 1 && (
                  <span className="h-px w-4 shrink-0 bg-white/10 sm:w-6" aria-hidden />
                )}
              </li>
            ))}
          </ol>
        </nav>
      </div>

      {step === 0 && (
        <BrandStep brands={brands} onSelect={selectBrand} selected={brand} />
      )}
      {step === 1 && (
        <ModelStep
          models={models}
          brand={brand}
          onSelect={selectModel}
          selected={model}
        />
      )}
      {step === 2 && (
        <ProductStep
          products={products}
          onSelect={selectProduct}
          selected={product}
        />
      )}
      {step === 3 && brand && model && product && (
        <DesignStep
          brand={brand}
          model={model}
          product={product}
          onDone={() => {
            if (!user) {
              navigate("/login?next=/checkout");
              return;
            }
            navigate("/checkout");
          }}
        />
      )}
    </div>
  );
}

function BrandStep({ brands, onSelect, selected }) {
  return (
    <div>
      <div className="label-eyebrow">Step 01</div>
      <h1 className="font-display text-4xl lg:text-5xl mt-3 mb-10">
        Pick your phone brand.
      </h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {brands.map((b) => (
          <button
            key={b.id}
            data-testid={`brand-${b.slug}`}
            onClick={() => onSelect(b)}
            className={`glass glass-hover rounded-2xl p-8 text-left transition-transform hover:scale-[1.02] flex flex-col gap-4 ${selected?.id === b.id ? "ring-2 ring-brand" : ""}`}
          >
            <CatalogImage
              type="brand"
              url={b.logo_url}
              name={b.name}
              className="h-16 w-16"
            />
            <div>
              <div className="font-display text-2xl">{b.name}</div>
              <div className="font-mono text-xs text-white/40 mt-1">Tap to select</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function ModelStep({ models, brand, onSelect, selected }) {
  const [query, setQuery] = useState("");
  const filtered = filterModelsByQuery(models, query);

  return (
    <div>
      <div className="label-eyebrow">Step 02 · {brand?.name}</div>
      <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl mt-3 mb-6 sm:mb-8">
        Which model do you have?
      </h1>
      <div className="sticky top-16 z-20 -mx-6 mb-6 bg-white/95 px-6 py-3 backdrop-blur md:top-[4.5rem] sm:static sm:mx-0 sm:bg-transparent sm:px-0 sm:py-0 sm:backdrop-blur-none">
        <label htmlFor="customize-model-search" className="sr-only">
          Search phone model
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            id="customize-model-search"
            data-testid="customize-model-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${brand?.name || "phone"} model`}
            autoComplete="off"
            enterKeyHint="search"
            className="storefront-input w-full rounded-2xl border border-neutral-200 bg-white py-3.5 pl-11 pr-12 text-base text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-brand"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-neutral-400 hover:text-neutral-800"
              aria-label="Clear model search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <p className="mt-2 text-xs text-neutral-500">
          {filtered.length} {filtered.length === 1 ? "model" : "models"}
          {query.trim() ? ` matching “${query.trim()}”` : ""}
        </p>
      </div>
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-10 text-center text-sm text-neutral-500">
          No models match that search. Try a shorter name, like “15” or “S24”.
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {filtered.map((m) => (
            <button
              key={m.id}
              data-testid={`model-${m.id}`}
              onClick={() => onSelect(m)}
              className={`glass glass-hover rounded-2xl p-3 sm:p-4 text-left flex flex-col gap-3 ${selected?.id === m.id ? "ring-2 ring-brand" : ""}`}
            >
              <CatalogImage
                type="model"
                url={m.image_url}
                name={m.name}
                className="w-full aspect-square rounded-xl"
              />
              <div>
                <div className="font-medium text-sm sm:text-base">{m.name}</div>
                <div className="font-mono text-xs text-white/40 mt-1">{brand?.name}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ProductStep({ products, onSelect, selected }) {
  return (
    <div>
      <div className="label-eyebrow">Step 03 · Case material</div>
      <h1 className="font-display text-4xl lg:text-5xl mt-3 mb-10">
        Choose your finish.
      </h1>
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        {products.map((p) => (
          <button
            key={p.id}
            data-testid={`product-${p.slug}`}
            onClick={() => onSelect(p)}
            className={`glass glass-hover rounded-2xl p-6 text-left flex flex-col gap-4 ${selected?.id === p.id ? "ring-2 ring-brand" : ""}`}
          >
            <div className="aspect-square rounded-xl bg-gradient-to-br from-zinc-800 to-zinc-950 border border-white/5 grid place-items-center overflow-hidden p-4">
              <CatalogImage type="product" url={p.image_url} name={p.name} slug={p.slug} className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="font-display text-xl">{p.name}</div>
              <p className="text-xs text-white/50 mt-1 line-clamp-2">
                {p.description}
              </p>
              <div className="mt-3 font-mono text-sm text-brand">₹{p.price}</div>
            </div>
          </button>
        ))}
      </div>
      {products.length === 0 && (
        <div className="glass rounded-2xl p-8 text-center text-white/55">
          No active case types are configured for this phone model yet.
        </div>
      )}
    </div>
  );
}

function DesignStep({ brand, model, product, onDone }) {
  const { addToCart } = useCart();
  const canvasContainerRef = useRef(null);
  const rendererRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadedUrl, setUploadedUrl] = useState(null);
  const [artworkPreview, setArtworkPreview] = useState(null);
  const uploadSeqRef = useRef(0);
  const [templateReady, setTemplateReady] = useState(false);
  const [hasTemplate, setHasTemplate] = useState(false);
  const [templateId, setTemplateId] = useState(null);
  const [initError, setInitError] = useState(null);
  const [caseColorId, setCaseColorId] = useState(DEFAULT_CASE_COLOR_ID);
  const [customCaseHex, setCustomCaseHex] = useState("#ffffff");
  const [specialInstructions, setSpecialInstructions] = useState(
    () => String(getDraft().notes || "").slice(0, 500)
  );

  useEffect(() => {
    let disposed = false;
    const container = canvasContainerRef.current;
    if (!container) return undefined;

    const initialHex = getCaseColorHex(DEFAULT_CASE_COLOR_ID);
    const renderer = new TemplateRenderer({
      containerEl: container,
      allowOverflow: false,
      editMode: false, // hide print-area dashed guide on customer canvas
      maxHeight: 560,
      caseColor: initialHex,
    });
    rendererRef.current = renderer;

    (async () => {
      try {
        await renderer.init();
        if (disposed) return;
        await renderer.loadForModel({
          modelId: model.id,
          caseTypeSlug: product.slug,
        });
        if (disposed) return;
        renderer.setCaseColor(getCaseColorHex(caseColorId === "custom" ? customCaseHex : caseColorId));
        setHasTemplate(Boolean(renderer.overlayUrl || renderer.template));
        // Demo fallback has no DB id — keep null so orders don't reference a fake template.
        setTemplateId(renderer.template?.is_demo ? null : renderer.template?.id || null);
        setInitError(null);
        if (renderer.printArea) {
          console.info("[Customize] print area", renderer.printArea);
        }
      } catch (err) {
        console.error("[Customize] template renderer init failed", err);
        if (!disposed) setInitError(err?.message || "Canvas failed to load");
      } finally {
        if (!disposed) setTemplateReady(true);
      }
    })();

    return () => {
      disposed = true;
      try {
        renderer.dispose();
      } catch (e) {
        console.warn("[Customize] dispose error", e);
      }
      rendererRef.current = null;
      setArtworkPreview((prev) => {
        if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
        return null;
      });
      setUploadedUrl(null);
    };
    // Re-init only when model/case type changes; color updates via setCaseColor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.id, product.slug]);

  const applyCaseColor = (id, hexOverride) => {
    const hex = hexOverride || getCaseColorHex(id);
    setCaseColorId(id);
    rendererRef.current?.setCaseColor(hex);
    setDraft({ case_color: hex, case_color_id: id });
  };

  const onDrop = async (files) => {
    const file = files[0];
    if (!file) return;
    const renderer = rendererRef.current;
    if (!renderer) return;

    // Only the latest upload wins — replace previous artwork preview + canvas image.
    const seq = ++uploadSeqRef.current;
    const localPreview = URL.createObjectURL(file);
    setArtworkPreview((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return localPreview;
    });
    setUploadedUrl(null);

    try {
      await renderer.setArtworkFromFile(file);
      if (seq !== uploadSeqRef.current) return;
    } catch (error) {
      console.error("Failed to load the selected design", error);
      if (seq === uploadSeqRef.current) {
        toast.error("Could not load this image");
        setArtworkPreview((prev) => {
          if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
          return null;
        });
      }
      return;
    }

    setUploading(true);
    const form = new FormData();
    form.append("file", file);
    try {
      const r = await api.post("/upload/design", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (seq !== uploadSeqRef.current) return;
      setUploadedUrl(r.data.url);
      setDraft({ design_url: r.data.url });
      toast.success("Artwork updated — previous image replaced");
    } catch (e) {
      console.error(e);
      if (seq === uploadSeqRef.current) toast.error("Upload failed");
    } finally {
      if (seq === uploadSeqRef.current) setUploading(false);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "image/*": [".jpg", ".jpeg", ".png", ".webp"] },
    multiple: false,
  });

  const rotate = () => rendererRef.current?.rotate(15);
  const zoom = (factor) => rendererRef.current?.zoom(factor);
  const clearImg = () => {
    rendererRef.current?.clearArtwork();
    setUploadedUrl(null);
    setArtworkPreview((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return null;
    });
    uploadSeqRef.current += 1;
  };

  const currentCaseHex = getCaseColorHex(
    caseColorId === "custom" ? customCaseHex : caseColorId
  );

  const handleAddToCart = async () => {
    const draft = getDraft();
    if (!draft.brand || !draft.model || !draft.product || !uploadedUrl || saving) return;
    const renderer = rendererRef.current;

    setSaving(true);
    try {
      // Persist both original upload (design_url) and edited canvas preview.
      const preview_url = await uploadEditedPreview(renderer, uploadedUrl);
      const print = renderer?.getPrintPayload() || {};
      const case_color = print.case_color || currentCaseHex;

      const notes = specialInstructions.trim().slice(0, 500) || null;
      setDraft({ notes });

      addToCart({
        template_product_id: null,
        brand: draft.brand,
        model: draft.model,
        product: draft.product,
        design_url: uploadedUrl,
        preview_url: preview_url || uploadedUrl,
        design_transform: print.design_transform,
        template_id: print.template_id || templateId,
        case_color,
        notes,
        quantity: 1,
      });

      toast.success("Design added to cart");
    } catch (e) {
      console.error(e);
      toast.error("Failed to add to cart");
    } finally {
      setSaving(false);
    }
  };

  const handleContinue = async () => {
    if (!uploadedUrl || saving) return;
    const renderer = rendererRef.current;
    setSaving(true);
    try {
      // Persist both original upload (design_url) and edited canvas preview.
      const preview_url = await uploadEditedPreview(renderer, uploadedUrl);
      const print = renderer?.getPrintPayload() || {};
      // Replace draft so a prior shop/cart checkout cannot leak into summary
      replaceDraft({
        source: "custom",
        preview_url: preview_url || uploadedUrl,
        design_url: uploadedUrl,
        design_transform: print.design_transform,
        template_id: print.template_id || templateId,
        case_color: print.case_color || currentCaseHex,
        brand,
        model,
        product,
        notes: specialInstructions.trim().slice(0, 500) || null,
      });
      onDone();
    } catch (e) {
      console.error(e);
      toast.error("Failed to save design");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid="design-step">
      <div className="label-eyebrow">Step 04 · Live customizer</div>
      <h1 className="font-display text-4xl lg:text-5xl mt-3 mb-8">
        Make it yours.
      </h1>
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 glass rounded-2xl overflow-hidden min-h-[400px] lg:min-h-[600px] relative flex flex-col items-center justify-center p-4">
          {!templateReady && (
            <div className="absolute inset-0 z-20 grid place-items-center bg-black/40 text-white/50 text-sm">
              Loading canvas…
            </div>
          )}
          {initError && (
            <div className="absolute inset-x-4 top-4 z-20 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {initError}
            </div>
          )}
          <div
            ref={canvasContainerRef}
            className={`case-canvas-host w-full max-w-[420px] mx-auto overflow-hidden flex justify-center items-center ${!hasTemplate && templateReady ? "rounded-[40px] border-[6px] border-solid border-zinc-900 shadow-[inset_0_0_40px_rgba(0,0,0,0.6)]" : ""}`}
            data-testid="case-canvas-host"
          />
          <div className="absolute bottom-4 left-4 font-mono text-[10px] uppercase tracking-widest text-white/40">
            {brand.name} · {model.name} · {product.name}
          </div>
        </div>

        <div className="lg:col-span-4 glass rounded-2xl p-4 sm:p-6 flex flex-col gap-5">
          <div>
            <div className="label-eyebrow mb-3">Upload artwork</div>
            <div
              {...getRootProps()}
              data-testid="dropzone"
              className={`glass-2 rounded-xl p-6 text-center cursor-pointer border border-dashed ${isDragActive ? "border-brand bg-brand/5" : "border-white/15"}`}
            >
              <input {...getInputProps()} />
              <Upload className="w-6 h-6 mx-auto text-brand" />
              <div className="mt-3 text-sm">
                Drop image here or <span className="text-brand">browse</span>
              </div>
              <div className="text-xs text-white/40 mt-1">JPG · PNG · WEBP</div>
            </div>
            {uploading && (
              <div className="text-xs text-white/50 mt-2">Uploading artwork…</div>
            )}
            {saving && (
              <div className="text-xs text-white/50 mt-2">Saving edited preview…</div>
            )}
            <p className="text-[11px] text-white/40 mt-2">
              New uploads replace the previous artwork — only the latest image stays on the case.
            </p>
          </div>

          {(artworkPreview || uploadedUrl) && (
            <div>
              <div className="label-eyebrow mb-3">Your artwork</div>
              <div className="flex items-center gap-3">
                <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-brand/50 bg-white/5 shrink-0">
                  <img
                    src={artworkPreview || uploadedUrl}
                    alt="Current artwork"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-brand text-black grid place-items-center">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                </div>
                <div className="min-w-0 text-xs text-white/55">
                  <div className="text-white/80 font-medium">Active design</div>
                  <div className="mt-0.5">Upload again anytime to replace this image.</div>
                </div>
              </div>
            </div>
          )}

          <div>
            <div className="label-eyebrow mb-3">Case color</div>
            <div
              className="flex flex-wrap gap-2.5"
              data-testid="case-color-swatches"
              role="listbox"
              aria-label="Case color"
            >
              {CASE_COLOR_OPTIONS.map((opt) => {
                const selected = caseColorId === opt.id;
                const light = isLightCaseColor(opt.hex);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    title={opt.label}
                    data-testid={`case-color-${opt.id}`}
                    onClick={() => applyCaseColor(opt.id)}
                    className={`relative w-8 h-8 rounded-full border-2 transition-all shrink-0 ${
                      selected
                        ? "border-brand scale-110 shadow-[0_0_10px_rgba(109,177,97,0.4)]"
                        : light
                          ? "border-white/30 hover:border-white/50"
                          : "border-white/10 hover:border-white/30"
                    }`}
                    style={{ backgroundColor: opt.hex }}
                  />
                );
              })}
              <label
                title="Custom color"
                className={`relative w-8 h-8 rounded-full border-2 overflow-hidden cursor-pointer shrink-0 ${
                  caseColorId === "custom"
                    ? "border-brand scale-110"
                    : "border-white/20 hover:border-white/40"
                }`}
                style={{
                  background:
                    "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)",
                }}
              >
                <input
                  type="color"
                  value={customCaseHex}
                  aria-label="Custom case color"
                  data-testid="case-color-custom"
                  className="absolute inset-0 opacity-0 cursor-pointer"
                  onChange={(e) => {
                    const hex = e.target.value.toUpperCase();
                    setCustomCaseHex(hex);
                    applyCaseColor("custom", hex);
                  }}
                />
              </label>
            </div>
            <div className="text-xs text-white/40 mt-2">
              Default white ·{" "}
              {caseColorId === "custom"
                ? customCaseHex
                : getCaseColorById(caseColorId)?.label || "White"}
            </div>
          </div>

          <div>
            <div className="label-eyebrow mb-3">Adjust</div>
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => zoom(1.1)}
                data-testid="zoom-in"
                className="glass-2 rounded-lg p-3 grid place-items-center hover:bg-white/10"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => zoom(0.9)}
                data-testid="zoom-out"
                className="glass-2 rounded-lg p-3 grid place-items-center hover:bg-white/10"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={rotate}
                data-testid="rotate"
                className="glass-2 rounded-lg p-3 grid place-items-center hover:bg-white/10"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={clearImg}
                data-testid="clear-img"
                className="glass-2 rounded-lg p-3 grid place-items-center hover:bg-white/10"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-white/40 mt-2">
              Drag · scroll/pinch zoom · double-click reset. Artwork is clipped to the print area (camera/flash holes punched out).
            </div>
          </div>

          <div>
            <label className="label-eyebrow mb-3 block" htmlFor="special-instructions">
              Additional message / special instructions
            </label>
            <textarea
              id="special-instructions"
              data-testid="special-instructions"
              value={specialInstructions}
              onChange={(e) => {
                const next = e.target.value.slice(0, 500);
                setSpecialInstructions(next);
                setDraft({ notes: next });
              }}
              rows={3}
              maxLength={500}
              placeholder="Optional notes for print (placement, text spelling, gift message…)"
              className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-1 focus:ring-brand resize-y min-h-[88px]"
            />
            <div className="mt-1.5 text-[11px] text-white/35 text-right">
              {specialInstructions.length}/500
            </div>
          </div>

          <div className="glass-2 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between text-sm text-white/60">
              <span>Product</span>
              <span className="font-mono">₹{product.price}</span>
            </div>
            <div className="flex items-center justify-between text-sm text-white/60">
              <span>Shipping</span>
              <span className="font-mono">₹{SHIPPING_FEE}</span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <div className="font-mono text-xs text-white/40">Total</div>
              <div className="font-display text-2xl">₹{product.price + SHIPPING_FEE}</div>
            </div>
            <div className="text-xs text-white/40 text-right">
              {SHIPPING_INFO.shortNote}
            </div>
          </div>

          <div className="btn-row">
            <button
              type="button"
              data-testid="add-to-cart-btn"
              onClick={handleAddToCart}
              disabled={!uploadedUrl || saving || uploading}
              className="btn-secondary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ShoppingBag aria-hidden />
              {saving ? "Saving…" : "Add to Cart"}
            </button>
            <button
              type="button"
              data-testid="continue-checkout"
              onClick={handleContinue}
              disabled={!uploadedUrl || saving || uploading}
              className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {saving ? "Saving…" : "Buy Now"}
              <ArrowRight aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
