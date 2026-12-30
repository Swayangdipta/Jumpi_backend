import axios from "axios";
import ApiError from "../../utils/ApiError.js";
import * as PaymentQuery from "./payment.queries.js";
import {
  buildSecureHash,
  generateMerchantTxnNo,
  getCurrentIstDateParts,
  iciciConfig,
  isValidDbName,
  normalizeDbName,
  phiQrConfig,
  verifySecureHash,
} from "./payment.config.js";

const MOBILE_REGEX = /^\d{10}$/;

export const getStores = async () => {
  const rows = await PaymentQuery.findActiveStores();
  return rows.map((row) => ({
    id: row.id,
    name: row.strname,
    sourceDb: row.source_db,
  }));
};

export const getActivities = async ({ storeId, storeSourceDb }) => {
  if (!storeId) {
    throw new ApiError(400, "storeId query parameter is required.");
  }
  if (!isValidDbName(storeSourceDb)) {
    throw new ApiError(
      400,
      "storeSourceDb must be 'jusjumpin' or 'jusjumpin_in_net'."
    );
  }

  const rows = await PaymentQuery.findActivitiesByStore({
    storeId,
    storeSourceDb,
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    charge: Number(row.charge),
    time: row.timeac,
    timeUnit: row.timeunit,
    duration: row.timemins,
    gst: row.gst,
    sourceDb: storeSourceDb,
  }));
};

export const lookupCustomerByMobile = async (mobile) => {
  const cleanMobile = String(mobile || "").trim();
  if (!MOBILE_REGEX.test(cleanMobile)) {
    throw new ApiError(400, "Please enter a valid 10-digit mobile number.");
  }

  const customer = await PaymentQuery.findCustomerByMobileAcrossDbs(cleanMobile);
  if (!customer) {
    return { found: false };
  }

  return {
    found: true,
    cid: customer.cid,
    name: customer.name,
    dob: customer.dob,
    email: customer.email,
    mobile: customer.mobile,
    sourceDb: customer.source_db,
  };
};

