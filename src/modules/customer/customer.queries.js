import db from "../../database/db.js";

export const findCustomerProfileById = async (cid) => {
    const [rows] = await db.execute(
        `
        SELECT
            cid,
            name,
            mobile,
            email,
            Address,
            dob,
            cardno,
            expiry,
            pack,
            pmode,
            amount,
            cstatus,
            status
        FROM customer
        WHERE cid = ?
        UNION ALL
        SELECT
            cid, name, mobile, email, Address, dob, cardno, expiry, pack, pmode, amount, cstatus, status
        FROM jusjumpin_in_net.customer
        WHERE cid = ?
        LIMIT 1
        `,
        [cid, cid]
    );

    return rows[0] || null;
};

/**
 * Get customer information needed by the dashboard.
 */
export const findCustomerForDashboard = async (cid) => {
    const [rows] = await db.execute(
        `
        SELECT
            cid,
            name,
            mobile,
            email,
            pack,
            cardno,
            expiry,
            nextfdate,
            nextftime,
            fdstatus,
            cstatus,
            status
        FROM customer
        WHERE cid = ?
        UNION ALL
        SELECT
            cid, name, mobile, email, pack, cardno, expiry, NULL AS nextfdate, NULL AS nextftime, NULL AS fdstatus, cstatus, status
        FROM jusjumpin_in_net.customer
        WHERE cid = ?
        LIMIT 1
        `,
        [cid, cid]
    );

    return rows[0] || null;
};


/**
 * Count Total Activity from booking & bookingapp tables where status='1'
 */
export const countActiveBookings = async (customerId) => {
    const cid = String(customerId);
    const [rows] = await db.execute(
        `
        SELECT (
          (SELECT COUNT(*) FROM booking WHERE cusref = ? AND status = '1') +
          (SELECT COUNT(*) FROM bookingapp WHERE cusref = ? AND status = '1') +
          (SELECT COUNT(*) FROM jusjumpin_in_net.booking WHERE cusref = ? AND status = '1') +
          (SELECT COUNT(*) FROM jusjumpin_in_net.bookingapp WHERE cusref = ? AND status = '1')
        ) AS total
        `,
        [cid, cid, cid, cid]
    );

    return Number(rows[0]?.total || 0);
};


/**
 * Count Birthday Parties from bill table where status=1
 */
export const countPartyFiles = async (mobile) => {
    const [rows] = await db.execute(
        `
        SELECT (
          (SELECT COUNT(*) FROM bill WHERE mobile = ? AND status = 1) +
          (SELECT COUNT(*) FROM jusjumpin_in_net.bill WHERE mobile = ? AND status = 1)
        ) AS total
        `,
        [mobile, mobile]
    );

    return Number(rows[0]?.total || 0);
};


/**
 * Count open customer queries.
 */
export const countOpenQueries = async (mobile) => {
    const [rows] = await db.execute(
        `
        SELECT (
          (SELECT COUNT(*) FROM query WHERE mobile = ? AND status != 'closed') +
          (SELECT COUNT(*) FROM jusjumpin_in_net.query WHERE mobile = ? AND status != 'closed')
        ) AS total
        `,
        [mobile, mobile]
    );

    return Number(rows[0]?.total || 0);
};

/**
 * Find stores for dashboard
 */
export const findStores = async () => {
    const [rows] = await db.execute(
        `
        SELECT uname FROM admin WHERE utype = 'store' AND status = 1
        UNION ALL
        SELECT uname FROM jusjumpin_in_net.admin WHERE utype = 'store' AND status = 1
        `
    );

    return rows || [];
};

/**
 * Get the customer's next upcoming booking.
 */
export const findNextVisit = async (customerId) => {
    // keeping it just in case, though it's removed from dashboard UI
    const cid = String(customerId);
    const [rows] = await db.execute(
        `
        SELECT
            bid,
            bookid,
            date,
            time,
            endtime,
            strtime,
            duration,
            pack,
            cusname
        FROM booking
        WHERE cusref = ?
          AND date >= CURDATE()
          AND cancellation_flag = 0
        UNION ALL
        SELECT
            bid, bookid, date, time, endtime, strtime, duration, pack, cusname
        FROM bookingapp
        WHERE cusref = ?
          AND date >= CURDATE()
          AND cancellation_flag = 0
          AND status = '1'
        UNION ALL
        SELECT
            bid, bookid, date, time, endtime, strtime, duration, pack, cusname
        FROM jusjumpin_in_net.booking
        WHERE cusref = ?
          AND date >= CURDATE()
          AND cancellation_flag = 0
        UNION ALL
        SELECT
            bid, bookid, date, time, endtime, strtime, duration, pack, cusname
        FROM jusjumpin_in_net.bookingapp
        WHERE cusref = ?
          AND date >= CURDATE()
          AND cancellation_flag = 0
          AND status = '1'
        ORDER BY date ASC, bid ASC
        LIMIT 1
        `,
        [cid, cid, cid, cid]
    );

    return rows[0] || null;
};


/**
 * Get the latest bill for the dashboard.
 */
export const findLatestBill = async (mobile) => {
    const [rows] = await db.execute(
        `
        SELECT
            blid,
            date,
            time,
            bkngno,
            fblno,
            event_type,
            net,
            finalamt,
            advance,
            pending,
            payment_mode,
            status
        FROM bill
        WHERE mobile = ?
        UNION ALL
        SELECT
            blid, date, time, bkngno, fblno, event_type, net, finalamt, advance, pending, payment_mode, status
        FROM jusjumpin_in_net.bill
        WHERE mobile = ?
        ORDER BY date DESC, blid DESC
        LIMIT 1
        `,
        [mobile, mobile]
    );

    return rows[0] || null;
};


/**
 * Calculate the total pending amount across the customer's bills.
 */
export const getPendingAmount = async (mobile) => {
    const [rows] = await db.execute(
        `
        SELECT
            COALESCE(
                SUM(
                    CASE
                        WHEN pending REGEXP '^-?[0-9]+(\\.[0-9]+)?$'
                        THEN CAST(pending AS DECIMAL(12,2))
                        ELSE 0
                    END
                ),
                0
            ) AS pendingAmount
        FROM (
          SELECT pending FROM bill WHERE mobile = ?
          UNION ALL
          SELECT pending FROM jusjumpin_in_net.bill WHERE mobile = ?
        ) AS combined_bills
        `,
        [mobile, mobile]
    );

    return Number(rows[0]?.pendingAmount || 0);
};


/**
 * Get the latest party/event information.
 */
export const findLatestEvent = async (mobile) => {
    const [rows] = await db.execute(
        `
        SELECT
            blid,
            event_type,
            bdate,
            fdate,
            ftime,
            tslot,
            theme,
            status
        FROM bill
        WHERE mobile = ?
          AND event_type IS NOT NULL
          AND event_type <> ''
        UNION ALL
        SELECT
            blid, event_type, bdate, fdate, ftime, tslot, theme, status
        FROM jusjumpin_in_net.bill
        WHERE mobile = ?
          AND event_type IS NOT NULL
          AND event_type <> ''
        ORDER BY
            COALESCE(fdate, STR_TO_DATE(bdate, '%Y-%m-%d')) DESC,
            blid DESC
        LIMIT 1
        `,
        [mobile, mobile]
    );

    return rows[0] || null;
};
