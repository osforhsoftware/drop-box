import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { safeSessionStorage } from "../lib/storageSafe";
import { offerFromApi } from "../lib/popupOffer";
import OfferPopupCard from "./OfferPopupCard";

const DISMISS_PREFIX = "form_popup_dismissed_";

export default function OfferPopup() {
  const navigate = useNavigate();
  const [offer, setOffer] = useState(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    api.get("/popup-offers/active")
      .then((r) => {
        const active = r.data?.offer;
        if (!active) return;
        if (safeSessionStorage.getItem(`${DISMISS_PREFIX}${active.id}`)) return;
        setOffer(offerFromApi(active));
        setVisible(true);
      })
      .catch(() => {});
  }, []);

  const dismiss = () => {
    if (offer) safeSessionStorage.setItem(`${DISMISS_PREFIX}${offer.id}`, "1");
    setVisible(false);
  };

  useEffect(() => {
    if (!visible) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") dismiss();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [visible, offer]);

  if (!visible || !offer) return null;

  const linkUrl = offer.linkUrl?.trim() || "/shop";
  const isExternal = /^https?:\/\//i.test(linkUrl);

  const handleCta = () => {
    if (isExternal) {
      window.open(linkUrl, "_blank", "noopener,noreferrer");
      return;
    }
    navigate(linkUrl);
  };

  return createPortal(
    <div
      data-testid="offer-popup"
      className="offer-popup fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
      onClick={dismiss}
      role="dialog"
      aria-modal="true"
      aria-labelledby="offer-popup-headline"
      aria-label={offer.title || "Promotional offer"}
    >
      <div
        className="offer-popup-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <OfferPopupCard offer={offer} onClose={dismiss} onCta={handleCta} />
      </div>
    </div>,
    document.body,
  );
}
