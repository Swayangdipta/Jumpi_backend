import dotenv from "dotenv";

dotenv.config();

export const env = {
    NODE_ENV: process.env.NODE_ENV || "development",

    PORT: Number(process.env.PORT) || 5000,

    DB_HOST: process.env.DB_HOST,
    DB_PORT: Number(process.env.DB_PORT),
    DB_USER: process.env.DB_USER,
    DB_PASSWORD: process.env.DB_PASSWORD,
    DB_NAME: process.env.DB_NAME,

    JWT_SECRET: process.env.JWT_SECRET,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN,

    WHATSAPP_API_URL: process.env.WHATSAPP_API_URL,
    WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID,
    WHATSAPP_AUTH_TOKEN: process.env.WHATSAPP_AUTH_TOKEN,

    ICICI_MERCHANT_ID: process.env.ICICI_MERCHANT_ID,
    ICICI_AGGREGATOR_ID: process.env.ICICI_AGGREGATOR_ID,
    ICICI_SECRET_KEY: process.env.ICICI_SECRET_KEY,
    ICICI_INITIATE_SALE_URL: process.env.ICICI_INITIATE_SALE_URL,
    ICICI_RETURN_URL: process.env.ICICI_RETURN_URL,
    ICICI_TIMEZONE: process.env.ICICI_TIMEZONE,

    PHICOMMERCE_QR_API_URL: process.env.PHICOMMERCE_QR_API_URL,
    PHICOMMERCE_QR_MERCHANT_ID: process.env.PHICOMMERCE_QR_MERCHANT_ID,
    PHICOMMERCE_QR_SECRET_KEY: process.env.PHICOMMERCE_QR_SECRET_KEY
};