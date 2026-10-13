import db from "../../database/db.js";

const ACTIVITY_FIELDS = `
  act.id AS activity_id,
  act.name AS activity_name,
  act.atype AS activity_type,
  act.category AS activity_category,
  act.timeac AS activity_time,
  act.timeunit AS activity_time_unit,
  act.timemins AS activity_duration,
  act.charge AS activity_charge,
  act.gst AS activity_gst,
  act.status AS activity_status
`;

export const findNextBooking = async (customerId) => {
  const [rows] = await db.execute(
    `
    SELECT
      b.bid,
      b.date,
      b.time,
      b.endtime,

      b.cusref,
      b.cusname,
      b.cusmob,

      b.pack,
      b.voucher,
      b.subvoucher,
      b.carnival,

      b.duration,
      b.bookid,

      b.bkamount,
      b.pmode,

      b.amount,
      b.gst,
      b.total,

      b.qty,
      b.aamount,
      b.agst,
      b.net,

      b.checkout,
      b.status,
      b.mstatus,
      b.reason,

      b.cancellation_flag,
      b.redeem_flag,
      b.qrserial,

      ${ACTIVITY_FIELDS}

    FROM booking b
    LEFT JOIN activity act ON b.pack = act.id
    WHERE b.cusref = ?
      AND b.date >= CURDATE()
      AND b.cancellation_flag = 0
    
    UNION ALL
    
    SELECT
      b.bid, b.date, b.time, b.endtime,
      b.cusref, b.cusname, b.cusmob,
      b.pack, b.voucher, b.subvoucher, b.carnival,
      b.duration, b.bookid,
      b.bkamount, b.pmode,
      b.amount, b.gst, b.total,
      b.qty, b.aamount, b.agst, b.net,
      b.checkout, b.status, b.mstatus, b.reason,
      b.cancellation_flag, b.redeem_flag, b.qrserial,
      ${ACTIVITY_FIELDS}
    FROM jusjumpin_in_net.booking b
    LEFT JOIN jusjumpin_in_net.activity act ON b.pack = act.id
    WHERE b.cusref = ?
      AND b.date >= CURDATE()
      AND b.cancellation_flag = 0
      
    ORDER BY date ASC, bid ASC
    LIMIT 1
    `,
    [String(customerId), String(customerId)]
  );

  return rows[0] || null;
};


export const findBookingHistory = async ({
  customerId,
  limit,
  offset,
  fromDate,
  toDate
}) => {
  const dateFilter1 = fromDate && toDate
    ? `AND b.date BETWEEN ? AND ?`
    : fromDate
      ? `AND b.date >= ?`
      : toDate
        ? `AND b.date <= ?`
        : '';

  const dateParams1 = fromDate && toDate
    ? [fromDate, toDate]
    : fromDate
      ? [fromDate]
      : toDate
        ? [toDate]
        : [];

  const [rows] = await db.execute(
    `
    SELECT
      b.bid,
      b.date,
      b.time,
      b.endtime,

      b.cusref,
      b.cusname,
      b.cusmob,

      b.pack,
      b.voucher,
      b.subvoucher,
      b.carnival,

      b.duration,
      b.bookid,

      b.bkamount,
      b.pmode,

      b.amount,
      b.gst,
      b.total,

      b.qty,
      b.aamount,
      b.agst,
      b.net,

      b.checkout,
      b.status,
      b.mstatus,
      b.reason,

      b.cancellation_flag,
      b.redeem_flag,
      b.qrserial,

      ${ACTIVITY_FIELDS}

    FROM booking b
    LEFT JOIN activity act ON b.pack = act.id
    WHERE b.cusref = ? ${dateFilter1}
    
    UNION ALL
    
    SELECT
      b.bid, b.date, b.time, b.endtime,
      b.cusref, b.cusname, b.cusmob,
      b.pack, b.voucher, b.subvoucher, b.carnival,
      b.duration, b.bookid,
      b.bkamount, b.pmode,
      b.amount, b.gst, b.total,
      b.qty, b.aamount, b.agst, b.net,
      b.checkout, b.status, b.mstatus, b.reason,
      b.cancellation_flag, b.redeem_flag, b.qrserial,
      ${ACTIVITY_FIELDS}
    FROM jusjumpin_in_net.booking b
    LEFT JOIN jusjumpin_in_net.activity act ON b.pack = act.id
    WHERE b.cusref = ? ${dateFilter1}
    
    ORDER BY date DESC, bid DESC
    LIMIT ? OFFSET ?
    `,
    [String(customerId), ...dateParams1, String(customerId), ...dateParams1, limit, offset]
  );

  return rows;
};


