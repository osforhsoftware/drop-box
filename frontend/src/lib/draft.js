// Safe sessionStorage-backed customization & checkout draft (with in-memory fallback)
import { compactDraft, safeSessionStorage } from "./storageSafe";

const KEY = "form_draft";

export const getDraft = () => {
  try {
    const raw = safeSessionStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

/** Merge patch into the current draft (step-by-step customize flow). */
export const setDraft = (patch) => {
  const cur = getDraft();
  const next = compactDraft({ ...cur, ...patch });
  safeSessionStorage.setItem(KEY, JSON.stringify(next));
  return next;
};

/**
 * Replace the entire draft. Use when starting a new checkout path
 * (shop Buy Now, cart checkout, customize Continue) so a previous
 * custom design preview cannot leak into the order summary.
 */
export const replaceDraft = (data) => {
  const next = compactDraft(data && typeof data === "object" ? data : {});
  safeSessionStorage.setItem(KEY, JSON.stringify(next));
  return next;
};

export const clearDraft = () => safeSessionStorage.removeItem(KEY);
