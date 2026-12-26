import { useEffect, useState } from "react";
import { Check, Copy, X } from "lucide-react";
import { copyPromoCode, hasPromoCode, isLightColor, offerFromApi } from "../lib/popupOffer";

export default function OfferPopupCard({
  offer,
  preview = false,
  onClose,
  onCta,
  closeOnCta = true,
}) {
  const data = offerFromApi(offer);
  const showPromo = hasPromoCode(data);
  const light = isLightColor(data.bgColor);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    const ok = await copyPromoCode(data.promoCode);
    if (ok) setCopied(true);
  };

  const handleCta = (event) => {
    if (preview) {
      event.preventDefault();
      return;
    }
    onCta?.(event);
    if (closeOnCta) onClose?.();
  };

  return (
    <div
      className={`offer-popup-card offer-popup-card--pattern-${data.bgPattern}${preview ? " offer-popup-card--preview" : ""}${light ? " offer-popup-card--light" : ""}`}
      data-testid={preview ? "offer-popup-preview" : "offer-popup-card"}
      style={{ "--popup-bg": data.bgColor }}
    >
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          data-testid="offer-popup-close"
          className="offer-popup-close"
          aria-label="Close popup"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      <p className="offer-popup-brand">{data.brandLabel}</p>

      {data.badgeText && (
        <div className="offer-popup-badge">
          <span className="offer-popup-dot" aria-hidden="true" />
          <span>{data.badgeText}</span>
        </div>
      )}

      <h2 id={preview ? undefined : "offer-popup-headline"} className="offer-popup-headline">{data.headline}</h2>
      {data.description && <p className="offer-popup-description">{data.description}</p>}

      <div className="offer-popup-divider" aria-hidden="true" />

      {showPromo && (
        <div className="offer-popup-promo" data-testid="offer-popup-promo">
          <div className="offer-popup-promo-code font-mono">{data.promoCode}</div>
          <button
            type="button"
            className="offer-popup-copy"
            onClick={handleCopy}
            aria-label={copied ? "Promo code copied" : `Copy promo code ${data.promoCode}`}
            data-testid="offer-popup-copy"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? "Copied!" : "Copy"}</span>
          </button>
        </div>
      )}

      {data.offerNote && <p className="offer-popup-note">{data.offerNote}</p>}

      <button
        type="button"
        className="offer-popup-cta"
        onClick={handleCta}
        data-testid="offer-popup-cta"
      >
        {data.buttonText}
      </button>

      {onClose && (
        <button
          type="button"
          className="offer-popup-dismiss"
          onClick={onClose}
          data-testid="offer-popup-browse"
        >
          No thanks, I'll just browse
        </button>
      )}
    </div>
  );
}