export const initiatePayment = async ({ user, payload }) => {
  const cleanMobile = String(payload.mobile || "").trim();
  const cleanName = String(payload.name || "").trim();
  const cleanEmail = String(payload.email || user?.email || "").trim();
  const storeId = payload.storeId;
  const storeSourceDb = payload.storeSourceDb;
  const activityId = payload.activityId;
  const paymentMethod = String(payload.paymentMethod || "SALE").toUpperCase();

  if (!MOBILE_REGEX.test(cleanMobile)) {
    throw new ApiError(400, "Please enter a valid 10-digit mobile number.");
  }
  if (!cleanName) {
    throw new ApiError(400, "Kid's name is required.");
  }
  if (!storeId) {
    throw new ApiError(400, "Store is required.");
  }
  if (!isValidDbName(storeSourceDb)) {
    throw new ApiError(
      400,
      "storeSourceDb must be 'jusjumpin' or 'jusjumpin_in_net'."
    );
  }
  if (!activityId) {
    throw new ApiError(400, "Activity pack is required.");
  }
  if (paymentMethod !== "SALE" && paymentMethod !== "UPIQR") {
    throw new ApiError(400, "paymentMethod must be 'SALE' or 'UPIQR'.");
  }
  if (paymentMethod === "UPIQR" && !cleanEmail) {
    throw new ApiError(400, "Email address is required for UPI QR payment.");
  }

  const store = await PaymentQuery.findStoreById({ storeId, storeSourceDb });
  if (!store) {
    throw new ApiError(404, "Selected store not found or inactive.");
  }

  const activity = await PaymentQuery.findActivityForStore({
    activityId,
    storeId,
    storeSourceDb,
  });
  if (!activity) {
    throw new ApiError(
      404,
      "Selected activity pack not found for this store."
    );
  }

  // Resolve customer cid + source DB (cussourcedb)
  const matchedCustomer =
    await PaymentQuery.findCustomerByMobileAcrossDbs(cleanMobile);
  const cusref = matchedCustomer ? matchedCustomer.cid : user.cid;
  const cussourcedb = matchedCustomer
    ? matchedCustomer.source_db
    : normalizeDbName(user.source_db);

  const numericAmount = Number(activity.charge);
  const formattedAmount = numericAmount.toFixed(2);
  const { date, time, txnDate } = getCurrentIstDateParts();
  const merchantTxnNo = generateMerchantTxnNo(txnDate);

  // Save pending bookingapp record in the SAME DB as the selected store
  const bookingId = await PaymentQuery.insertBookingApp({
    storeSourceDb,
    data: {
      date,
      time,
      storeId,
      cusref,
      cussourcedb,
      cusname: cleanName,
      cusmob: cleanMobile,
      pack: activityId,
      bookid: merchantTxnNo,
      pmode: paymentMethod === "UPIQR" ? "ICICI_QR" : "ICICI",
      amount: numericAmount,
      total: numericAmount,
      net: numericAmount,
      status: "0",
      qrserial: paymentMethod === "UPIQR" ? merchantTxnNo : "",
    },
  });

  if (paymentMethod === "SALE") {
    const requestData = {
      addlParam1: storeSourceDb,
      addlParam2: String(storeId),
      aggregatorID: iciciConfig.aggregatorId,
      amount: formattedAmount,
      currencyCode: "356",
      customerEmailID: cleanEmail,
      customerMobileNo: cleanMobile,
      customerName: cleanName,
      merchantId: iciciConfig.merchantId,
      merchantTxnNo,
      payType: "0",
      returnURL: iciciConfig.returnUrl,
      transactionType: "SALE",
      txnDate,
    };

    const { secureHash } = buildSecureHash(requestData, iciciConfig.secretKey);
    const finalPayload = {
      ...requestData,
      secureHash,
    };

    let responseData;
    try {
      const response = await axios.post(
        iciciConfig.initiateSaleUrl,
        finalPayload,
        {
          headers: { "Content-Type": "application/json" },
          timeout: 20000,
        }
      );
      responseData = response.data;
    } catch (error) {
      const msg =
        error.response?.data?.respDescription ||
        error.response?.data?.responseDescription ||
        error.message ||
        "Failed to connect to ICICI payment gateway.";

      await PaymentQuery.updateBookingAppStatus({
        storeSourceDb,
        bid: bookingId,
        status: "0",
        mstatus: "ERR",
        reason: msg,
      });

      throw new ApiError(502, msg);
    }

    if (responseData?.redirectURI && responseData?.tranCtx) {
      const redirectUrl = `${responseData.redirectURI}?tranCtx=${responseData.tranCtx}`;
      return {
        bookingId,
        merchantTxnNo,
        paymentMethod: "SALE",
        amount: numericAmount,
        amountFormatted: formattedAmount,
        storeId,
        storeName: store.strname,
        storeSourceDb,
        activityId: activity.id,
        activityName: activity.name,
        redirectURI: responseData.redirectURI,
        tranCtx: responseData.tranCtx,
        redirectUrl,
      };
    }

    const errDesc =
      responseData?.respDescription ||
      responseData?.responseDescription ||
      "Missing redirectURI or tranCtx from ICICI gateway.";

    await PaymentQuery.updateBookingAppStatus({
      storeSourceDb,
      bid: bookingId,
      status: "0",
      mstatus: responseData?.responseCode || "ERR",
      reason: errDesc,
    });

    throw new ApiError(502, errDesc);
  }

  // paymentMethod === "UPIQR" (exact PhiCommerce generateQR flow from paymentqr.php)
  const qrData = {
    amount: formattedAmount,
    currency: "356",
    emailID: cleanEmail,
    merchantId: phiQrConfig.merchantId,
    merchantRefNo: merchantTxnNo,
    requestType: "UPIQR",
  };

  const { secureHash } = buildSecureHash(qrData, phiQrConfig.secretKey);
  const formBody = new URLSearchParams({
    amount: qrData.amount,
    currency: qrData.currency,
    emailID: qrData.emailID,
    merchantRefNo: qrData.merchantRefNo,
    requestType: qrData.requestType,
    secureHash,
    merchantId: phiQrConfig.merchantId,
  }).toString();

  let qrResponse;
  try {
    qrResponse = await axios.post(phiQrConfig.apiUrl, formBody, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      timeout: 20000,
    });
  } catch (error) {
    const msg =
      error.response?.data?.respHeader?.desc ||
      error.message ||
      "Failed to connect to PhiCommerce UPI QR gateway.";

    await PaymentQuery.updateBookingAppStatus({
      storeSourceDb,
      bid: bookingId,
      status: "0",
      mstatus: "ERR",
      reason: msg,
    });

    throw new ApiError(502, msg);
  }

  const qrRespData = qrResponse.data;
  if (qrResponse.status === 200 && qrRespData?.respBody?.upiQR) {
    return {
      bookingId,
      merchantTxnNo,
      merchantRefNo: merchantTxnNo,
      paymentMethod: "UPIQR",
      amount: numericAmount,
      amountFormatted: formattedAmount,
      storeId,
      storeName: store.strname,
      storeSourceDb,
      activityId: activity.id,
      activityName: activity.name,
      upiQR: qrRespData.respBody.upiQR,
    };
  }

  const qrErr = qrRespData?.respHeader?.desc || "Unknown error from QR API.";
  await PaymentQuery.updateBookingAppStatus({
    storeSourceDb,
    bid: bookingId,
    status: "0",
    mstatus: "ERR",
    reason: qrErr,
  });

  throw new ApiError(502, `API Error: ${qrErr}`);
};

