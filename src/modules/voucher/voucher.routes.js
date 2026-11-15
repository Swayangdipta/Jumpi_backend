import express from "express";

import authMiddleware
  from "../../middleware/auth.middleware.js";

import {
  getVoucherHistory,
  getVoucherDetails,
  getStores,
  getVoucherStoreCheck,
} from "./voucher.controller.js";


const router = express.Router();


router.get(
  "/history",
  authMiddleware,
  getVoucherHistory
);

// Must be before /:voucherNumber so it doesn't get swallowed
router.get(
  "/stores",
  authMiddleware,
  getStores
);

router.get(
  "/store-check",
  authMiddleware,
  getVoucherStoreCheck
);

router.get(
  "/:voucherNumber",
  authMiddleware,
  getVoucherDetails
);


export default router;