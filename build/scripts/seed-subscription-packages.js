#!/usr/bin/env npx ts-node --transpile-only
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const mongo_1 = __importDefault(require("../config/mongo"));
const mongoose_1 = __importDefault(require("mongoose"));
const subscription_model_1 = require("../app/biller/subscriptions/subscription.model");
const packages_catalog_1 = require("../app/biller/subscriptions/packages.catalog");
async function seedSubscriptionPackages() {
    await (0, mongo_1.default)();
    if (mongoose_1.default.connection.readyState !== 1) {
        throw new Error("MongoDB is not connected");
    }
    const existing = await subscription_model_1.SubscriptionPackageModel.find({}).select("name slug").lean();
    const deleted = await subscription_model_1.SubscriptionPackageModel.deleteMany({});
    const created = [];
    for (const pkg of packages_catalog_1.SUBSCRIPTION_PACKAGE_CATALOG) {
        const doc = await subscription_model_1.SubscriptionPackageModel.create(pkg);
        created.push({ id: doc._id, name: doc.name, slug: doc.slug });
    }
    if (process.argv.includes("--write-json")) {
        const payload = { packages: packages_catalog_1.SUBSCRIPTION_PACKAGE_CATALOG };
        const json = JSON.stringify(payload, null, 2) + "\n";
        const dir = path_1.default.resolve(__dirname, "../app/biller/subscriptions");
        fs_1.default.writeFileSync(path_1.default.join(dir, "production-packages.json"), json);
        fs_1.default.writeFileSync(path_1.default.join(dir, "sample-packages.json"), json);
    }
    return { deleted: deleted.deletedCount, previous: existing, created };
}
seedSubscriptionPackages()
    .then((result) => {
    console.log(`Deleted ${result.deleted} packages:`);
    for (const pkg of result.previous) {
        console.log(`  - ${pkg.name} (${pkg.slug})`);
    }
    console.log(`Created ${result.created.length} packages:`);
    for (const pkg of result.created) {
        console.log(`  - ${pkg.name} (${pkg.slug}) ${pkg.id}`);
    }
    return mongoose_1.default.connection.close();
})
    .then(() => process.exit(0))
    .catch(async (error) => {
    console.error(error);
    await mongoose_1.default.connection.close().catch(() => undefined);
    process.exit(1);
});
