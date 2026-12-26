import { useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api";
import { Plus, Trash2, Pencil, X } from "lucide-react";
import OfferPopupCard from "../../components/OfferPopupCard";
import {
  POPUP_BG_PRESETS,
  POPUP_PATTERNS,
  emptyPopupForm,
  formFromOffer,
  offerFromApi,
  payloadFromForm,
} from "../../lib/popupOffer";

export default function AdminPopupOffers() {
  const [offers, setOffers] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyPopupForm);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const load = () => api.get("/admin/popup-offers").then((r) => setOffers(r.data || []));
  useEffect(() => { load(); }, []);

  const previewOffer = useMemo(() => offerFromApi({
    title: form.title,
    link_url: form.linkUrl,
    brand_label: form.brandLabel,
    badge_text: form.badgeText,
    headline: form.headline,
    description: form.description,
    promo_code: form.promoCode,
    offer_note: form.offerNote,
    button_text: form.buttonText,
    bg_color: form.bgColor,
    bg_pattern: form.bgPattern,
  }), [form]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyPopupForm());
    setErr("");
    setShowForm(true);
  };

  const openEdit = (offer) => {
    setEditing(offer);
    setForm(formFromOffer(offer));
    setErr("");
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditing(null);
    setForm(emptyPopupForm());
    setErr("");
  };

  const set = (key, value) => setForm({ ...form, [key]: value });

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setSaving(true);
    try {
      const payload = payloadFromForm(form);
      if (editing) {
        await api.patch(`/admin/popup-offers/${editing.id}`, payload);
      } else {
        await api.post("/admin/popup-offers", payload);
      }
      closeForm();
      load();
    } catch (e) {
      setErr(e.response?.data?.detail || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = async (offer) => {
    await api.patch(`/admin/popup-offers/${offer.id}`, { enabled: !offer.enabled });
    load();
  };

  const del = async (offer) => {
    if (!confirm(`Delete popup offer "${offer.title}"?`)) return;
    try {
      await api.delete(`/admin/popup-offers/${offer.id}`);
      load();
    } catch (e) {
      alert(e.response?.data?.detail || "Delete failed");
    }
  };

  const fmtDate = (iso) => {
    if (!iso) return "—";
    return new Date(iso).toLocaleDateString();
  };

  return (
    <div data-testid="admin-popup-offers">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="label-eyebrow">Marketing</div>
          <h1 className="font-display text-3xl mt-2">Popup Offers</h1>
          <p className="text-sm text-white/50 mt-2 max-w-xl">
            Code-rendered homepage popup with a copyable promo code. Schedule and enable it like before.
          </p>
        </div>
        <button data-testid="add-popup-offer" onClick={openCreate} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" /> New popup
        </button>
      </div>

      <div className="glass rounded-xl overflow-x-auto mt-6">
        <table className="w-full text-sm min-w-[720px]">
          <thead className="text-left text-white/50 border-b border-white/[0.06]">
            <tr>
              <th className="p-3">Headline</th>
              <th className="p-3">Title</th>
              <th className="p-3">Promo</th>
              <th className="p-3">Link</th>
              <th className="p-3">Schedule</th>
              <th className="p-3">Status</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {offers.map((offer) => {
              const item = offerFromApi(offer);
              return (
                <tr key={offer.id} className="border-b border-white/[0.04] hover:bg-white/[0.02]">
                  <td className="p-3 font-medium">{item.headline}</td>
                  <td className="p-3 text-white/70">{item.title}</td>
                  <td className="p-3 font-mono text-xs text-brand">{item.promoCode || "—"}</td>
                  <td className="p-3 text-white/60 font-mono text-xs max-w-[140px] truncate">
                    {item.linkUrl || "—"}
                  </td>
                  <td className="p-3 text-white/60 text-xs">
                    {fmtDate(offer.starts_at)} → {fmtDate(offer.ends_at)}
                  </td>
                  <td className="p-3">
                    <button
                      onClick={() => toggleEnabled(offer)}
                      className={`px-2 py-1 rounded-md text-xs border ${offer.enabled ? "border-emerald-500/40 text-emerald-400" : "border-white/10 text-white/40"}`}
                    >
                      {offer.enabled ? "Active" : "Disabled"}
                    </button>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <button onClick={() => openEdit(offer)} className="text-white/60 hover:text-white">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => del(offer)} className="text-white/40 hover:text-red-400">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {offers.length === 0 && (
              <tr><td colSpan={7} className="p-8 text-center text-white/40">No popup offers yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 bg-black/70 grid place-items-center p-4 overflow-y-auto" onClick={closeForm}>
          <form
            data-testid="popup-offer-form"
            onClick={(e) => e.stopPropagation()}
            onSubmit={submit}
            className="glass rounded-2xl p-6 w-full max-w-5xl my-8"
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-xl">{editing ? "Edit popup offer" : "New popup offer"}</h2>
              <button type="button" onClick={closeForm} className="text-white/50 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div className="space-y-4">
                <Field label="Title" value={form.title} onChange={(v) => set("title", v)} placeholder="First purchase offer" required />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Brand label" value={form.brandLabel} onChange={(v) => set("brandLabel", v)} placeholder="CASEBOX." />
                  <Field label="Badge text" value={form.badgeText} onChange={(v) => set("badgeText", v)} placeholder="FIRST PURCHASE OFFER" />
                </div>
                <Field label="Headline" value={form.headline} onChange={(v) => set("headline", v)} placeholder="Welcome to CASEBOX" />
                <TextArea label="Description" value={form.description} onChange={(v) => set("description", v)} placeholder="Short muted description" />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Promo code" value={form.promoCode} onChange={(v) => set("promoCode", v.toUpperCase())} placeholder="FST20" />
                  <Field label="Button text" value={form.buttonText} onChange={(v) => set("buttonText", v)} placeholder="SHOP THE COLLECTION" />
                </div>
                <Field label="Offer note" value={form.offerNote} onChange={(v) => set("offerNote", v)} placeholder="Use this code on your first order • Free Shipping" />
                <Field label="Link URL (optional)" value={form.linkUrl} onChange={(v) => set("linkUrl", v)} placeholder="/customize" />

                <div>
                  <label className="label-eyebrow block mb-2">Background color</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={form.bgColor}
                      onChange={(e) => set("bgColor", e.target.value)}
                      className="h-11 w-14 cursor-pointer rounded-lg border border-white/10 bg-transparent p-1"
                      data-testid="popup-bg-color"
                      aria-label="Background color"
                    />
                    <input
                      type="text"
                      value={form.bgColor}
                      onChange={(e) => set("bgColor", e.target.value)}
                      placeholder="#0e120d"
                      className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-4 py-3 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-brand"
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {POPUP_BG_PRESETS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => set("bgColor", color)}
                        className={`h-8 w-8 rounded-full border ${form.bgColor === color ? "border-brand ring-2 ring-brand/40" : "border-white/20"}`}
                        style={{ background: color }}
                        aria-label={`Use background ${color}`}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="label-eyebrow block mb-2">Background pattern</label>
                  <div className="grid grid-cols-3 gap-2" data-testid="popup-bg-pattern">
                    {POPUP_PATTERNS.map((pattern) => (
                      <button
                        key={pattern.id}
                        type="button"
                        onClick={() => set("bgPattern", pattern.id)}
                        className={`rounded-xl border px-3 py-2 text-xs font-medium ${form.bgPattern === pattern.id ? "border-brand bg-brand/15 text-white" : "border-white/10 text-white/70 hover:border-white/25 hover:text-white"}`}
                      >
                        {pattern.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Start date" type="date" value={form.startsAt} onChange={(v) => set("startsAt", v)} />
                  <Field label="End date" type="date" value={form.endsAt} onChange={(v) => set("endsAt", v)} />
                </div>

                <label className="flex items-center gap-3 text-sm">
                  <input type="checkbox" checked={form.enabled} onChange={(e) => set("enabled", e.target.checked)} className="accent-brand" />
                  Enabled
                </label>

                {err && <div className="text-red-400 text-sm">{err}</div>}

                <button type="submit" disabled={saving} className="btn-primary w-full">
                  {saving ? "Saving…" : editing ? "Save changes" : "Create popup"}
                </button>
              </div>

              <div>
                <div className="label-eyebrow mb-3">Live preview</div>
                <div className="offer-popup-admin-preview">
                  <OfferPopupCard offer={previewOffer} preview onClose={() => {}} />
                </div>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function Field({ label, value, onChange, type = "text", placeholder, required }) {
  return (
    <div>
      <label className="label-eyebrow block mb-2">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-4 py-3 focus:outline-none focus:ring-1 focus:ring-brand"
      />
    </div>
  );
}

function TextArea({ label, value, onChange, placeholder }) {
  return (
    <div>
      <label className="label-eyebrow block mb-2">{label}</label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={3}
        className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-4 py-3 focus:outline-none focus:ring-1 focus:ring-brand resize-y min-h-[88px]"
      />
    </div>
  );
}
