import crypto from "crypto";
import { env } from "../../config/env.js";

export const ALLOWED_DBS = ["jusjumpin", "jusjumpin_in_net"];

export const normalizeDbName = (value) => {
  if (value === "net" || value === "jusjumpin_in_net") {
    return "jusjumpin_in_net";
  }
  return "jusjumpin";
};

export const isValidDbName = (value) => ALLOWED_DBS.includes(value);

export const getTablePrefix = (dbName) =>
  dbName === "jusjumpin_in_net" ? "`jusjumpin_in_net`." : "";

/**
 * Matches PHP:
 *   ksort($data);
 *   $dataToHash = '';
 *   foreach ($data as $key => $value) {
 *     $dataToHash .= is_array($value) ? json_encode($value, JSON_UNESCAPED_SLASHES) : $value;
 *   }
 *   $secureHash = hash_hmac('sha256', $dataToHash, $secretKey);
 */
export const buildSecureHash = (data, secretKey) => {
  const sortedKeys = Object.keys(data).sort();
  let dataToHash = "";

  for (const key of sortedKeys) {
    const value = data[key];
    if (Array.isArray(value)) {
      dataToHash += JSON.stringify(value);
    } else if (value !== undefined && value !== null) {
      dataToHash += String(value);
    }
  }

  const secureHash = crypto
    .createHmac("sha256", secretKey)
    .update(dataToHash)
    .digest("hex");

  return { secureHash, dataToHash };
};

export const verifySecureHash = (payload, secretKey) => {
  const receivedHash = payload?.secureHash;
  if (!receivedHash || typeof receivedHash !== "string") {
    return { present: false, valid: false };
  }

  const unsigned = {};
  for (const [key, value] of Object.entries(payload)) {
    if (key !== "secureHash") {
      unsigned[key] = value;
    }
  }

  const { secureHash: expectedHash } = buildSecureHash(unsigned, secretKey);

  const expectedBuf = Buffer.from(expectedHash.toLowerCase(), "utf8");
  const receivedBuf = Buffer.from(receivedHash.toLowerCase(), "utf8");

  if (expectedBuf.length !== receivedBuf.length) {
    return { present: true, valid: false };
  }

  return {
    present: true,
    valid: crypto.timingSafeEqual(expectedBuf, receivedBuf),
  };
};

export const getCurrentIstDateParts = () => {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: env.ICICI_TIMEZONE || "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const map = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  }

  // Handle midnight "24" quirk in some ICU locales
  const hour = map.hour === "24" ? "00" : map.hour;

  return {
    date: `${map.year}-${map.month}-${map.day}`,
    time: `${hour}:${map.minute}:${map.second}`,
    txnDate: `${map.year}${map.month}${map.day}${hour}${map.minute}${map.second}`,
  };
};

export const generateMerchantTxnNo = (txnDate) => {
  const rand = String(Math.floor(100 + Math.random() * 900));
  return `JJ${txnDate}${rand}`;
};

export const iciciConfig = {
  merchantId: env.ICICI_MERCHANT_ID,
  aggregatorId: env.ICICI_AGGREGATOR_ID,
  secretKey: env.ICICI_SECRET_KEY,
  initiateSaleUrl: env.ICICI_INITIATE_SALE_URL,
  returnUrl: env.ICICI_RETURN_URL,
  timezone: env.ICICI_TIMEZONE,
};

export const phiQrConfig = {
  apiUrl: env.PHICOMMERCE_QR_API_URL,
  merchantId: env.PHICOMMERCE_QR_MERCHANT_ID,
  secretKey: env.PHICOMMERCE_QR_SECRET_KEY,
};
