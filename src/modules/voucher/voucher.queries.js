import db from "../../database/db.js";


export const findVoucherHistory = async ({
  customerId,
  limit,
  offset
}) => {
  const [rows] = await db.execute(
    `
    SELECT
      v.voucher,

      MIN(v.date) AS date,
      MIN(v.expiry) AS expiry,

      MIN(v.customer) AS customer_id,

      MIN(v.pmode) AS payment_mode,
      MIN(v.salesman) AS salesman,

      MIN(v.mainref) AS activity_id,

      act.name AS activity_name,
      act.atype AS activity_type,
      act.charge AS activity_charge,

      c.name AS customer_name,
      c.mobile AS customer_mobile,
      c.email AS customer_email,

      COUNT(*) AS total_vouchers,

      SUM(
        CASE
          WHEN v.status = '1' THEN 0
          ELSE 1
        END
      ) AS used_vouchers,

      SUM(
        CASE
          WHEN v.status = '1' THEN 1
          ELSE 0
        END
      ) AS unused_vouchers

    FROM vouchers v
    INNER JOIN customer c ON v.customer = c.cid
    LEFT JOIN activity act ON v.mainref = act.id
    WHERE v.customer = ?
    GROUP BY v.voucher, act.name, act.atype, act.charge, c.name, c.mobile, c.email
    
    UNION ALL
    
    SELECT
      v.voucher,
      MIN(v.date) AS date, MIN(v.expiry) AS expiry, MIN(v.customer) AS customer_id,
      MIN(v.pmode) AS payment_mode, MIN(v.salesman) AS salesman, MIN(v.mainref) AS activity_id,
      act.name AS activity_name, act.atype AS activity_type, act.charge AS activity_charge,
      c.name AS customer_name, c.mobile AS customer_mobile, c.email AS customer_email,
      COUNT(*) AS total_vouchers,
      SUM(CASE WHEN v.status = '1' THEN 0 ELSE 1 END) AS used_vouchers,
      SUM(CASE WHEN v.status = '1' THEN 1 ELSE 0 END) AS unused_vouchers
    FROM jusjumpin_in_net.vouchers v
    INNER JOIN jusjumpin_in_net.customer c ON v.customer = c.cid
    LEFT JOIN jusjumpin_in_net.activity act ON v.mainref = act.id
    WHERE v.customer = ?
    GROUP BY v.voucher, act.name, act.atype, act.charge, c.name, c.mobile, c.email
    
    ORDER BY date DESC
    LIMIT ? OFFSET ?
    `,
    [customerId, customerId, limit, offset]
  );

  return rows;
};


export const countVoucherGroups = async (customerId) => {
  const [rows] = await db.execute(
    `
    SELECT (
      (SELECT COUNT(*) FROM (SELECT voucher FROM vouchers WHERE customer = ? GROUP BY voucher) AS g1) +
      (SELECT COUNT(*) FROM (SELECT voucher FROM jusjumpin_in_net.vouchers WHERE customer = ? GROUP BY voucher) AS g2)
    ) AS total
    `,
    [customerId, customerId]
  );

  return Number(rows[0]?.total || 0);
};


export const findVoucherDetails = async ({
  customerId,
  voucherNumber
}) => {
  const [rows] = await db.execute(
    `
    SELECT
      v.id,
      v.date,
      v.expiry,
      v.customer,

      v.mainref,
      v.activity,
      v.vcid,

      v.voucher,
      v.code,
      v.otp,

      v.pmode,
      v.salesman,
      v.vtype,
      v.status,

      act.id AS activity_id,
      act.name AS activity_name,
      act.atype AS activity_type,
      act.charge AS activity_charge

    FROM vouchers v
    LEFT JOIN activity act ON v.mainref = act.id
    WHERE v.customer = ? AND v.voucher = ?
    
    UNION ALL
    
    SELECT
      v.id, v.date, v.expiry, v.customer,
      v.mainref, v.activity, v.vcid,
      v.voucher, v.code, v.otp,
      v.pmode, v.salesman, v.vtype, v.status,
      act.id AS activity_id, act.name AS activity_name, act.atype AS activity_type, act.charge AS activity_charge
    FROM jusjumpin_in_net.vouchers v
    LEFT JOIN jusjumpin_in_net.activity act ON v.mainref = act.id
    WHERE v.customer = ? AND v.voucher = ?
    
    ORDER BY id ASC
    `,
    [customerId, voucherNumber, customerId, voucherNumber]
  );

  return rows;
};


