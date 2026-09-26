#!/usr/bin/env npx ts-node --transpile-only
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const mongo_1 = __importDefault(require("../config/mongo"));
const memory_object_model_1 = __importDefault(require("../app/flowsync/memory-apps/memory-object.model"));
const memory_embedding_model_1 = __importDefault(require("../app/flowsync/memory-apps/memory-embedding.model"));
const memory_ingest_service_1 = require("../app/flowsync/memory-apps/memory-ingest.service");
const TENANT_ID = process.env.MEMORY_SEED_TENANT_ID || "34416d05-bdae-45ae-8f4c-a6e3eea4e2ec";
const APP_ID = process.env.MEMORY_SEED_APP_ID || "mem_app_6a75af073aaf35b16c884441";
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
async function main() {
    await (0, mongo_1.default)();
    const embedded = new Set((await memory_embedding_model_1.default.distinct("object_id", {
        tenant_id: TENANT_ID,
        memory_app_id: APP_ID,
    })).map(String));
    const objects = await memory_object_model_1.default.find({
        tenant_id: TENANT_ID,
        memory_app_id: APP_ID,
        deleted_at: null,
    }).lean();
    const missing = objects.filter((o) => !embedded.has(String(o._id)));
    console.log(`missing embeddings ${missing.length}`);
    let ok = 0;
    let fail = 0;
    for (const obj of missing) {
        try {
            await memory_ingest_service_1.MemoryIngestService.indexObject(obj);
            ok += 1;
            console.log(`indexed ${obj._id}`);
            await sleep(500);
        }
        catch (err) {
            fail += 1;
            console.error(`fail ${obj._id}: ${err?.message || err}`);
            await sleep(2000);
        }
    }
    console.log(`repair done ok=${ok} fail=${fail}`);
    process.exit(fail > 0 ? 1 : 0);
}
main().catch((err) => {
    console.error(err);
    process.exit(1);
});