export const countBookings = async (customerId, { fromDate, toDate } = {}) => {
  const dateFilter = fromDate && toDate
    ? `AND date BETWEEN ? AND ?`
    : fromDate
      ? `AND date >= ?`
      : toDate
        ? `AND date <= ?`
        : '';

  const dateParams = fromDate && toDate
    ? [fromDate, toDate]
    : fromDate
      ? [fromDate]
      : toDate
        ? [toDate]
        : [];

  const [rows] = await db.execute(
    `
    SELECT (
      (SELECT COUNT(*) FROM booking WHERE cusref = ? ${dateFilter}) +
      (SELECT COUNT(*) FROM jusjumpin_in_net.booking WHERE cusref = ? ${dateFilter})
    ) AS total
    `,
    [String(customerId), ...dateParams, String(customerId), ...dateParams]
  );

  return Number(rows[0]?.total || 0);
};


export const findBookingById = async ({
  bookingId,
  customerId
}) => {
  const [rows] = await db.execute(
    `
    SELECT
      b.bid,
      b.date,
      b.aby,
      b.staff,
      b.serial,

      b.time,
      b.endtime,

      b.strtime,
      b.chkotime,
      b.strchkotime,

      b.extntime,
      b.strextime,

      b.chkintime,
      b.strchkintime,

      b.chkouttime,
      b.strchkouttime,

      b.cusref,
      b.cusname,
      b.cusmob,

      b.rfid,

      b.pack,
      b.voucher,
      b.subvoucher,
      b.carnival,

      b.accessories,
      b.accessoriespr,
      b.accessories_pr,
      b.accessoriespr_pr,

      b.duration,
      b.bookid,

      b.bkamount,
      b.pmode,
      b.promocode,

      b.amount,
      b.gst,
      b.total,

      b.qty,

      b.aamount,
      b.agst,
      b.net,

      b.extime,
      b.excharge,

      b.checkout,

      b.feedback,
      b.rating,
      b.printst,

      b.status,
      b.mstatus,
      b.reason,

      b.cctv_checked,
      b.cctv_remarks,

      b.cancdate,
      b.canctime,

      b.rname,
      b.rcctv,
      b.rpin,
      b.rstatus,

      b.pcount,

      b.cancellation_flag,
      b.redeem_flag,

      b.sprint,
      b.sockssl,
      b.qrserial,

      ${ACTIVITY_FIELDS}

    FROM booking b
    LEFT JOIN activity act ON b.pack = act.id
    WHERE b.bid = ? AND b.cusref = ?
    
    UNION ALL
    
    SELECT
      b.bid, b.date, b.aby, b.staff, b.serial,
      b.time, b.endtime,
      b.strtime, b.chkotime, b.strchkotime,
      b.extntime, b.strextime,
      b.chkintime, b.strchkintime,
      b.chkouttime, b.strchkouttime,
      b.cusref, b.cusname, b.cusmob,
      b.rfid, b.pack, b.voucher, b.subvoucher, b.carnival,
      b.accessories, b.accessoriespr, b.accessories_pr, b.accessoriespr_pr,
      b.duration, b.bookid,
      b.bkamount, b.pmode, b.promocode,
      b.amount, b.gst, b.total,
      b.qty, b.aamount, b.agst, b.net,
      b.extime, b.excharge,
      b.checkout,
      b.feedback, b.rating, b.printst,
      b.status, b.mstatus, b.reason,
      b.cctv_checked, b.cctv_remarks,
      b.cancdate, b.canctime,
      b.rname, b.rcctv, b.rpin, b.rstatus,
      b.pcount,
      b.cancellation_flag, b.redeem_flag,
      b.sprint, b.sockssl, b.qrserial,
      ${ACTIVITY_FIELDS}
    FROM jusjumpin_in_net.booking b
    LEFT JOIN jusjumpin_in_net.activity act ON b.pack = act.id
    WHERE b.bid = ? AND b.cusref = ?
    
    LIMIT 1
    `,
    [bookingId, String(customerId), bookingId, String(customerId)]
  );

  return rows[0] || null;
};
