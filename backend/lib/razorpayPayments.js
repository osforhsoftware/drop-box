const crypto = require("crypto");
const Razorpay = require("razorpay");
const { resolveImageSettings } = require("./imageSettings");

const PAYMENT_METHODS = Object.freeze(["manual_upi", "razorpay"]);
const SECRET_SETTINGS_KEYS = Object.freeze([
  "razorpay_key_secret",
  "razorpay_webhook_secret",
  "razorpay_secret",
  "key_secret",
  "webhook_secret",
]);

function getRazorpayKeyId() {
  return String(process.env.RAZORPAY_KEY_ID || "").trim();
}

function getRazorpayKeySecret() {
  return String(process.env.RAZORPAY_KEY_SECRET || "").trim();
}

function getRazorpayWebhookSecret() {
  return String(process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();
}

function isRazorpayConfigured() {
  return Boolean(getRazorpayKeyId() && getRazorpayKeySecret());
}

function getRazorpayClient() {
  const key_id = getRazorpayKeyId();
  const key_secret = getRazorpayKeySecret();
  if (!key_id || !key_secret) {
    const err = new Error("Razorpay is not configured on the server");
    err.status = 503;
    err.code = "RAZORPAY_NOT_CONFIGURED";
    throw err;
  }
  return new Razorpay({ key_id, key_secret });
}

/** Convert INR amount (rupees) to paise for Razorpay. */
function amountToPaise(amountInr) {
  const n = Number(amountInr);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n * 100);
}

function normalizePaymentMethod(value) {
  const method = String(value || "").trim().toLowerCase();
  return PAYMENT_METHODS.includes(method) ? method : "manual_upi";
}

/** Strip secrets and shape settings for API responses. */
function toPublicSettings(doc = {}) {
  const out = { ...doc };
  for (const key of SECRET_SETTINGS_KEYS) {
    delete out[key];
  }
  out.payment_method = normalizePaymentMethod(out.payment_method);
  // Public key only — prefer env, fall back to stored public key_id
  const envKeyId = getRazorpayKeyId();
  if (envKeyId) {
    out.razorpay_key_id = envKeyId;
  } else if (out.razorpay_key_id) {
    out.razorpay_key_id = String(out.razorpay_key_id).trim();
  } else {
    out.razorpay_key_id = null;
  }
  return { ...out, ...resolveImageSettings(out) };
}

/** Whitelist fields admins may update; never persist secrets from the client. */
function sanitizeSettingsUpdate(body = {}) {
  const update = {};
  if (body.upi_id != null) update.upi_id = String(body.upi_id).trim();
  if (body.merchant_name != null) update.merchant_name = String(body.merchant_name).trim();
  if (body.whatsapp_number != null) update.whatsapp_number = String(body.whatsapp_number).trim();
  if (body.currency != null) update.currency = String(body.currency).trim().toUpperCase() || "INR";
  if (body.payment_method != null) {
    update.payment_method = normalizePaymentMethod(body.payment_method);
  }
  // Public key_id only — ignore any secret fields the client might send
  if (body.razorpay_key_id != null) {
    update.razorpay_key_id = String(body.razorpay_key_id).trim();
  }
  return update;
}

function defaultSettings() {
  return {
    id: "main",
    upi_id: "merchant@upi",
    merchant_name: "CASEBOX",
    whatsapp_number: "+919999999999",
    currency: "INR",
    payment_method: "manual_upi",
    razorpay_key_id: getRazorpayKeyId() || null,
    ...resolveImageSettings({}),
  };
}

