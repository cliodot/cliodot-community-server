"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedOnboardingConnectors = seedOnboardingConnectors;
const mongoose_1 = __importDefault(require("mongoose"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const mongo_1 = __importDefault(require("../config/mongo"));
const connector_model_1 = __importDefault(require("../app/flowsync/connector/models/connector.model"));
const user_model_1 = __importDefault(require("../app/flowsync/user/user.model"));
const connector_interface_1 = require("../app/flowsync/connector/connector.interface");
const connector_version_service_1 = require("../app/flowsync/connector/services/connector.version.service");
const connector_utils_service_1 = require("../app/flowsync/connector/services/connector.utils.service");
const connector_semver_util_1 = require("../app/flowsync/connector/utils/connector.semver.util");
const CREATED_BY = process.env.ONBOARDING_CONNECTOR_CREATED_BY ||
    "34416d05-bdae-45ae-8f4c-a6e3eea4e2ec";
const CONVERTED_DIR = path_1.default.resolve(__dirname, "../../cliodot-connectors-onboarding/converted");
async function resolveTenantId() {
    const fromEnv = process.env.ONBOARDING_CONNECTOR_TENANT_ID?.trim();
    if (fromEnv)
        return fromEnv;
    const user = await user_model_1.default.findById(CREATED_BY).lean();
    if (!user?.tenant_id) {
        throw new Error(`FlowUser ${CREATED_BY} not found or missing tenant_id. Set ONBOARDING_CONNECTOR_TENANT_ID.`);
    }
    return user.tenant_id;
}
function normalizeConnector(raw, tenantId) {
    const meta = raw.meta || {};
    return {
        _id: String(raw._id),
        tenant_id: tenantId,
        created_by: CREATED_BY,
        name: String(raw.name || raw._id),
        slug: String(raw.slug || raw._id),
        description: raw.description,
        type: raw.type || connector_interface_1.ConnectorType.REST,
        base_url: raw.base_url,
        base_urls: raw.base_urls,
        allowBaseUrlEdit: raw.allowBaseUrlEdit,
        auth: raw.auth,
        endpoints: raw.endpoints ?? [],
        actions: raw.actions ?? [],
        useDefaultAuth: raw.useDefaultAuth,
        capabilities: raw.capabilities,
        test_config: raw.test_config,
        metadata: raw.metadata,
        meta: {
            ...meta,
            logo: String(meta.logo || ""),
            status: meta.status || connector_interface_1.ConnectorStatus.ACTIVE,
            last_updated: new Date().toISOString(),
            visibility_settings: {
                visibility: connector_interface_1.ConnectorVisibility.PUBLIC,
                public_access: connector_interface_1.ConnectorPublicAccess.READ,
            },
        },
    };
}
async function upsertConnector(data, dryRun) {
    if (dryRun) {
        const exists = await connector_model_1.default.findOne({
            _id: data._id,
            tenant_id: data.tenant_id,
        }).lean();
        return exists ? "updated" : "created";
    }
    const existing = await connector_model_1.default.findOne({
        _id: data._id,
        tenant_id: data.tenant_id,
    }).lean();
    let plain;
    if (existing) {
        const updated = await connector_model_1.default.findOneAndUpdate({ _id: data._id, tenant_id: data.tenant_id }, { $set: data }, { new: true }).lean();
        if (!updated) {
            throw new Error(`Failed to update connector ${data._id}`);
        }
        plain = updated;
    }
    else {
        const doc = await connector_model_1.default.create(data);
        plain = connector_utils_service_1.ConnectorUtilsService.toPlainConnector(doc);
    }
    await connector_version_service_1.ConnectorVersionService.createInitialDraftFromHead(plain);
    let forStore = plain;
    if ((0, connector_version_service_1.usesConnectorVersioning)(plain)) {
        forStore = await connector_version_service_1.ConnectorVersionService.getMergedConnector(plain, connector_semver_util_1.CONNECTOR_VERSION_DRAFT);
    }
    connector_utils_service_1.ConnectorUtilsService.syncToStore(forStore, true);
    return existing ? "updated" : "created";
}
function listConnectorFiles(only) {
    if (!fs_1.default.existsSync(CONVERTED_DIR)) {
        throw new Error(`Converted folder not found: ${CONVERTED_DIR}`);
    }
    return fs_1.default
        .readdirSync(CONVERTED_DIR)
        .filter((name) => name.endsWith(".json"))
        .filter((name) => {
        if (!only)
            return true;
        const stem = name.replace(/\.json$/i, "");
        return (stem === only ||
            stem.startsWith(`${only}__`) ||
            stem.includes(only));
    })
        .sort()
        .map((name) => path_1.default.join(CONVERTED_DIR, name));
}
function printUsage() {
    console.log(`Usage: npm run seed:onboarding-connectors -- [options]

Seeds public connectors from cliodot-connectors-onboarding/converted into MongoDB.

Env:
  ONBOARDING_CONNECTOR_CREATED_BY  (default: ${CREATED_BY})
  ONBOARDING_CONNECTOR_TENANT_ID     Optional tenant override

Options:
  --dry-run          Preview upserts without writing to MongoDB
  --only <value>     Seed only files matching prefix, stem, or _id fragment
  --help, -h         Show this help
`);
}
async function seedOnboardingConnectors(options) {
    const dryRun = Boolean(options?.dryRun);
    const only = options?.only ?? null;
    const tenantId = await resolveTenantId();
    const files = listConnectorFiles(only);
    const summary = {
        total: files.length,
        created: 0,
        updated: 0,
        skipped: 0,
        failed: 0,
    };
    console.log(`[onboarding-connectors] tenant_id=${tenantId} created_by=${CREATED_BY} files=${files.length}${dryRun ? " (dry-run)" : ""}`);
    for (const filePath of files) {
        const filename = path_1.default.basename(filePath);
        try {
            const raw = JSON.parse(fs_1.default.readFileSync(filePath, "utf8"));
            if (!raw._id) {
                console.warn(`SKIP ${filename}: missing _id`);
                summary.skipped += 1;
                continue;
            }
            const connector = normalizeConnector(raw, tenantId);
            const result = await upsertConnector(connector, dryRun);
            if (result === "created")
                summary.created += 1;
            else
                summary.updated += 1;
            console.log(`${result === "created" ? "CREATE" : "UPDATE"} ${filename} | _id=${connector._id} | endpoints=${connector.endpoints?.length ?? 0}`);
        }
        catch (error) {
            summary.failed += 1;
            console.error(`FAIL ${filename}:`, error);
        }
    }
    return summary;
}
async function run() {
    const args = process.argv.slice(2);
    if (args.includes("--help") || args.includes("-h")) {
        printUsage();
        process.exit(0);
    }
    const dryRun = args.includes("--dry-run");
    const onlyIdx = args.indexOf("--only");
    const only = onlyIdx >= 0 ? String(args[onlyIdx + 1] || "").trim() : null;
    try {
        await (0, mongo_1.default)();
        const summary = await seedOnboardingConnectors({ dryRun, only });
        console.log("[onboarding-connectors] Seed complete:");
        console.log(`  - Total: ${summary.total}`);
        console.log(`  - Created: ${summary.created}`);
        console.log(`  - Updated: ${summary.updated}`);
        console.log(`  - Skipped: ${summary.skipped}`);
        console.log(`  - Failed: ${summary.failed}`);
        await mongoose_1.default.connection.close();
        process.exit(summary.failed > 0 ? 1 : 0);
    }
    catch (error) {
        console.error("[onboarding-connectors] Seed failed:", error);
        await mongoose_1.default.connection.close().finally(() => process.exit(1));
    }
}
if (require.main === module) {
    run();
}
