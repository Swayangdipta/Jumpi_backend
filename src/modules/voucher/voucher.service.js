import ApiError from "../../utils/ApiError.js";

import {
  findVoucherHistory,
  countVoucherGroups,
  findVoucherDetails,
  findVoucherUsage,
  findAllStores,
  checkVoucherValueAtStore,
} from "./voucher.queries.js";

import {
  mapVoucherHistory,
  mapVoucherDetails
} from "./voucher.mapper.js";

import {
  findCustomerForDashboard
} from "../customer/customer.queries.js";


const getCustomer = async (customerId) => {
  const customer = await findCustomerForDashboard(customerId);

  if (!customer) {
    throw new ApiError(
      404,
      "Customer profile not found."
    );
  }

  return customer;
};


export const getVoucherHistory = async ({
  customerId,
  page,
  limit,
  offset
}) => {
  await getCustomer(customerId);

  const [vouchers, total] = await Promise.all([
    findVoucherHistory({
      customerId,
      limit,
      offset
    }),

    countVoucherGroups(customerId)
  ]);

  const totalPages =
    total === 0
      ? 0
      : Math.ceil(total / limit);

  return {
    vouchers: vouchers.map(mapVoucherHistory),

    pagination: {
      page,
      limit,
      total,
      totalPages,

      hasNextPage:
        page < totalPages,

      hasPreviousPage:
        page > 1
    }
  };
};


export const getVoucherDetails = async ({
  customerId,
  voucherNumber
}) => {
  await getCustomer(customerId);

  const rows = await findVoucherDetails({
    customerId,
    voucherNumber
  });

  if (!rows.length) {
    throw new ApiError(
      404,
      "Voucher not found."
    );
  }

  const voucherIds = rows.map(
    (row) => row.id
  );

  const usage = await findVoucherUsage(
    voucherIds
  );

  return mapVoucherDetails({
    rows,
    usage
  });
};


export const getStores = async () => {
  const rows = await findAllStores();
  return rows.map((r) => ({
    id: r.id,
    name: r.strname,
    sourceDb: r.source_db,
  }));
};


export const getVoucherStoreCheck = async ({
  voucherNumber,
  storeAdminId,
  storeSourceDb,
}) => {
  if (!voucherNumber || !voucherNumber.trim()) {
    throw new ApiError(400, "Voucher number is required.");
  }
  if (!storeAdminId) {
    throw new ApiError(400, "Store is required.");
  }

  const result = await checkVoucherValueAtStore({
    voucherNumber: voucherNumber.trim(),
    storeAdminId,
    storeSourceDb: storeSourceDb || 'jusjumpin',
  });

  if (!result.found) {
    if (result.isRedeemed) {
      throw new ApiError(400, "This voucher has already been redeemed.");
    }
    throw new ApiError(404, "Voucher not found or invalid voucher number/code.");
  }

  return {
    diffCharge: result.diffCharge,
    diffFormatted: Number(result.diffCharge).toFixed(2),
    timeplay: result.timeplay ?? null,
  };
};