async function createRazorpayOrderForAppOrder(appOrder) {
  const amountPaise = amountToPaise(appOrder.amount);
  if (amountPaise < 100) {
    const err = new Error("Order amount must be at least ₹1.00");
    err.status = 400;
    throw err;
  }

  const currency = String(appOrder.currency || "INR").toUpperCase();
  const client = getRazorpayClient();

  try {
    const rzOrder = await client.orders.create({
      amount: amountPaise,
      currency,
      receipt: String(appOrder.order_id).slice(0, 40),
      notes: {
        order_id: appOrder.order_id,
        app_order_uuid: appOrder.id,
      },
    });
    return {
      razorpay_order_id: rzOrder.id,
      amount: rzOrder.amount,
      currency: rzOrder.currency,
      key_id: getRazorpayKeyId(),
      receipt: rzOrder.receipt,
    };
  } catch (err) {
    const statusCode = err?.statusCode || err?.status;
    const wrapped = new Error(err?.error?.description || err.message || "Razorpay order creation failed");
    if (statusCode === 401 || statusCode === 403) {
      wrapped.status = 401;
    } else {
      wrapped.status = 500;
    }
    wrapped.cause = err;
    throw wrapped;
  }
}

function safeTimingEqualHex(a, b) {
  const left = String(a || "");
  const right = String(b || "");
  if (!left || !right || left.length !== right.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(left, "utf8"), Buffer.from(right, "utf8"));
  } catch {
    return false;
  }
}

/**
 * Verify Checkout success callback signature.
 * HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id, KEY_SECRET)
 */
function verifyCheckoutSignature({ razorpay_order_id, razorpay_payment_id, razorpay_signature }) {
  const secret = getRazorpayKeySecret();
  if (!secret) return false;
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) return false;
  const payload = `${razorpay_order_id}|${razorpay_payment_id}`;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return safeTimingEqualHex(expected, razorpay_signature);
}

/** Verify X-Razorpay-Signature for webhook raw body. */
function verifyWebhookSignature(rawBody, signatureHeader) {
  const secret = getRazorpayWebhookSecret();
  if (!secret) {
    const err = new Error("Razorpay webhook secret is not configured");
    err.status = 503;
    err.code = "WEBHOOK_SECRET_MISSING";
    throw err;
  }
  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody || ""), "utf8");
  const expected = crypto.createHmac("sha256", secret).update(body).digest("hex");
  return safeTimingEqualHex(expected, signatureHeader);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function paymentStatus(payment) {
  return String(payment?.status || "").toLowerCase();
}

function wrapRazorpayError(err, fallbackMessage, code) {
  const wrapped = new Error(err?.error?.description || err.message || fallbackMessage);
  wrapped.status = err?.statusCode === 401 || err?.statusCode === 403 ? 401 : 502;
  wrapped.code = code;
  wrapped.cause = err;
  return wrapped;
}

/**
 * Checkout often returns while the payment is still "authorized".
 * Amount, currency, and order id must match before we capture or approve it.
 * allowAuthorized is only for the check that runs before capture.
 */
function paymentMismatch(payment, appOrder, { allowAuthorized = false } = {}) {
  const status = paymentStatus(payment);
  const expectedPaise = amountToPaise(appOrder.amount);
  const expectedCurrency = String(appOrder.currency || "INR").toUpperCase();
  const paidAmount = Number(payment?.amount);
  const paidCurrency = String(payment?.currency || "").toUpperCase();
  const statusOk = status === "captured" || (allowAuthorized && status === "authorized");

  if (!statusOk) {
    const err = new Error(`Payment status is "${status || "unknown"}", expected "captured"`);
    err.status = 400;
    err.code = "PAYMENT_NOT_CAPTURED";
    err.payment = payment;
    return err;
  }
  if (paidCurrency !== expectedCurrency) {
    const err = new Error(`Payment currency mismatch (got ${paidCurrency}, expected ${expectedCurrency})`);
    err.status = 400;
    err.code = "CURRENCY_MISMATCH";
    err.payment = payment;
    return err;
  }
  if (paidAmount !== expectedPaise) {
    const err = new Error(
      `Payment amount mismatch (got ${paidAmount} paise, expected ${expectedPaise} paise)`
    );
    err.status = 400;
    err.code = "AMOUNT_MISMATCH";
    err.payment = payment;
    return err;
  }
  if (appOrder.razorpay_order_id && payment?.order_id && payment.order_id !== appOrder.razorpay_order_id) {
    const err = new Error("Payment does not belong to this Razorpay order");
    err.status = 400;
    err.code = "ORDER_ID_MISMATCH";
    err.payment = payment;
    return err;
  }
  return null;
}

