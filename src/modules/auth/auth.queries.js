import db from "../../database/db.js";

/**
 * Find customer by mobile number
 */
export const findCustomerByMobile = async (mobile) => {
    const [rows] = await db.execute(
        `
        SELECT cid, name, email, mobile, status, cstatus, 'main' as source_db
        FROM customer
        WHERE mobile = ?
        UNION ALL
        SELECT cid, name, email, mobile, status, cstatus, 'net' as source_db
        FROM \`jusjumpin_in_net\`.customer
        WHERE mobile = ?
        LIMIT 1
        `,
        [mobile, mobile]
    );
    return rows[0] || null;
};

export const findCustomersByMobile = async (mobile) => {
    const [rows] = await db.execute(
        `
        SELECT cid, name, email, mobile, status, cstatus, 'main' as source_db
        FROM customer
        WHERE mobile = ?
        UNION ALL
        SELECT cid, name, email, mobile, status, cstatus, 'net' as source_db
        FROM \`jusjumpin_in_net\`.customer
        WHERE mobile = ?
        `,
        [mobile, mobile]
    );
    return rows || [];
};

export const findCustomerById = async (cid) => {
    const [rows] = await db.execute(
        `
        SELECT cid, name, email, mobile, status, cstatus, 'main' as source_db
        FROM customer
        WHERE cid = ?
        UNION ALL
        SELECT cid, name, email, mobile, status, cstatus, 'net' as source_db
        FROM \`jusjumpin_in_net\`.customer
        WHERE cid = ?
        LIMIT 1
        `,
        [cid, cid]
    );
    return rows[0] || null;
};

/**
 * Create new customer
 */
export const createCustomer = async (connection, payload) => {

    const [result] = await connection.execute(
        `
        INSERT INTO customer
        (
            date,
            name,
            email,
            mobile,
            status,
            cstatus
        )
        VALUES
        (
            CURDATE(),
            ?,
            ?,
            ?,
            '1',
            '1'
        )
        `,
        [
            payload.name,
            payload.email,
            payload.mobile
        ]
    );

    return result.insertId;
};