export const findAllStores = async () => {
  const [rows] = await db.execute(`
    SELECT id, strname, 'jusjumpin' AS source_db
    FROM admin
    WHERE status = '1'
      AND strname IS NOT NULL
      AND TRIM(strname) != ''
      AND LOWER(TRIM(strname)) NOT IN ('admin', 'super admin', 'test')
    UNION ALL
    SELECT id, strname, 'jusjumpin_in_net' AS source_db
    FROM jusjumpin_in_net.admin
    WHERE status = '1'
      AND strname IS NOT NULL
      AND TRIM(strname) != ''
      AND LOWER(TRIM(strname)) NOT IN ('admin', 'super admin', 'test')
    ORDER BY strname ASC
  `);
  return rows;
};


const findActivityById = async (activityId, preferredPrefix) => {
  if (!activityId) return null;

  const primaryQuery = preferredPrefix
    ? `SELECT * FROM \`${preferredPrefix.slice(0, -1)}\`.\`activity\` WHERE \`id\` = ? LIMIT 1`
    : `SELECT * FROM \`activity\` WHERE \`id\` = ? LIMIT 1`;

  const [rows] = await db.execute(primaryQuery, [activityId]);
  if (rows[0]) return rows[0];

  const fallbackQuery = preferredPrefix
    ? `SELECT * FROM \`activity\` WHERE \`id\` = ? LIMIT 1`
    : `SELECT * FROM \`jusjumpin_in_net\`.\`activity\` WHERE \`id\` = ? LIMIT 1`;

  const [fbRows] = await db.execute(fallbackQuery, [activityId]);
  return fbRows[0] || null;
};


/**
 * Replicates the PHP fetchcustomeroth.php diff-charge logic exactly.
 *
 * Steps:
 *  1. Find the voucher across both DBs (checking voucher number AND code).
 *  2. Get the original pack activity (mainref) and voucher activity (activity)
 *     from the voucher's source DB.
 *  3. Get the target store's Voucher Main activity with the same timemins.
 *  4. If charges match -> diff = 0, timeplay = timemins.
 *  5. If charges differ -> find the target store's Daily activity rate,
 *     set timeplay from the matched Daily activity, and calculate
 *     diff = curr_charge - orig_activity.charge.
 *
 * @param {string} voucherNumber         - Can be voucher number OR individual voucher code
 * @param {string|number} storeAdminId   - `id` from admin table (the target store)
 * @param {string} storeSourceDb         - 'jusjumpin' | 'jusjumpin_in_net'
 */
