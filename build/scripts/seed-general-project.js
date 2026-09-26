"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GENERAL_PROJECT_DESCRIPTION = exports.GENERAL_PROJECT_NAME = void 0;
exports.seedGeneralProject = seedGeneralProject;
const mongoose_1 = __importDefault(require("mongoose"));
const mongo_1 = __importDefault(require("../config/mongo"));
const project_service_1 = require("../app/flowsync/projects/project.service");
const project_model_1 = __importDefault(require("../app/flowsync/projects/project.model"));
const user_model_1 = __importDefault(require("../app/flowsync/user/user.model"));
const workflow_model_1 = require("../app/flowsync/workflows/workflow.model");
const gateway_model_1 = __importDefault(require("../app/flowsync/connector-gateway/gateway.model"));
const auth_app_model_1 = __importDefault(require("../app/flowsync/auth-apps/auth-app.model"));
const event_app_model_1 = __importDefault(require("../app/flowsync/event-apps/event-app.model"));
const oauth_app_model_1 = __importDefault(require("../app/flowsync/oauth-apps/oauth-app.model"));
const identity_app_model_1 = __importDefault(require("../app/flowsync/identity-apps/identity-app.model"));
const memory_app_model_1 = __importDefault(require("../app/flowsync/memory-apps/memory-app.model"));
const webhook_app_model_1 = __importDefault(require("../app/flowsync/webhook-apps/webhook-app.model"));
const commercial_app_model_1 = __importDefault(require("../app/flowsync/commercial-apps/commercial-app/commercial-app.model"));
const provider_app_model_1 = __importDefault(require("../app/flowsync/provider-services-apps/provider-app.model"));
const function_model_1 = __importDefault(require("../app/flowsync/function/function.model"));
exports.GENERAL_PROJECT_NAME = "General";
exports.GENERAL_PROJECT_DESCRIPTION = "Default project for work that is not assigned to a specific project.";
const ORPHAN_FILTER = {
    $or: [{ project_id: { $exists: false } }, { project_id: null }, { project_id: "" }],
};
const COLLECTIONS = [
    { key: "workflow_groups", model: workflow_model_1.WorkflowGroupModel },
    {
        key: "workflow_groups_prod",
        model: workflow_model_1.WorkflowGroupProdModel,
        extras: async (tenantId, projectId, dryRun) => {
            if (dryRun) {
                return workflow_model_1.WorkflowGroupProdModel.countDocuments({
                    tenant_id: tenantId,
                    ...ORPHAN_FILTER,
                });
            }
            const result = await workflow_model_1.WorkflowGroupProdModel.updateMany({ tenant_id: tenantId, ...ORPHAN_FILTER }, { $set: { project_id: projectId, "artifacts.$[].projectId": projectId } });
            return result.modifiedCount;
        },
    },
    { key: "gateways", model: gateway_model_1.default },
    { key: "auth_apps", model: auth_app_model_1.default },
    { key: "event_apps", model: event_app_model_1.default },
    { key: "oauth_apps", model: oauth_app_model_1.default },
    { key: "identity_apps", model: identity_app_model_1.default },
    { key: "memory_apps", model: memory_app_model_1.default },
    { key: "webhook_apps", model: webhook_app_model_1.default },
    { key: "commercial_apps", model: commercial_app_model_1.default },
    { key: "provider_apps", model: provider_app_model_1.default },
    { key: "functions", model: function_model_1.default },
];
function parseArgs(argv) {
    const parsed = {
        dryRun: false,
        help: false,
    };
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === "--help" || arg === "-h") {
            parsed.help = true;
            continue;
        }
        if (arg === "--dry-run") {
            parsed.dryRun = true;
            continue;
        }
        if (arg.startsWith("--tenant=")) {
            parsed.tenant = arg.slice("--tenant=".length).trim();
            continue;
        }
        if (arg === "--tenant") {
            parsed.tenant = String(argv[i + 1] || "").trim();
            i += 1;
        }
    }
    return parsed;
}
function printHelp() {
    console.log(`
Usage: npm run seed:general-project -- [--tenant <tenantId>] [--dry-run]

Creates a General project per tenant (if missing) and assigns every
workflow, gateway, and app that has no project_id to that project.

Examples:
  npm run seed:general-project
  npm run seed:general-project -- --tenant ten_...
  npm run seed:general-project -- --dry-run
`);
}
async function collectTenantIds(onlyTenant) {
    if (onlyTenant)
        return [onlyTenant];
    const ids = new Set();
    for (const collection of COLLECTIONS) {
        const found = await collection.model.distinct("tenant_id", ORPHAN_FILTER);
        for (const tenantId of found) {
            if (tenantId)
                ids.add(String(tenantId));
        }
    }
    return [...ids].sort();
}
async function resolveCreatedBy(tenantId) {
    const user = await user_model_1.default.findOne({ tenant_id: tenantId })
        .select("_id")
        .lean();
    return user?._id || "system";
}
async function ensureGeneralProject(tenantId, dryRun) {
    const existing = await project_model_1.default.findOne({
        tenant_id: tenantId,
        name: new RegExp(`^${exports.GENERAL_PROJECT_NAME}$`, "i"),
    }).lean();
    if (existing) {
        return { project: existing, created: false };
    }
    if (dryRun) {
        return {
            project: { _id: "(dry-run)", tenant_id: tenantId, name: exports.GENERAL_PROJECT_NAME },
            created: true,
        };
    }
    const created = await project_service_1.ProjectService.createProject({
        tenant_id: tenantId,
        created_by: await resolveCreatedBy(tenantId),
        name: exports.GENERAL_PROJECT_NAME,
        description: exports.GENERAL_PROJECT_DESCRIPTION,
    });
    return { project: created.project, created: true };
}
async function assignCollection(collection, tenantId, projectId, dryRun) {
    if (collection.extras) {
        return collection.extras(tenantId, projectId, dryRun);
    }
    const filter = { tenant_id: tenantId, ...ORPHAN_FILTER };
    if (dryRun) {
        return collection.model.countDocuments(filter);
    }
    const result = await collection.model.updateMany(filter, { $set: { project_id: projectId } });
    return result.modifiedCount;
}
async function seedGeneralProject(options) {
    const tenantIds = await collectTenantIds(options.tenant);
    const summaries = [];
    for (const tenantId of tenantIds) {
        const { project, created } = await ensureGeneralProject(tenantId, !!options.dryRun);
        const counts = {};
        for (const collection of COLLECTIONS) {
            counts[collection.key] = await assignCollection(collection, tenantId, project._id, !!options.dryRun);
        }
        summaries.push({
            tenant_id: tenantId,
            project_id: project._id,
            created_project: created,
            counts,
        });
    }
    return summaries;
}
async function run() {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
        printHelp();
        process.exit(0);
    }
    await (0, mongo_1.default)();
    const summaries = await seedGeneralProject({
        tenant: args.tenant,
        dryRun: args.dryRun,
    });
    if (!summaries.length) {
        console.log("[general-project] No tenants with unassigned work.");
        return;
    }
    for (const summary of summaries) {
        const moved = Object.values(summary.counts).reduce((sum, count) => sum + count, 0);
        console.log(`[general-project] tenant=${summary.tenant_id} project=${summary.project_id} created=${summary.created_project} moved=${moved}${args.dryRun ? " (dry-run)" : ""}`);
        for (const [key, count] of Object.entries(summary.counts)) {
            if (count > 0)
                console.log(`  - ${key}: ${count}`);
        }
    }
}
if (require.main === module) {
    run()
        .then(async () => {
        await mongoose_1.default.connection.close();
        process.exit(0);
    })
        .catch(async (error) => {
        console.error("[general-project] Failed:", error);
        await mongoose_1.default.connection.close().finally(() => process.exit(1));
    });
}
