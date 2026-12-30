import db from "../../database/db.js";
import { getTablePrefix } from "./payment.config.js";

/**
 * List active stores across both databases.
 * Filter matches customer/index.php: utype = 'store' AND status = '1'.
 */
export const findActiveStores = async () => {
  const [rows] = await db.execute(`
    SELECT id, strname, 'jusjumpin' AS source_db
    FROM admin
    WHERE utype = 'store'
      AND status = '1'
      AND strname IS NOT NULL
      AND TRIM(strname) != ''
    UNION ALL
    SELECT id, strname, 'jusjumpin_in_net' AS source_db
    FROM jusjumpin_in_net.admin
    WHERE utype = 'store'
      AND status = '1'
      AND strname IS NOT NULL
      AND TRIM(strname) != ''
    ORDER BY strname ASC
  `);

  return rows;
};

export const findStoreById = async ({ storeId, storeSourceDb }) => {
  const prefix = getTablePrefix(storeSourceDb);
  const [rows] = await db.execute(
    `
    SELECT id, strname
    FROM ${prefix}\`admin\`
    WHERE id = ?
      AND utype = 'store'
      AND status = '1'
    LIMIT 1
    `,
    [storeId]
  );

  return rows[0] || null;
};

/**
 * Fetch Daily paid activities ONLY from the same DB as the selected store.
 * Matches customer/fetch_helper.php:
 *   SELECT id, name, charge FROM activity WHERE aby='$sid' AND atype='Daily' AND charge > 0 AND status='1'
 */
export const findActivitiesByStore = async ({ storeId, storeSourceDb }) => {
  const prefix = getTablePrefix(storeSourceDb);
  const [rows] = await db.execute(
    `
    SELECT id, name, charge, timeac, timeunit, timemins, gst
    FROM ${prefix}\`activity\`
    WHERE aby = ?
      AND atype = 'Daily'
      AND charge > 0
      AND status = '1'
    ORDER BY name ASC
    `,
    [String(storeId)]
  );

  return rows;
};

export const findActivityForStore = async ({
  activityId,
  storeId,
  storeSourceDb,
}) => {
  const prefix = getTablePrefix(storeSourceDb);
  const [rows] = await db.execute(
    `
    SELECT id, name, charge, timeac, timeunit, timemins, gst
    FROM ${prefix}\`activity\`
    WHERE id = ?
      AND aby = ?
      AND atype = 'Daily'
      AND charge > 0
      AND status = '1'
    LIMIT 1
    `,
    [activityId, String(storeId)]
  );

  return rows[0] || null;
};

/**
 * Lookup customer by mobile across both DBs.
 * Matches customer/fetch_helper.php (get_user), using `cid` primary key.
 */
export const findCustomerByMobileAcrossDbs = async (mobile) => {
  const [rows] = await db.execute(
    `
    SELECT cid, name, dob, email, mobile, 'jusjumpin' AS source_db
    FROM customer
    WHERE mobile = ?
    UNION ALL
    SELECT cid, name, dob, email, mobile, 'jusjumpin_in_net' AS source_db
    FROM jusjumpin_in_net.customer
    WHERE mobile = ?
    LIMIT 1
    `,
    [mobile, mobile]
  );

  return rows[0] || null;
};

/**
 * Insert a booking record into `{storeSourceDb}.bookingapp`.
 */
export const insertBookingApp = async ({ storeSourceDb, data }) => {
  const prefix = getTablePrefix(storeSourceDb);
  const [result] = await db.execute(
    `
    INSERT INTO ${prefix}\`bookingapp\` (
      \`date\`,
      \`time\`,
      \`aby\`,
      \`cusref\`,
      \`cussourcedb\`,
      \`cusname\`,
      \`cusmob\`,
      \`pack\`,
      \`bookid\`,
      \`pmode\`,
      \`amount\`,
      \`total\`,
      \`net\`,
      \`checkout\`,
      \`status\`,
      \`cancdate\`,
      \`cancellation_flag\`,
      \`redeem_flag\`,
      \`qrserial\`
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '0', ?, '0000-00-00', 0, 0, ?)
    `,
    [
      data.date,
      data.time,
      String(data.storeId),
      String(data.cusref),
      data.cussourcedb,
      data.cusname,
      data.cusmob,
      String(data.pack),
      data.bookid,
      data.pmode,
      data.amount,
      data.total,
      data.net,
      data.status || "0",
      data.qrserial || "",
    ]
  );

  return result.insertId;
};

export const findBookingAppByMerchantTxnNo = async ({
  merchantTxnNo,
  preferredDb,
}) => {
  if (preferredDb === "jusjumpin" || preferredDb === "jusjumpin_in_net") {
    const prefix = getTablePrefix(preferredDb);
    const [rows] = await db.execute(
      `SELECT *, ? AS source_db FROM ${prefix}\`bookingapp\` WHERE bookid = ? LIMIT 1`,
      [preferredDb, merchantTxnNo]
    );
    if (rows[0]) return rows[0];
  }

  const [rows] = await db.execute(
    `
    SELECT *, 'jusjumpin' AS source_db
    FROM bookingapp
    WHERE bookid = ?
    UNION ALL
    SELECT *, 'jusjumpin_in_net' AS source_db
    FROM jusjumpin_in_net.bookingapp
    WHERE bookid = ?
    LIMIT 1
    `,
    [merchantTxnNo, merchantTxnNo]
  );

  return rows[0] || null;
};

export const findCustomerBookingAppByTxn = async ({
  merchantTxnNo,
  customerId,
}) => {
  const [rows] = await db.execute(
    `
    SELECT bid, bookid, date, time, aby, cusref, cussourcedb, cusname, cusmob, pack,
           pmode, amount, total, net, status, mstatus, reason, qrserial,
           'jusjumpin' AS source_db
    FROM bookingapp
    WHERE bookid = ? AND cusref = ?
    UNION ALL
    SELECT bid, bookid, date, time, aby, cusref, cussourcedb, cusname, cusmob, pack,
           pmode, amount, total, net, status, mstatus, reason, qrserial,
           'jusjumpin_in_net' AS source_db
    FROM jusjumpin_in_net.bookingapp
    WHERE bookid = ? AND cusref = ?
    LIMIT 1
    `,
    [merchantTxnNo, String(customerId), merchantTxnNo, String(customerId)]
  );

  return rows[0] || null;
};

export const updateBookingAppStatus = async ({
  storeSourceDb,
  bid,
  status,
  mstatus,
  reason,
}) => {
  const prefix = getTablePrefix(storeSourceDb);
  await db.execute(
    `
    UPDATE ${prefix}\`bookingapp\`
    SET status = ?, mstatus = ?, reason = ?
    WHERE bid = ?
    `,
    [status, mstatus || "", reason || "", bid]
  );
};