function toPaymentDetails(payment) {
  return {
    id: payment.id,
    order_id: payment.order_id || null,
    amount: Number(payment.amount),
    currency: String(payment.currency || "").toUpperCase(),
    status: paymentStatus(payment),
    method: payment.method || null,
    email: payment.email || null,
    contact: payment.contact || null,
    captured_at: payment.captured_at || null,
    raw: payment,
  };
}

async function fetchPaymentById(client, razorpay_payment_id) {
  try {
    return await client.payments.fetch(razorpay_payment_id);
  } catch (err) {
    throw wrapRazorpayError(err, "Could not fetch payment from Razorpay", "RAZORPAY_FETCH_FAILED");
  }
}

/** Manual-capture accounts (and UPI) leave a successful charge as "authorized". */
async function captureIfAuthorized(client, payment) {
  if (paymentStatus(payment) !== "authorized") return payment;
  try {
    const captured = await client.payments.capture(payment.id, Number(payment.amount), payment.currency);
    if (captured && paymentStatus(captured) === "captured") return captured;
  } catch (err) {
    const description = String(err?.error?.description || err.message || "");
    const refetched = await fetchPaymentById(client, payment.id).catch(() => null);
    if (refetched && paymentStatus(refetched) === "captured") return refetched;
    if (!/already been captured/i.test(description)) {
      throw wrapRazorpayError(err, "Could not capture authorized payment", "PAYMENT_CAPTURE_FAILED");
    }
  }
  return fetchPaymentById(client, payment.id);
}

/**
 * Second independent check: fetch payment from Razorpay and confirm
 * status/amount/currency against our order (never trust client alone).
 * An authorized payment that matches the order is captured here, then approved.
 */
async function fetchAndConfirmPayment(razorpay_payment_id, appOrder) {
  const client = getRazorpayClient();
  let payment = await fetchPaymentById(client, razorpay_payment_id);
  const beforeCapture = paymentMismatch(payment, appOrder, { allowAuthorized: true });
  if (beforeCapture) throw beforeCapture;

  payment = await captureIfAuthorized(client, payment);
  const afterCapture = paymentMismatch(payment, appOrder, { allowAuthorized: false });
  if (afterCapture) throw afterCapture;
  return toPaymentDetails(payment);
}

const OPEN_PAYMENT_STATUSES = new Set(["created", "pending", "authenticated"]);

/**
 * Look up the Razorpay order itself. Used when Checkout closes without a
 * success callback — common after UPI app-switch — but the charge succeeded.
 * payment is null when nothing captured/authorized is visible yet.
 * inFlight means Razorpay still has a payment that can succeed, so the order
 * must not be marked failed.
 */
async function reconcileOrderPayment(appOrder, { attempts = 1, delayMs = 1000 } = {}) {
  if (!appOrder?.razorpay_order_id) return { payment: null, inFlight: false };
  const client = getRazorpayClient();
  const tries = Math.max(1, Number(attempts) || 1);
  let lastFetchError = null;
  let sawInFlight = false;

  for (let attempt = 0; attempt < tries; attempt += 1) {
    if (attempt > 0 && delayMs > 0) await sleep(delayMs);

    let collection;
    try {
      collection = await client.orders.fetchPayments(appOrder.razorpay_order_id);
      lastFetchError = null;
    } catch (err) {
      lastFetchError = wrapRazorpayError(err, "Could not fetch Razorpay order payments", "RAZORPAY_FETCH_FAILED");
      if (lastFetchError.status === 401) throw lastFetchError;
      continue;
    }

    const items = Array.isArray(collection?.items) ? collection.items : [];
    const settled = items.filter((item) => paymentStatus(item) === "captured" || paymentStatus(item) === "authorized");
    if (items.some((item) => OPEN_PAYMENT_STATUSES.has(paymentStatus(item)))) {
      sawInFlight = true;
    }
    if (!settled.length) continue;

    const match = settled.find((item) => paymentStatus(item) === "captured") || settled[0];
    const payment = await fetchAndConfirmPayment(match.id, appOrder);
    return { payment, inFlight: false };
  }

  if (lastFetchError) throw lastFetchError;
  return { payment: null, inFlight: sawInFlight };
}

