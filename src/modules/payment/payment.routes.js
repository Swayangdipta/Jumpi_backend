import express from "express";
import authMiddleware from "../../middleware/auth.middleware.js";
import {
  getStores,
  getActivities,
  lookupCustomer,
  initiatePayment,
  handleIciciCallback,
  getBookingPaymentRecord,
} from "./payment.controller.js";

const router = express.Router();

router.get("/stores", authMiddleware, getStores);
router.get("/activities", authMiddleware, getActivities);
router.get("/customer-lookup", authMiddleware, lookupCustomer);

router.post("/icici/initiate", authMiddleware, initiatePayment);

// ICICI PayPhi returnURL callback (no auth token — called by gateway redirect)
router.post("/icici/callback", handleIciciCallback);
router.get("/icici/callback", handleIciciCallback);

// Read local bookingapp row (NOT calling ICICI command STATUS endpoint)
router.get("/bookings/:merchantTxnNo", authMiddleware, getBookingPaymentRecord);

export default router;
