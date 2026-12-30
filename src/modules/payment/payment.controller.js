import * as PaymentService from "./payment.service.js";
import { successResponse } from "../../utils/response.js";
import ApiError from "../../utils/ApiError.js";

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const getStores = async (req, res, next) => {
  try {
    const stores = await PaymentService.getStores();
    return successResponse(res, "Stores fetched successfully.", stores);
  } catch (error) {
    next(error);
  }
};

export const getActivities = async (req, res, next) => {
  try {
    const { storeId, storeSourceDb } = req.query;
    const activities = await PaymentService.getActivities({
      storeId,
      storeSourceDb,
    });
    return successResponse(
      res,
      "Activities fetched successfully.",
      activities
    );
  } catch (error) {
    next(error);
  }
};

export const lookupCustomer = async (req, res, next) => {
  try {
    const { mobile } = req.query;
    const result = await PaymentService.lookupCustomerByMobile(mobile);
    return successResponse(res, "Customer lookup completed.", result);
  } catch (error) {
    next(error);
  }
};

export const initiatePayment = async (req, res, next) => {
  try {
    const result = await PaymentService.initiatePayment({
      user: req.user,
      payload: req.body || {},
    });

    return successResponse(
      res,
      "Payment initiated successfully.",
      result
    );
  } catch (error) {
    next(error);
  }
};

export const handleIciciCallback = async (req, res, next) => {
  try {
    const rawPayload =
      req.body && Object.keys(req.body).length > 0 ? req.body : req.query || {};

    const result = await PaymentService.handleIciciCallback(rawPayload);

    const rowsHtml = Object.entries(result.payload || {})
      .map(
        ([key, value]) =>
          `<tr><td>${escapeHtml(key)}</td><td>${escapeHtml(value)}</td></tr>`
      )
      .join("");

    const heading = result.success
      ? "Payment Successful"
      : "Payment Failed / Incomplete";
    const accentColor = result.success ? "#15803d" : "#b91c1c";

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(heading)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; padding: 20px; background: #f8fafc; color: #0f172a; }
    .card { background: #fff; border-radius: 16px; padding: 20px; box-shadow: 0 8px 24px rgba(15,23,42,0.08); max-width: 520px; margin: 0 auto; }
    h2 { margin-top: 0; color: ${accentColor}; }
    p { line-height: 1.5; color: #475569; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
    th, td { text-align: left; padding: 8px; border: 1px solid #e2e8f0; word-break: break-word; }
    th { background: #f1f5f9; }
  </style>
</head>
<body>
  <div class="card">
    <h2>${escapeHtml(heading)}</h2>
    <p>Transaction: <strong>${escapeHtml(result.merchantTxnNo || "N/A")}</strong></p>
    ${result.respDescription ? `<p>${escapeHtml(result.respDescription)}</p>` : ""}
    <p>You can close this window to return to JusJumpin.</p>
    ${rowsHtml ? `<table><tr><th>Parameter</th><th>Value</th></tr>${rowsHtml}</table>` : ""}
  </div>
</body>
</html>`;

    return res.status(200).type("html").send(html);
  } catch (error) {
    next(error);
  }
};

export const getBookingPaymentRecord = async (req, res, next) => {
  try {
    const { merchantTxnNo } = req.params;
    if (!merchantTxnNo || !merchantTxnNo.trim()) {
      throw new ApiError(400, "Invalid merchantTxnNo.");
    }

    const record = await PaymentService.getBookingPaymentRecord({
      merchantTxnNo,
      customerId: req.user.cid,
    });

    return successResponse(
      res,
      "Booking payment record fetched successfully.",
      record
    );
  } catch (error) {
    next(error);
  }
};
