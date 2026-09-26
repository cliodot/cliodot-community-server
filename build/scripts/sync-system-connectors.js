"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.syncSystemConnectors = syncSystemConnectors;
const mongoose_1 = __importDefault(require("mongoose"));
const mongo_1 = __importDefault(require("../config/mongo"));
const connector_model_1 = __importDefault(require("../app/flowsync/connector/models/connector.model"));
const mysql_store_1 = require("../store/db/mysql.store");
const postgresql_store_1 = require("../store/db/postgresql.store");
const mongodb_store_1 = require("../store/db/mongodb.store");
const redis_store_1 = require("../store/db/redis.store");
const bearer_store_1 = require("../store/middleware/bearer.store");
const oauth_store_1 = require("../store/middleware/oauth.store");
const basic_store_1 = require("../store/middleware/basic.store");
const api_key_store_1 = require("../store/middleware/api_key.store");
const custom_header_store_1 = require("../store/middleware/custom_header.store");
const custom_store_1 = require("../store/middleware/custom.store");
const responder_1 = require("../store/responder");
const encryptions_1 = require("../store/encryptions");
const smtp_store_1 = require("../store/email/smtp.store");
const gmail_store_1 = require("../store/email/gmail.store");
const outlook_store_1 = require("../store/email/outlook.store");
const validator_1 = require("../store/validator");
const logic_1 = require("../store/logic");
const utils_1 = require("../store/utils");
const commercial_store_1 = require("../store/product/commercial.store");
const provider_store_1 = require("../store/product/provider.store");
const systemConnectors = [
    mysql_store_1.mysqlConnector,
    postgresql_store_1.postgresqlConnector,
    mongodb_store_1.mongodbConnector,
    redis_store_1.redisConnector,
    bearer_store_1.bearerAuthConfig,
    oauth_store_1.oauthAuthConfig,
    basic_store_1.basicAuthConfig,
    api_key_store_1.apiKeyAuthConfig,
    custom_header_store_1.customHeaderAuthConfig,
    custom_store_1.customAuthConfig,
    responder_1.httpResponderConfig,
    responder_1.jsonResponderConfig,
    responder_1.rawResponderConfig,
    responder_1.redirectResponderConfig,
    responder_1.emptyResponderConfig,
    encryptions_1.aesEncryptionConfig,
    encryptions_1.rsaEncryptionConfig,
    encryptions_1.hashEncryptionConfig,
    encryptions_1.hmacEncryptionConfig,
    encryptions_1.base64EncryptionConfig,
    encryptions_1.passwordEncryptionConfig,
    smtp_store_1.smtpConnector,
    gmail_store_1.gmailConnector,
    outlook_store_1.outlookConnector,
    validator_1.validatorConnector,
    logic_1.loopLogicConfig,
    logic_1.conditionLogicConfig,
    logic_1.codeLogicConfig,
    utils_1.dateTimeUtilityConfig,
    utils_1.randomUtilityConfig,
    utils_1.geoUtilityConfig,
    utils_1.stringUtilityConfig,
    utils_1.mathUtilityConfig,
    utils_1.compareUtilityConfig,
    utils_1.googleOAuthUtilityConfig,
    utils_1.appleOAuthUtilityConfig,
    commercial_store_1.commercialConnector,
    provider_store_1.providerConnector,
];
async function syncSystemConnectors() {
    let created = 0;
    let updated = 0;
    let skipped = 0;
    for (const connector of systemConnectors) {
        try {
            // System connectors don't have tenant_id
            const existing = await connector_model_1.default.findOne({
                _id: connector._id,
                type: "system",
            }).lean();
            if (existing) {
                // Update existing system connector
                await connector_model_1.default.findOneAndUpdate({ _id: connector._id }, {
                    $set: {
                        name: connector.name,
                        slug: connector.slug,
                        type: connector.type,
                        base_url: connector.base_url,
                        auth: connector.auth,
                        endpoints: connector.endpoints,
                        actions: connector.actions,
                        meta: connector.meta,
                        useDefaultAuth: connector.useDefaultAuth,
                        capabilities: connector.capabilities,
                        test_config: connector.test_config,
                        metadata: connector.metadata,
                        created_by: connector.created_by || "system",
                    },
                }, { upsert: false });
                updated++;
                console.log(`✓ Updated system connector: ${connector._id}`);
            }
            else {
                // Create new system connector
                await connector_model_1.default.create({
                    ...connector,
                    created_by: connector.created_by || "system",
                });
                created++;
                console.log(`✓ Created system connector: ${connector._id}`);
            }
        }
        catch (error) {
            console.error(`✗ Failed to sync connector ${connector._id}:`, error);
            skipped++;
        }
    }
    return { created, updated, skipped };
}
async function run() {
    try {
        await (0, mongo_1.default)();
        console.log("[system-connectors] Starting sync...");
        const result = await syncSystemConnectors();
        console.log(`[system-connectors] Sync complete:`);
        console.log(`  - Created: ${result.created}`);
        console.log(`  - Updated: ${result.updated}`);
        console.log(`  - Skipped: ${result.skipped}`);
        await mongoose_1.default.connection.close();
        process.exit(0);
    }
    catch (error) {
        console.error("[system-connectors] Sync failed:", error);
        await mongoose_1.default.connection.close().finally(() => process.exit(1));
    }
}
if (require.main === module) {
    run();
}