/** Fields safe to return to customers (never leak HMAC signature). */
function toPublicOrderPayment(order = {}) {
  return {
    payment_method: order.payment_method || null,
    payment_status: order.payment_status || null,
    payment_verified_at: order.payment_verified_at || null,
    payment_verified_via: order.payment_verified_via || null,
    razorpay_order_id: order.razorpay_order_id || null,
    razorpay_payment_id: order.razorpay_payment_id || null,
    razorpay_method: order.razorpay_method || null,
    razorpay_amount_paise: order.razorpay_amount_paise ?? null,
  };
}

/** Strip audit-only secrets from customer-facing order payloads. */
function stripOrderSecrets(order) {
  if (!order || typeof order !== "object") return order;
  const { razorpay_signature, ...rest } = order;
  return rest;
}

const TRACKING_PRIVATE_KEYS = [
  "id",
  "user_id",
  "customer_name",
  "phone",
  "email",
  "notes",
  "address",
  "formatted_address",
  "house_no_flat",
  "building_name",
  "street",
  "landmark",
  "country",
  "state",
  "district",
  "city_area",
  "post_office",
  "pincode",
  "utr",
  "payment_screenshot_url",
  "razorpay_signature",
];

/** Order tracking page: status and product info, without shipping or payment proof. */
function toPublicTrackingOrder(order) {
  const safe = stripOrderSecrets(order);
  if (!safe || typeof safe !== "object") return safe;
  const out = { ...safe };
  for (const key of TRACKING_PRIVATE_KEYS) delete out[key];
  return out;
}

/**
 * Webhook payment.captured must include a captured status, matching currency,
 * and the exact paise amount. A missing amount is not a match.
 */
function capturedPaymentMatchesOrder(paymentEntity, order) {
  const status = String(paymentEntity?.status || "").toLowerCase();
  const paidAmount = Number(paymentEntity?.amount);
  const paidCurrency = String(paymentEntity?.currency || "").toUpperCase();
  const expectedPaise = amountToPaise(order?.amount);
  const expectedCurrency = String(order?.currency || "INR").toUpperCase();
  return status === "captured"
    && Number.isFinite(paidAmount)
    && paidAmount === expectedPaise
    && paidCurrency === expectedCurrency;
}

/** Captured or authorized payment whose amount and currency match the order. */
function settledPaymentMatchesOrder(paymentEntity, order) {
  const status = String(paymentEntity?.status || "").toLowerCase();
  if (status !== "captured" && status !== "authorized") return false;
  const paidAmount = Number(paymentEntity?.amount);
  const paidCurrency = String(paymentEntity?.currency || "").toUpperCase();
  const expectedPaise = amountToPaise(order?.amount);
  const expectedCurrency = String(order?.currency || "INR").toUpperCase();
  if (!Number.isFinite(paidAmount) || paidAmount !== expectedPaise) return false;
  if (paidCurrency !== expectedCurrency) return false;
  if (order?.razorpay_order_id && paymentEntity?.order_id && paymentEntity.order_id !== order.razorpay_order_id) {
    return false;
  }
  return true;
}

module.exports = {
  PAYMENT_METHODS,
  SECRET_SETTINGS_KEYS,
  getRazorpayKeyId,
  getRazorpayKeySecret,
  getRazorpayWebhookSecret,
  isRazorpayConfigured,
  getRazorpayClient,
  amountToPaise,
  normalizePaymentMethod,
  toPublicSettings,
  sanitizeSettingsUpdate,
  defaultSettings,
  createRazorpayOrderForAppOrder,
  verifyCheckoutSignature,
  verifyWebhookSignature,
  fetchAndConfirmPayment,
  reconcileOrderPayment,
  toPublicOrderPayment,
  stripOrderSecrets,
  toPublicTrackingOrder,
  capturedPaymentMatchesOrder,
  settledPaymentMatchesOrder,
};
