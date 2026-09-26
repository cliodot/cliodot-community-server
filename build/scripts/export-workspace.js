"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const mongoose_1 = __importDefault(require("mongoose"));
const mongo_1 = __importDefault(require("../config/mongo"));
const workspace_bundle_export_service_1 = require("../app/flowsync/workspace-bundle/workspace-bundle.export.service");
function parseArgs(argv) {
    const parsed = { help: false };
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === "--help" || arg === "-h") {
            parsed.help = true;
            continue;
        }
        const match = arg.match(/^--(project|tenant|out)=(.*)$/);
        if (match) {
            parsed[match[1]] = match[2];
            continue;
        }
        if (arg === "--project" || arg === "--tenant" || arg === "--out") {
            parsed[arg.slice(2)] = argv[i + 1];
            i += 1;
        }
    }
    return parsed;
}
function printHelp() {
    console.log(`
Usage: npm run export:workspace -- --project <projectId> --tenant <tenantId> [--out bundle.json]

Exports one project as a portable cliodot.workspace v1 bundle.
Secrets, hashes, and live credentials are stripped.

Examples:
  npm run export:workspace -- --project 665f... --tenant ten_... --out ./workspace.json
`);
}
async function run() {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
        printHelp();
        process.exit(0);
    }
    if (!args.project || !args.tenant) {
        printHelp();
        throw new Error("--project and --tenant are required");
    }
    await (0, mongo_1.default)();
    const bundle = await workspace_bundle_export_service_1.WorkspaceExportService.exportWorkspace({
        tenantId: args.tenant,
        projectId: args.project,
    });
    const json = `${JSON.stringify(bundle, null, 2)}\n`;
    if (args.out) {
        const dest = path_1.default.resolve(args.out);
        fs_1.default.mkdirSync(path_1.default.dirname(dest), { recursive: true });
        fs_1.default.writeFileSync(dest, json);
        console.log(`[workspace-export] Wrote ${dest}`);
    }
    else {
        process.stdout.write(json);
    }
    console.log(`[workspace-export] project=${bundle.project.name} connectors=${bundle.connectors.length} installations=${bundle.installations.length} workflows=${bundle.workflows.length} transformers=${bundle.transformers.length} gateways=${bundle.gateways.length}`);
}
if (require.main === module) {
    run()
        .then(async () => {
        await mongoose_1.default.connection.close();
        process.exit(0);
    })
        .catch(async (error) => {
        console.error("[workspace-export] Failed:", error);
        await mongoose_1.default.connection.close().finally(() => process.exit(1));
    });
}
