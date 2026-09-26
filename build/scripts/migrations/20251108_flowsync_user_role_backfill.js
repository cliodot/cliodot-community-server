"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.backfillFlowSyncUsers = backfillFlowSyncUsers;
const mongoose_1 = __importDefault(require("mongoose"));
const mongo_1 = __importDefault(require("../../config/mongo"));
const user_model_1 = __importDefault(require("../../app/flowsync/user/user.model"));
const user_service_1 = require("../../app/flowsync/user/user.service");
async function backfillFlowSyncUsers() {
    const cursor = user_model_1.default.find({
        $or: [
            { role_assignments: { $exists: false } },
            { direct_permissions: { $exists: false } },
            { roles: { $exists: true, $ne: [] } },
        ],
    }, { _id: 1 }).cursor();
    let processed = 0;
    for await (const doc of cursor) {
        await user_service_1.FlowUserService.backfillLegacyUser(doc._id);
        processed += 1;
    }
    return processed;
}
async function run() {
    await (0, mongo_1.default)();
    const count = await backfillFlowSyncUsers();
    console.log(`[flowsync] Backfilled ${count} user documents.`);
    await mongoose_1.default.connection.close();
}
if (require.main === module) {
    run().catch((err) => {
        console.error("[flowsync] Migration failed", err);
        mongoose_1.default.connection.close().finally(() => process.exit(1));
    });
}