export const handleIciciCallback = async (rawPayload) => {
  const payload = rawPayload || {};
  const merchantTxnNo = String(payload.merchantTxnNo || "").trim();
  const responseCode = String(payload.responseCode || "").trim();
  const respDescription = String(
    payload.respDescription || payload.responseDescription || ""
  ).trim();
  const preferredDb = String(payload.addlParam1 || "").trim();

  const hashCheck = verifySecureHash(payload, iciciConfig.secretKey);
  const signatureRejected = hashCheck.present && !hashCheck.valid;

  const isSuccess =
    !signatureRejected &&
    (responseCode === "0000" || responseCode === "000");

  let booking = null;
  if (merchantTxnNo) {
    booking = await PaymentQuery.findBookingAppByMerchantTxnNo({
      merchantTxnNo,
      preferredDb: isValidDbName(preferredDb) ? preferredDb : null,
    });

    if (booking) {
      await PaymentQuery.updateBookingAppStatus({
        storeSourceDb: booking.source_db,
        bid: booking.bid,
        status: isSuccess ? "1" : "0",
        mstatus: signatureRejected ? "BADSIG" : responseCode || "FAIL",
        reason: signatureRejected
          ? "Response signature verification failed."
          : respDescription || (isSuccess ? "Payment successful" : "Payment failed"),
      });
    }
  }

  return {
    success: isSuccess,
    signatureRejected,
    merchantTxnNo,
    responseCode,
    respDescription: signatureRejected
      ? "Response signature verification failed."
      : respDescription,
    bookingFound: Boolean(booking),
    bookingId: booking?.bid || null,
    storeSourceDb: booking?.source_db || null,
    payload,
  };
};

export const getBookingPaymentRecord = async ({
  merchantTxnNo,
  customerId,
}) => {
  const cleanTxn = String(merchantTxnNo || "").trim();
  if (!cleanTxn) {
    throw new ApiError(400, "merchantTxnNo is required.");
  }

  const booking = await PaymentQuery.findCustomerBookingAppByTxn({
    merchantTxnNo: cleanTxn,
    customerId,
  });

  if (!booking) {
    throw new ApiError(404, "Booking payment record not found.");
  }

  return {
    bookingId: booking.bid,
    merchantTxnNo: booking.bookid,
    sourceDb: booking.source_db,
    customerSourceDb: booking.cussourcedb,
    date: booking.date,
    time: booking.time,
    storeId: booking.aby,
    activityId: booking.pack,
    paymentMode: booking.pmode,
    amount: booking.amount,
    status: booking.status,
    gatewayStatus: booking.mstatus,
    reason: booking.reason,
    paid: booking.status === "1",
  };
};
