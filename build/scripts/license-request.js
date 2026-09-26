"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const readline_1 = __importDefault(require("readline"));
const mongo_1 = __importDefault(require("../config/mongo"));
const license_service_1 = require("../app/enterprise/license/license.service");
const activation_key_util_1 = require("../app/enterprise/license/activation-key.util");
const env_1 = require("../config/env");
function parseArgs(argv) {
    let type = "developer";
    let help = false;
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "--help" || arg === "-h") {
            help = true;
            continue;
        }
        if (arg === "--type" || arg === "-t") {
            type = String(argv[i + 1] || "").trim() || type;
            i += 1;
            continue;
        }
        if (arg.startsWith("--type=")) {
            type = arg.slice("--type=".length).trim() || type;
        }
    }
    const normalized = type.toLowerCase();
    if (normalized === "dev")
        type = "developer";
    else
        type = normalized;
    return { type, help };
}
function printHelp() {
    console.log(`
Usage: npm run license:request -- [--type <type>]

Options:
  --type, -t    License type to request (default: developer)
                Aliases: dev -> developer
                Auto-approved: developer, trial
                Pending review: starter, pro, enterprise, ...

Examples:
  npm run license:request
  npm run license:request -- --type=dev
  npm run license:request -- --type trial
`);
}
function createRl() {
    return readline_1.default.createInterface({
        input: process.stdin,
        output: process.stdout,
    });
}
function question(rl, query, fallback = "") {
    const hint = fallback ? ` [${fallback}]` : "";
    return new Promise((resolve) => {
        rl.question(`${query}${hint}: `, (answer) => {
            const value = answer.trim();
            resolve(value || fallback);
        });
    });
}
async function requireValue(rl, label, opts) {
    while (true) {
        const value = await question(rl, label, opts?.fallback || "");
        if (!value) {
            console.log(`${label} is required.`);
            continue;
        }
        if (opts?.validate) {
            const error = opts.validate(value);
            if (error) {
                console.log(error);
                continue;
            }
        }
        return value;
    }
}
function isUrl(value) {
    try {
        new URL(value);
        return null;
    }
    catch {
        return "Invalid URL format.";
    }
}
function isEmail(value) {
    return value.includes("@") ? null : "Invalid email format.";
}
function printRequestSummary(label, request, instanceId) {
    console.log(label);
    if (instanceId)
        console.log(`  instance_id: ${instanceId}`);
    if (request.instance_id && request.instance_id !== instanceId) {
        console.log(`  prior instance: ${request.instance_id}`);
    }
    if (request.status)
        console.log(`  status:      ${request.status}`);
    if (request.type)
        console.log(`  type:        ${request.type}`);
    console.log(`  company:     ${request.company_name}`);
    console.log(`  email:       ${request.customer_email}`);
    console.log(`  contact:     ${request.contact} <${request.contact_email}>`);
    console.log(`  website:     ${request.website}`);
    if (request.app_url)
        console.log(`  app_url:     ${request.app_url}`);
}
function toPayload(request) {
    return {
        customer_id: request.customer_id,
        customer_email: request.customer_email,
        company_name: request.company_name,
        app_url: request.app_url,
        logo: request.logo,
        website: request.website,
        contact: request.contact,
        contact_email: request.contact_email,
        contact_phone: request.contact_phone,
        contact_address: request.contact_address,
        type: request.type,
    };
}
async function collectNewRequest(rl, defaults) {
    const customerId = defaults?.customer_id ||
        `CUST-${Math.random().toString(36).toUpperCase().slice(2, 10)}`;
    console.log(`Customer ID: ${customerId}`);
    const customer_email = await requireValue(rl, "Customer Email", {
        fallback: defaults?.customer_email,
        validate: isEmail,
    });
    const company_name = await requireValue(rl, "Company Name", {
        fallback: defaults?.company_name,
    });
    const app_url = await requireValue(rl, "App URL", {
        fallback: defaults?.app_url || env_1.APP_URL || undefined,
        validate: isUrl,
    });
    const logo = await requireValue(rl, "Logo URL", {
        fallback: defaults?.logo,
        validate: isUrl,
    });
    const website = await requireValue(rl, "Website URL", {
        fallback: defaults?.website,
        validate: isUrl,
    });
    const contact = await requireValue(rl, "Contact Name", {
        fallback: defaults?.contact,
    });
    const contact_email = await requireValue(rl, "Contact Email", {
        fallback: defaults?.contact_email || customer_email,
        validate: isEmail,
    });
    const contact_phone = await requireValue(rl, "Contact Phone", {
        fallback: defaults?.contact_phone,
    });
    const contact_address = await requireValue(rl, "Contact Address", {
        fallback: defaults?.contact_address,
    });
    return {
        customer_id: customerId,
        customer_email,
        company_name,
        app_url,
        logo,
        website,
        contact,
        contact_email,
        contact_phone,
        contact_address,
    };
}
async function main() {
    const { type, help } = parseArgs(process.argv.slice(2));
    if (help) {
        printHelp();
        process.exit(0);
    }
    console.log("\n==================================================");
    console.log("Cliodot license request");
    console.log("==================================================\n");
    console.log(`Requested type: ${type}`);
    if (type === "developer" || type === "trial") {
        console.log("Auto-approve: yes (license returned + activated on success)\n");
    }
    else {
        console.log("Auto-approve: no (pending review)\n");
    }
    await (0, mongo_1.default)();
    const licenseManager = license_service_1.LicenseManager.getInstance();
    const instanceId = await (0, activation_key_util_1.getInstanceFingerprint)();
    const existingForInstance = await licenseManager.getExistingLicenseRequest();
    const latestAny = existingForInstance
        ? null
        : await licenseManager.getLatestLicenseRequest();
    const rl = createRl();
    try {
        let payload = { type };
        let resent = false;
        if (existingForInstance) {
            resent = true;
            printRequestSummary("Found an existing license request for this instance.", existingForInstance, instanceId);
            const answer = (await question(rl, "Resend this same request? (Y/n)", "Y")).toLowerCase();
            if (answer === "n" || answer === "no") {
                console.log("\nCollecting new details...\n");
                payload = {
                    ...(await collectNewRequest(rl, toPayload(existingForInstance))),
                    type,
                };
                console.log("\nSubmitting license request with updated details...");
            }
            else {
                payload = { ...toPayload(existingForInstance), type };
                console.log("\nResending stored license request...");
            }
        }
        else if (latestAny) {
            printRequestSummary("Found a previous license request in the database.", latestAny, instanceId);
            const answer = (await question(rl, "Reuse this information for the current instance? (Y/n)", "Y")).toLowerCase();
            if (answer === "n" || answer === "no") {
                console.log("\nCollecting new details...\n");
                payload = { ...(await collectNewRequest(rl, toPayload(latestAny))), type };
            }
            else {
                payload = { ...toPayload(latestAny), type };
                console.log("\nSubmitting license request with previous details...");
            }
        }
        else {
            console.log(`Instance ID: ${instanceId}`);
            console.log("No prior request found in the database. Collecting details...\n");
            payload = { ...(await collectNewRequest(rl)), type };
            console.log("\nSubmitting license request...");
        }
        const result = await licenseManager.requestLicense(payload);
        const { request, auto_approved, activation, license_id } = result;
        console.log(`\n✅ License request ${resent ? "resent" : "submitted"} successfully.`);
        console.log(`  type:    ${result.type || type}`);
        console.log(`  status:  ${request.status}`);
        console.log(`  company: ${request.company_name}`);
        console.log(`  email:   ${request.customer_email}`);
        if (auto_approved) {
            console.log(`  license: ${license_id}`);
            if (activation?.success) {
                console.log(`\n✅ License activated (${activation.license?.type || result.type}).`);
                if (activation.license?.expires_at) {
                    console.log(`  expires: ${activation.license.expires_at}`);
                }
                console.log("");
                process.exitCode = 10;
            }
            else {
                console.log(`\n⚠️  License was auto-issued but activation failed: ${activation?.error || "unknown error"}`);
                console.log("You can activate manually with the activation key returned by the license server.");
                console.log("");
                process.exitCode = 1;
            }
        }
        else {
            console.log("\nRequest sent and pending review. We will contact you shortly.\n");
            process.exitCode = 0;
        }
    }
    finally {
        rl.close();
    }
}
main()
    .then(() => process.exit(typeof process.exitCode === "number" ? process.exitCode : 0))
    .catch((error) => {
    const raw = error?.response?.data?.error ||
        error?.response?.data ||
        error?.code ||
        error?.message ||
        error;
    const detail = String(typeof raw === "string" ? raw : JSON.stringify(raw)).replace(/https?:\/\/[^\s)"']+/gi, "[hidden]");
    console.error("\n❌ Failed to submit license request:", detail);
    console.error("  Contact Cliodot support: cliodot@cliodot.com");
    process.exit(1);
});