export const checkVoucherValueAtStore = async ({
  voucherNumber,
  storeAdminId,
  storeSourceDb,
}) => {
  const storePrefix = storeSourceDb === 'jusjumpin_in_net' ? 'jusjumpin_in_net.' : '';
  const cleanVoucher = String(voucherNumber).trim();

  // ── Step 1: find the voucher (check both DBs by voucher number OR code) ───
  const [db1Rows] = await db.execute(
    `SELECT v.id, v.mainref, v.activity, v.status, 'jusjumpin' AS source_db
     FROM vouchers v
     WHERE (TRIM(v.voucher) = ? OR TRIM(v.code) = ?)
       AND v.status = '1'
     LIMIT 1`,
    [cleanVoucher, cleanVoucher]
  );

  const [db2Rows] = await db.execute(
    `SELECT v.id, v.mainref, v.activity, v.status, 'jusjumpin_in_net' AS source_db
     FROM jusjumpin_in_net.vouchers v
     WHERE (TRIM(v.voucher) = ? OR TRIM(v.code) = ?)
       AND v.status = '1'
     LIMIT 1`,
    [cleanVoucher, cleanVoucher]
  );

  const voucherRow = db1Rows[0] || db2Rows[0] || null;

  if (!voucherRow) {
    // Check if the voucher exists at all (e.g. status 0 = already redeemed)
    const [chk1] = await db.execute(
      `SELECT v.id, v.status FROM vouchers v WHERE (TRIM(v.voucher) = ? OR TRIM(v.code) = ?) LIMIT 1`,
      [cleanVoucher, cleanVoucher]
    );
    const [chk2] = await db.execute(
      `SELECT v.id, v.status FROM jusjumpin_in_net.vouchers v WHERE (TRIM(v.voucher) = ? OR TRIM(v.code) = ?) LIMIT 1`,
      [cleanVoucher, cleanVoucher]
    );
    const existing = chk1[0] || chk2[0];
    if (existing) {
      return { found: false, isRedeemed: true, diffCharge: 0, timeplay: null };
    }
    return { found: false, isRedeemed: false, diffCharge: 0, timeplay: null };
  }

  const voucherPrefix = voucherRow.source_db === 'jusjumpin_in_net' ? 'jusjumpin_in_net.' : '';
  const mainref = voucherRow.mainref;

  if (!mainref) {
    return { found: true, diffCharge: 0, timeplay: null };
  }

  // ── Step 2: original pack activity (mainref) and per-voucher activity ─────
  const [roworig, roworigCh] = await Promise.all([
    findActivityById(mainref, voucherPrefix),
    findActivityById(voucherRow.activity, voucherPrefix),
  ]);

  if (!roworig) {
    return { found: true, diffCharge: 0, timeplay: null };
  }

  const timemins = roworig.timemins;

  // ── Step 3: target store's Voucher Main activity ──────────────────────────
  const voucherMainQuery = storePrefix
    ? `SELECT * FROM \`${storePrefix.slice(0, -1)}\`.\`activity\` WHERE \`aby\` = ? AND \`timemins\` = ? AND \`status\` = '1' AND \`atype\` = 'Voucher Main' LIMIT 1`
    : `SELECT * FROM \`activity\` WHERE \`aby\` = ? AND \`timemins\` = ? AND \`status\` = '1' AND \`atype\` = 'Voucher Main' LIMIT 1`;

  let [vmRows] = await db.execute(voucherMainQuery, [String(storeAdminId), String(timemins)]);
  let rowcurr_vm = vmRows[0];

  // Fallback: check other DB if store activity is stored in the other DB
  if (!rowcurr_vm) {
    const fbVmQuery = storePrefix
      ? `SELECT * FROM \`activity\` WHERE \`aby\` = ? AND \`timemins\` = ? AND \`status\` = '1' AND \`atype\` = 'Voucher Main' LIMIT 1`
      : `SELECT * FROM \`jusjumpin_in_net\`.\`activity\` WHERE \`aby\` = ? AND \`timemins\` = ? AND \`status\` = '1' AND \`atype\` = 'Voucher Main' LIMIT 1`;
    const [fbVmRows] = await db.execute(fbVmQuery, [String(storeAdminId), String(timemins)]);
    rowcurr_vm = fbVmRows[0];
  }

  // ── Step 4: same charge? diff = 0 ────────────────────────────────────────
  if (rowcurr_vm && parseFloat(roworig.charge) === parseFloat(rowcurr_vm.charge)) {
    return {
      found: true,
      diffCharge: 0,
      timeplay: timemins ?? null,
      voucherSourceDb: voucherRow.source_db,
      origActivity: {
        timemins: roworig.timemins,
        charge: roworig.charge,
        name: roworig.name,
      },
    };
  }

  // ── Step 5: charges differ — replicate the Daily-activity diff logic ──────
  // PHP: date('N') >= 6 means Saturday (6) or Sunday (7)
  const dayOfWeek = new Date().getDay(); // 0=Sun, 1=Mon...6=Sat
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

  const normalClause = "AND (`weekend` = '' OR `weekend` IS NULL)";
  const weekendClause = "AND `weekend` = '1'";
  const activeClause = isWeekend ? weekendClause : normalClause;

  const buildDailyQuery = (clause) => storePrefix
    ? `SELECT * FROM \`${storePrefix.slice(0, -1)}\`.\`activity\` WHERE \`aby\` = ? AND \`timemins\` = ? AND \`status\` = '1' AND \`atype\` = 'Daily' AND (\`tafter\` != 'Yes' OR \`tafter\` IS NULL) ${clause} LIMIT 1`
    : `SELECT * FROM \`activity\` WHERE \`aby\` = ? AND \`timemins\` = ? AND \`status\` = '1' AND \`atype\` = 'Daily' AND (\`tafter\` != 'Yes' OR \`tafter\` IS NULL) ${clause} LIMIT 1`;

  const buildFallbackQuery = (clause) => storePrefix
    ? `SELECT * FROM \`${storePrefix.slice(0, -1)}\`.\`activity\` WHERE \`aby\` = ? AND \`status\` = '1' AND \`atype\` = 'Daily' AND (\`tafter\` != 'Yes' OR \`tafter\` IS NULL) ${clause} ORDER BY \`timemins\` ASC LIMIT 1`
    : `SELECT * FROM \`activity\` WHERE \`aby\` = ? AND \`status\` = '1' AND \`atype\` = 'Daily' AND (\`tafter\` != 'Yes' OR \`tafter\` IS NULL) ${clause} ORDER BY \`timemins\` ASC LIMIT 1`;

  let rowcurr = null;

  // Try weekend/normal clause first
  const [dailyRows] = await db.execute(buildDailyQuery(activeClause), [String(storeAdminId), String(timemins)]);
  rowcurr = dailyRows[0] || null;

  // Fallback: if weekend but no weekend activity, try normal
  if (!rowcurr && isWeekend) {
    const [dailyNormalRows] = await db.execute(buildDailyQuery(normalClause), [String(storeAdminId), String(timemins)]);
    rowcurr = dailyNormalRows[0] || null;
  }

  // Fallback: no exact timemins match — get lowest timemins
  if (!rowcurr) {
    const [fbRows] = await db.execute(buildFallbackQuery(activeClause), [String(storeAdminId)]);
    rowcurr = fbRows[0] || null;

    if (!rowcurr && isWeekend) {
      const [fbNormalRows] = await db.execute(buildFallbackQuery(normalClause), [String(storeAdminId)]);
      rowcurr = fbNormalRows[0] || null;
    }
  }

  let curr_charge = 0;
  let timeplay = null;
  if (rowcurr) {
    curr_charge = parseFloat(rowcurr.charge) || 0;
    timeplay = rowcurr.timemins ?? null;
  }

  const orig_charge = roworigCh ? (parseFloat(roworigCh.charge) || 0) : 0;
  const raw_diff = curr_charge - orig_charge;
  const diffCharge = Math.max(0, raw_diff);

  return {
    found: true,
    diffCharge: Math.round(diffCharge),
    timeplay,
    voucherSourceDb: voucherRow.source_db,
    origActivity: {
      timemins: roworig.timemins,
      charge: roworig.charge,
      name: roworig.name,
    },
  };
};


export const findVoucherUsage = async (voucherIds) => {
  if (!voucherIds.length) {
    return [];
  }

  const placeholders = voucherIds.map(() => "?").join(",");

  const [rows] = await db.execute(
    `
    SELECT
      b.bid,
      b.subvoucher,
      b.date,
      b.time,
      b.endtime

    FROM booking b
    WHERE b.subvoucher IN (${placeholders})
    
    UNION ALL
    
    SELECT
      b.bid, b.subvoucher, b.date, b.time, b.endtime
    FROM jusjumpin_in_net.booking b
    WHERE b.subvoucher IN (${placeholders})
    
    ORDER BY date DESC, bid DESC
    `,
    [...voucherIds, ...voucherIds]
  );

  return rows;
};
