"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.migrateConnectorInstallationIndexes = migrateConnectorInstallationIndexes;
const mongoose_1 = __importDefault(require("mongoose"));
const mongo_1 = __importDefault(require("../../config/mongo"));
const connector_installation_indexes_1 = require("../../app/flowsync/connector/models/connector.installation.indexes");
async function migrateConnectorInstallationIndexes() {
    await (0, connector_installation_indexes_1.ensureConnectorInstallationIndexes)();
    const indexes = await mongoose_1.default.connection
        .collection("flowsync_connector_installation")
        .indexes();
    return indexes.map((idx) => idx.name).filter(Boolean);
}
async function run() {
    await (0, mongo_1.default)();
    const indexNames = await migrateConnectorInstallationIndexes();
    console.log("[flowsync] Connector installation indexes:", indexNames.join(", "));
    await mongoose_1.default.connection.close();
}
if (require.main === module) {
    run().catch((err) => {
        console.error("[flowsync] Connector installation index migration failed", err);
        mongoose_1.default.connection.close().finally(() => process.exit(1));
    });
}
