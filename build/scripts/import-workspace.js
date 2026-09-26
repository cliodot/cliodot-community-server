"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const mongoose_1 = __importDefault(require("mongoose"));
const mongo_1 = __importDefault(require("../config/mongo"));
const workspace_bundle_import_service_1 = require("../app/flowsync/workspace-bundle/workspace-bundle.import.service");
function parseArgs(argv) {
    const parsed = {
        help: false,
    };
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === "--help" || arg === "-h") {
            parsed.help = true;
            continue;
        }
        const match = arg.match(/^--(file|tenant|user|name)=(.*)$/);
        if (match) {
            parsed[match[1]] = match[2];
            continue;
        }
        if (arg === "--file" || arg === "--tenant" || arg === "--user" || arg === "--name") {
            parsed[arg.slice(2)] = argv[i + 1];
            i += 1;
        }
    }
    return parsed;
}
function printHelp() {
    console.log(`
Usage: npm run import:workspace -- --file bundle.json --tenant <destTenantId> --user <userId> [--name "Imported project"]

Binds the bundle to the destination tenant, remaps ids, and regenerates
placeholder credentials. Does not copy source tenant_id or live secrets.

Examples:
  npm run import:workspace -- --file ./workspace.json --tenant ten_prod --user usr_...
`);
}
async function run() {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
        printHelp();
        process.exit(0);
    }
    if (!args.file || !args.tenant || !args.user) {
        printHelp();
        throw new Error("--file, --tenant, and --user are required");
    }
    const filePath = path_1.default.resolve(args.file);
    const bundle = JSON.parse(fs_1.default.readFileSync(filePath, "utf8"));
    await (0, mongo_1.default)();
    const result = await workspace_bundle_import_service_1.WorkspaceImportService.importWorkspace({
        tenantId: args.tenant,
        createdBy: args.user,
        bundle,
        projectName: args.name,
    });
    console.log(`[workspace-import] tenant=${result.tenant_id} project=${result.project_id}`);
    console.log("[workspace-import] id_map", JSON.stringify(result.id_map, null, 2));
    console.log("[workspace-import] checklist:");
    for (const item of result.checklist) {
        console.log(`  - ${item}`);
    }
}
if (require.main === module) {
    run()
        .then(async () => {
        await mongoose_1.default.connection.close();
        process.exit(0);
    })
        .catch(async (error) => {
        console.error("[workspace-import] Failed:", error);
        await mongoose_1.default.connection.close().finally(() => process.exit(1));
    });
}
