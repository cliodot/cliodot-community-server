"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeOnboardingConnectors = removeOnboardingConnectors;
const mongoose_1 = __importDefault(require("mongoose"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const mongo_1 = __importDefault(require("../config/mongo"));
const connector_model_1 = __importDefault(require("../app/flowsync/connector/models/connector.model"));
const connector_version_model_1 = __importDefault(require("../app/flowsync/connector/models/connector.version.model"));
const connector_installation_model_1 = __importDefault(require("../app/flowsync/connector/models/connector.installation.model"));
const user_model_1 = __importDefault(require("../app/flowsync/user/user.model"));
const connector_core_service_1 = require("../app/flowsync/connector/services/connector.core.service");
const connector_ai_vector_util_1 = require("../app/flowsync/connector/utils/connector.ai-vector.util");
const CREATED_BY = process.env.ONBOARDING_CONNECTOR_CREATED_BY ||
    "34416d05-bdae-45ae-8f4c-a6e3eea4e2ec";
const CONVERTED_DIR = path_1.default.resolve(__dirname, "../../cliodot-connectors-onboarding/converted");
async function resolveTenantId() {
    const fromEnv = process.env.ONBOARDING_CONNECTOR_TENANT_ID?.trim();
    if (fromEnv)
        return fromEnv;
    const user = await user_model_1.default.findById(CREATED_BY).lean();
    return user?.tenant_id ?? null;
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
function readIdsFromConverted(only) {
    const files = listConnectorFiles(only);
    const ids = new Set();
    for (const filePath of files) {
        const raw = JSON.parse(fs_1.default.readFileSync(filePath, "utf8"));
        if (raw._id)
            ids.add(String(raw._id));
    }
    return [...ids].sort();
}
function readIdsFromFile(filePath) {
    const resolved = path_1.default.resolve(filePath);
    if (!fs_1.default.existsSync(resolved)) {
        throw new Error(`IDs file not found: ${resolved}`);
    }
    return fs_1.default
        .readFileSync(resolved, "utf8")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("#"));
}
function parseIdArgs(args) {
    const ids = [];
    for (let i = 0; i < args.length; i += 1) {
        if (args[i] === "--id") {
            const value = String(args[i + 1] || "").trim();
            if (!value)
                continue;
            for (const part of value.split(",")) {
                const id = part.trim();
                if (id)
                    ids.push(id);
            }
            i += 1;
        }
    }
    return ids;
}
async function resolveTargets(options) {
    const requestedIds = new Set(options.ids);
    if (options.fromConverted) {
        for (const id of readIdsFromConverted(options.only)) {
            requestedIds.add(id);
        }
    }
    if (requestedIds.size === 0) {
        throw new Error("No connector IDs provided. Use --id, --ids-file, or --from-converted.");
    }
    const targets = [];
    for (const connectorId of [...requestedIds].sort()) {
        if (options.tenantId) {
            targets.push({
                connectorId,
                tenantId: options.tenantId,
                source: "tenant-scoped",
            });
            continue;
        }
        const matches = await connector_model_1.default.find({ _id: connectorId })
            .select({ _id: 1, tenant_id: 1 })
            .lean();
        if (matches.length === 0) {
            targets.push({
                connectorId,
                tenantId: "",
                source: "not-found",
            });
            continue;
        }
        for (const match of matches) {
            if (!match.tenant_id)
                continue;
            targets.push({
                connectorId: match._id,
                tenantId: match.tenant_id,
                source: "db-lookup",
            });
        }
    }
    return targets;
}
async function purgeRelatedRecords(connectorId, tenantId, dryRun) {
    const versionQuery = { connector_id: connectorId };
    const installationQuery = { connector_id: connectorId };
    const versionCount = await connector_version_model_1.default.countDocuments(versionQuery);
    const installationCount = await connector_installation_model_1.default.countDocuments(installationQuery);
    if (!dryRun) {
        if (versionCount > 0) {
            await connector_version_model_1.default.deleteMany(versionQuery);
        }
        if (installationCount > 0) {
            await connector_installation_model_1.default.deleteMany(installationQuery);
        }
        (0, connector_ai_vector_util_1.removeConnectorVectorForAI)(connectorId, tenantId);
    }
    return { versions: versionCount, installations: installationCount };
}
async function removeConnectorTarget(target, options) {
    if (!target.tenantId) {
        return "notFound";
    }
    if (options.dryRun) {
        const exists = await connector_model_1.default.findOne({
            _id: target.connectorId,
            tenant_id: target.tenantId,
        }).lean();
        return exists ? "deleted" : "notFound";
    }
    if (options.purgeRelated) {
        await purgeRelatedRecords(target.connectorId, target.tenantId, false);
    }
    const result = await connector_core_service_1.ConnectorCoreService.deleteConnector({
        connectorId: target.connectorId,
        tenantId: target.tenantId,
        syncToStore: true,
    });
    if (!result.deleted && options.purgeRelated) {
        const versions = await connector_version_model_1.default.countDocuments({
            connector_id: target.connectorId,
        });
        if (versions > 0) {
            await connector_version_model_1.default.deleteMany({ connector_id: target.connectorId });
        }
    }
    return result.deleted ? "deleted" : "notFound";
}
function printUsage() {
    console.log(`Usage: npm run remove:onboarding-connectors -- [options]

Removes onboarding connectors from MongoDB by connector _id.

Env:
  ONBOARDING_CONNECTOR_CREATED_BY  (default: ${CREATED_BY})
  ONBOARDING_CONNECTOR_TENANT_ID     Optional tenant override

Options:
  --id <connectorId>   Remove one connector id (repeatable; comma-separated ok)
  --ids-file <path>    Text file with one connector id per line
  --from-converted     Remove all ids from cliodot-connectors-onboarding/converted
  --only <value>       With --from-converted, limit to matching converted files
  --purge-related      Also delete version rows, installations, and AI vectors
  --dry-run            Preview removals without writing to MongoDB
  --help, -h           Show this help

Examples:
  npm run remove:onboarding-connectors -- --id zoom.us
  npm run remove:onboarding-connectors -- --id zoom.us --id stripe.com
  npm run remove:onboarding-connectors -- --from-converted
  npm run remove:onboarding-connectors -- --from-converted --only zoom --purge-related
`);
}
async function removeOnboardingConnectors(options) {
    const dryRun = Boolean(options?.dryRun);
    const purgeRelated = Boolean(options?.purgeRelated);
    const tenantId = await resolveTenantId();
    const explicitIds = [...(options?.ids ?? [])];
    if (options?.idsFile) {
        explicitIds.push(...readIdsFromFile(options.idsFile));
    }
    const fromConverted = options?.fromConverted ?? explicitIds.length === 0;
    const targets = await resolveTargets({
        ids: explicitIds,
        tenantId,
        fromConverted,
        only: options?.only ?? null,
    });
    const summary = {
        total: targets.length,
        deleted: 0,
        notFound: 0,
        skipped: 0,
        failed: 0,
    };
    console.log(`[onboarding-connectors] remove targets=${targets.length}${tenantId ? ` tenant_id=${tenantId}` : ""}${dryRun ? " (dry-run)" : ""}${purgeRelated ? " purge-related" : ""}`);
    for (const target of targets) {
        try {
            const result = await removeConnectorTarget(target, { dryRun, purgeRelated });
            if (result === "deleted") {
                summary.deleted += 1;
                console.log(`DELETE ${target.connectorId} | tenant=${target.tenantId}`);
            }
            else if (result === "notFound") {
                summary.notFound += 1;
                console.warn(`MISSING ${target.connectorId}${target.tenantId ? ` | tenant=${target.tenantId}` : ""}`);
            }
            else {
                summary.skipped += 1;
                console.warn(`SKIP ${target.connectorId}`);
            }
        }
        catch (error) {
            summary.failed += 1;
            console.error(`FAIL ${target.connectorId}:`, error);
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
    const purgeRelated = args.includes("--purge-related");
    const fromConverted = args.includes("--from-converted");
    const onlyIdx = args.indexOf("--only");
    const only = onlyIdx >= 0 ? String(args[onlyIdx + 1] || "").trim() : null;
    const idsFileIdx = args.indexOf("--ids-file");
    const idsFile = idsFileIdx >= 0 ? String(args[idsFileIdx + 1] || "").trim() : null;
    const ids = parseIdArgs(args);
    try {
        await (0, mongo_1.default)();
        const summary = await removeOnboardingConnectors({
            ids,
            idsFile,
            fromConverted,
            only,
            dryRun,
            purgeRelated,
        });
        console.log("[onboarding-connectors] Remove complete:");
        console.log(`  - Total: ${summary.total}`);
        console.log(`  - Deleted: ${summary.deleted}`);
        console.log(`  - Not found: ${summary.notFound}`);
        console.log(`  - Skipped: ${summary.skipped}`);
        console.log(`  - Failed: ${summary.failed}`);
        await mongoose_1.default.connection.close();
        process.exit(summary.failed > 0 ? 1 : 0);
    }
    catch (error) {
        console.error("[onboarding-connectors] Remove failed:", error);
        await mongoose_1.default.connection.close().finally(() => process.exit(1));
    }
}
if (require.main === module) {
    run();
}
