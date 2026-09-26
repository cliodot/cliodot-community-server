#!/usr/bin/env npx ts-node --transpile-only
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const argon2_1 = __importDefault(require("argon2"));
const mongoose_1 = require("mongoose");
const mongo_1 = __importDefault(require("../config/mongo"));
const memory_app_model_1 = __importDefault(require("../app/flowsync/memory-apps/memory-app.model"));
const memory_embedding_profile_model_1 = __importDefault(require("../app/flowsync/memory-apps/memory-embedding-profile.model"));
const memory_app_interface_1 = require("../app/flowsync/memory-apps/memory-app.interface");
const memory_ingest_service_1 = require("../app/flowsync/memory-apps/memory-ingest.service");
const TENANT_ID = process.env.MEMORY_SEED_TENANT_ID || "34416d05-bdae-45ae-8f4c-a6e3eea4e2ec";
const APP_SLUG = process.env.MEMORY_SEED_APP_SLUG || "customer-memory";
const CREATED_BY = "seed-script";
const GEMINI_MODEL = "gemini-embedding-001";
const GEMINI_DIMS = 768;
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
function buildExpandedKnowledge() {
    const cities = [
        "Lagos",
        "Abuja",
        "Port Harcourt",
        "Ibadan",
        "Kano",
        "Enugu",
        "Benin City",
        "Jos",
        "Abeokuta",
        "Calabar",
        "Warri",
        "Kaduna",
    ];
    const products = [
        "Premium",
        "Standard",
        "Starter",
        "Enterprise Fleet",
        "PayLater",
        "Wallet Top-up",
        "POS Lite",
        "Settlement Plus",
    ];
    const failureReasons = [
        "insufficient_funds",
        "card_expired",
        "bank_decline",
        "network_timeout",
        "fraud_suspected",
        "invalid_cvv",
        "do_not_honor",
        "lost_card",
    ];
    const firstNames = [
        "James",
        "Adaeze",
        "Chinedu",
        "Fatima",
        "Tunde",
        "Ngozi",
        "Ibrahim",
        "Blessing",
        "Kemi",
        "Seyi",
        "Amaka",
        "Yusuf",
        "Halima",
        "Emeka",
        "Zainab",
        "Olu",
    ];
    const lastNames = [
        "Okoro",
        "Nwosu",
        "Bello",
        "Yusuf",
        "Adebayo",
        "Eze",
        "Musa",
        "Okeke",
        "Adeyemi",
        "Danladi",
        "Okafor",
        "Balogun",
    ];
    const customers = [];
    const transactions = [];
    const tickets = [];
    const notes = [];
    const faqs = [];
    const playbooks = [];
    const productsBatch = [];
    const merchants = [];
    const articles = [];
    const refunds = [];
    const dunning = [];
    const transcripts = [];
    const settlements = [];
    for (let i = 1; i <= 120; i++) {
        const customerId = `CUS-${1000 + i}`;
        const name = `${firstNames[i % firstNames.length]} ${lastNames[i % lastNames.length]}`;
        const city = cities[i % cities.length];
        const status = i % 7 === 0 ? "at_risk" : i % 5 === 0 ? "churned" : "active";
        customers.push({
            id: customerId,
            type: "customer",
            title: `${name} (${customerId})`,
            tags: [status, city.toLowerCase().replace(/\s+/g, "-")],
            content: {
                customer_id: customerId,
                name: `${name} ${i}`,
                email: `user${i}@example.com`,
                phone: `+23480${String(10000000 + i).slice(0, 8)}`,
                city,
                segment: i % 4 === 0 ? "enterprise" : i % 3 === 0 ? "premium" : "standard",
                status,
                lifetime_value_ngn: 50000 + i * 1750,
                preferred_channel: i % 2 === 0 ? "bank_transfer" : "card",
                notes: status === "at_risk"
                    ? `${name} has payment failures and may stop paying until bank transfer is supported.`
                    : `${name} is a ${city} customer on the ${products[i % products.length]} plan.`,
            },
        });
        for (let t = 1; t <= 4; t++) {
            const txnId = `TXN-${customerId}-${t}`;
            const failed = t === 1 && (i % 4 === 0 || i === 22);
            transactions.push({
                id: txnId,
                type: "transaction",
                title: failed
                    ? `Failed charge for ${customerId}`
                    : `Charge ${t} for ${customerId}`,
                tags: [
                    failed ? "failed" : "success",
                    products[i % products.length].toLowerCase().replace(/\s+/g, "-"),
                ],
                content: {
                    customer_id: customerId,
                    amount: 1500 + i * 100 + t * 250,
                    currency: "NGN",
                    status: failed ? "failed" : "success",
                    reason: failed ? failureReasons[i % failureReasons.length] : null,
                    product: products[i % products.length],
                    channel: t % 2 === 0 ? "transfer" : "card",
                    occurred_at: new Date(Date.UTC(2026, 5 + (i % 3), (i % 27) + 1, 8 + t)).toISOString(),
                    description: failed
                        ? `Payment failed for ${name} due to ${failureReasons[i % failureReasons.length]}. Customer asked why billing keeps failing.`
                        : `Successful ${products[i % products.length]} payment for ${name} in ${city}.`,
                },
            });
        }
        if (i % 2 === 0) {
            tickets.push({
                id: `TKT-${2000 + i}`,
                type: "ticket",
                title: `Support for ${customerId}`,
                tags: ["support", status],
                content: {
                    ticket_id: `TKT-${2000 + i}`,
                    customer_id: customerId,
                    customer_name: `${name} ${i}`,
                    status: i % 3 === 0 ? "open" : "resolved",
                    priority: i % 5 === 0 ? "high" : "medium",
                    subject: i % 4 === 0
                        ? "Why did my payment fail and how do I stop retries?"
                        : i % 3 === 0
                            ? "Need refund for duplicate charge"
                            : "How do I update my billing method?",
                    body: i % 4 === 0
                        ? `${name} wants to know why payments failed and whether they can pause autopay. Mentions insufficient funds and expired card.`
                        : i % 3 === 0
                            ? `${name} was charged twice for ${products[i % products.length]} and wants a refund within policy.`
                            : `${name} in ${city} wants to switch from card to bank transfer for recurring billing.`,
                    opened_at: new Date(Date.UTC(2026, 6, (i % 28) + 1, 10)).toISOString(),
                },
            });
        }
        if (i % 3 === 0) {
            notes.push({
                id: `NOTE-${3000 + i}`,
                type: "note",
                title: `CSM note ${customerId}`,
                tags: ["csm"],
                content: {
                    customer_id: customerId,
                    author: i % 2 === 0 ? "amina.support" : "kola.finance",
                    body: status === "at_risk"
                        ? `CSM flagged ${name}: likely to stop paying after repeated declines. Offer bank transfer and goodwill pause.`
                        : `Checked in with ${name}. Interested in ${products[(i + 1) % products.length]} upgrade and annual discount.`,
                    created_at: new Date(Date.UTC(2026, 7, (i % 20) + 1, 12)).toISOString(),
                },
            });
        }
        if (i % 5 === 0) {
            refunds.push({
                id: `REF-${4000 + i}`,
                type: "refund",
                title: `Refund ${customerId}`,
                tags: ["refund", "finance"],
                content: {
                    refund_id: `REF-${4000 + i}`,
                    customer_id: customerId,
                    amount_ngn: 2000 + i * 50,
                    reason: i % 2 === 0
                        ? "duplicate_charge"
                        : "goodwill_after_payment_failure",
                    status: i % 3 === 0 ? "pending" : "completed",
                    notes: `Refund for ${name} related to ${products[i % products.length]} billing dispute in ${city}.`,
                },
            });
        }
        if (status === "at_risk" || i % 6 === 0) {
            dunning.push({
                id: `DUN-${5000 + i}`,
                type: "dunning_event",
                title: `Dunning ${customerId}`,
                tags: ["dunning", "autopay"],
                content: {
                    customer_id: customerId,
                    attempt: (i % 3) + 1,
                    channel: i % 2 === 0 ? "email" : "sms",
                    outcome: i % 4 === 0 ? "paused_autopay" : "retry_scheduled",
                    summary: `Dunning contact for ${name}: explained failed payment ${failureReasons[i % failureReasons.length]} and next retry window.`,
                },
            });
        }
        if (i % 8 === 0) {
            transcripts.push({
                id: `CALL-${6000 + i}`,
                type: "call_transcript",
                title: `Call with ${name}`,
                tags: ["call", "support"],
                content: {
                    customer_id: customerId,
                    agent: i % 2 === 0 ? "amina.support" : "tunde.success",
                    transcript: `Agent: Hi ${name}, I see recent payment issues. Customer: Yes, I stopped paying because the card kept failing with ${failureReasons[i % failureReasons.length]}. I prefer bank transfer. Agent: We can pause autopay and send a transfer account.`,
                    sentiment: status === "at_risk" ? "frustrated" : "neutral",
                    city,
                },
            });
        }
    }
    for (let i = 1; i <= 60; i++) {
        faqs.push({
            id: `FAQ-${i}`,
            type: "faq",
            title: `FAQ ${i}`,
            tags: ["faq", "knowledge"],
            content: {
                question: [
                    "How long is the refund window?",
                    "What happens after two failed autopay attempts?",
                    "Can I pay by bank transfer instead of card?",
                    "Why was my card charged twice?",
                    "How do I update an expired card?",
                    "What is insufficient_funds on a declined payment?",
                    "How do enterprise fleet invoices work?",
                    "Can I pause subscription without cancelling?",
                    "Why did James stop paying?",
                    "How are settlement timelines calculated?",
                    "What is do_not_honor from the bank?",
                    "How do chargebacks affect merchant payouts?",
                ][i % 12],
                answer: [
                    "Refunds are available within 30 calendar days for unused subscription time.",
                    "After two consecutive failures, autopay is disabled and the account may be marked at risk.",
                    "Bank transfer is supported for manual top-ups; card is required for autopay today.",
                    "Duplicate charges are reversed after finance confirmation, usually within 24 hours.",
                    "Update the card in Billing Settings, then retry the failed invoice.",
                    "insufficient_funds means the issuing bank declined because the account balance was too low.",
                    "Enterprise fleet invoices consolidate vehicle charges monthly and can be paid by transfer.",
                    "You can request a temporary pause from support; billing stops until you resume.",
                    "Customers like James often stop paying after repeated card declines and ask for bank transfer options.",
                    "Settlements are T+1 for card and T+0 for eligible wallet settlements depending on merchant tier.",
                    "do_not_honor is a generic issuer decline; ask the customer to contact their bank or switch channel.",
                    "Chargebacks freeze the disputed amount from the next settlement until the case closes.",
                ][i % 12],
                category: [
                    "billing",
                    "autopay",
                    "payments",
                    "refunds",
                    "cards",
                    "enterprise",
                    "settlements",
                    "chargebacks",
                ][i % 8],
            },
        });
    }
    for (let i = 1; i <= 30; i++) {
        playbooks.push({
            id: `PB-${i}`,
            type: "playbook",
            title: `Playbook ${i}`,
            tags: ["playbook", "ops"],
            content: {
                name: [
                    "Handle repeated payment failures",
                    "Recover at-risk premium customers",
                    "Process duplicate charge refunds",
                    "Migrate customer to bank transfer",
                    "Explain dunning schedule to customers",
                    "Investigate settlement delays",
                    "Respond to chargeback notices",
                ][i % 7],
                steps: [
                    "Verify latest transaction status and decline reason",
                    "Check customer segment and open support tickets",
                    "Offer policy-aligned options (retry, update card, pause, refund)",
                    "Log CSM note with next follow-up date",
                    "Confirm customer understands autopay rules",
                ],
                when_to_use: i % 2 === 0
                    ? "Use when a customer asks why they stopped getting charged or why James-like payment loops happen."
                    : "Use for refund, duplicate invoice, settlement, or billing-method change conversations.",
            },
        });
    }
    for (let i = 1; i <= 24; i++) {
        productsBatch.push({
            id: `PROD-${i}`,
            type: "product",
            title: products[i % products.length],
            tags: ["catalog"],
            content: {
                product_code: `PROD-${i}`,
                name: products[i % products.length],
                price_ngn: 1500 + i * 500,
                billing_period: i % 2 === 0 ? "monthly" : "annual",
                summary: `${products[i % products.length]} includes core payments, notifications, and ${i % 2 === 0 ? "priority support" : "standard support"}.`,
                features: [
                    "Payment collection",
                    "Failed payment retries",
                    "Support ticket history",
                    i % 2 === 0 ? "Dedicated CSM" : "Self-serve portal",
                ],
            },
        });
    }
    for (let i = 1; i <= 40; i++) {
        merchants.push({
            id: `MER-${i}`,
            type: "merchant",
            title: `Merchant ${i}`,
            tags: [
                "merchant",
                cities[i % cities.length].toLowerCase().replace(/\s+/g, "-"),
            ],
            content: {
                merchant_id: `MER-${i}`,
                name: `${cities[i % cities.length]} Retail ${i}`,
                city: cities[i % cities.length],
                category: [
                    "grocery",
                    "fuel",
                    "pharmacy",
                    "electronics",
                    "fashion",
                    "hospitality",
                ][i % 6],
                settlement_cycle: i % 2 === 0 ? "T+1" : "T+2",
                notes: `Local merchant knowledge for ${cities[i % cities.length]} operations, payouts, and chargeback handling.`,
            },
        });
        settlements.push({
            id: `SET-${7000 + i}`,
            type: "settlement",
            title: `Settlement MER-${i}`,
            tags: ["settlement"],
            content: {
                merchant_id: `MER-${i}`,
                amount_ngn: 250000 + i * 12500,
                cycle: i % 2 === 0 ? "T+1" : "T+2",
                status: i % 5 === 0 ? "delayed" : "paid",
                notes: i % 5 === 0
                    ? `Settlement delayed for MER-${i} pending chargeback review in ${cities[i % cities.length]}.`
                    : `Settlement paid to MER-${i} for ${cities[i % cities.length]} retail volume.`,
            },
        });
    }
    for (let i = 1; i <= 40; i++) {
        articles.push({
            id: `KB-${i}`,
            type: "knowledge_article",
            title: `Knowledge article ${i}`,
            tags: ["kb", "internal"],
            content: {
                title: [
                    "Understanding card decline codes",
                    "Bank transfer fallback for recurring billing",
                    "How dunning pauses autopay",
                    "Enterprise fleet billing overview",
                    "Refund SLA and finance checklist",
                    "Chargeback evidence pack",
                    "Customer at-risk scoring signals",
                    "Settlement exceptions playbook",
                ][i % 8],
                body: [
                    "Decline codes such as insufficient_funds, do_not_honor, and card_expired should be explained in plain language. Offer update-card and bank-transfer alternatives before marking churn risk.",
                    "When customers refuse card retries, collect a named transfer account, pause autopay, and schedule a CSM follow-up within 48 hours.",
                    "After two consecutive autopay failures, disable retries, notify the customer, and open a high-priority ticket if LTV is premium or enterprise.",
                    "Fleet invoices group vehicle wallets monthly. Finance can accept transfer settlement while keeping driver-level usage memory intact.",
                    "Refunds for duplicates require matching transaction ids, merchant confirmation, and completion within one business day once approved.",
                    "Chargeback packets need authorization logs, delivery proof, and customer communication excerpts from support tickets and call transcripts.",
                    "At-risk signals include repeated declines, open billing tickets, negative call sentiment, and requests to stop paying until transfer is available.",
                    "Delayed settlements usually stem from open chargebacks or KYC holds. Share ETA and affected amount with the merchant ops contact.",
                ][i % 8],
                audience: i % 2 === 0 ? "support" : "finance",
            },
        });
    }
    return [
        { collection: "customers", items: customers },
        { collection: "transactions", items: transactions },
        { collection: "support-tickets", items: tickets },
        { collection: "notes", items: notes },
        { collection: "faqs", items: faqs },
        { collection: "playbooks", items: playbooks },
        { collection: "products", items: productsBatch },
        { collection: "merchants", items: merchants },
        { collection: "knowledge-articles", items: articles },
        { collection: "refunds", items: refunds },
        { collection: "dunning-events", items: dunning },
        { collection: "call-transcripts", items: transcripts },
        { collection: "settlements", items: settlements },
    ];
}
async function ensureGeminiProfile(tenantId) {
    const existing = await memory_embedding_profile_model_1.default.findOne({
        tenant_id: tenantId,
        provider: memory_app_interface_1.MemoryEmbeddingProvider.Gemini,
    }).lean();
    if (existing) {
        await memory_embedding_profile_model_1.default.updateOne({ _id: existing._id }, {
            $set: {
                name: "Gemini Embeddings",
                model: GEMINI_MODEL,
                dimensions: GEMINI_DIMS,
                status: memory_app_interface_1.MemoryResourceStatus.Active,
            },
        });
        return existing._id;
    }
    const id = `mem_embed_${new mongoose_1.Types.ObjectId().toHexString()}`;
    await memory_embedding_profile_model_1.default.create({
        _id: id,
        tenant_id: tenantId,
        name: "Gemini Embeddings",
        provider: memory_app_interface_1.MemoryEmbeddingProvider.Gemini,
        model: GEMINI_MODEL,
        dimensions: GEMINI_DIMS,
        status: memory_app_interface_1.MemoryResourceStatus.Active,
        created_by: CREATED_BY,
    });
    return id;
}
async function ensureMemoryApp(tenantId, embeddingProfileId) {
    const existing = await memory_app_model_1.default.findOne({
        tenant_id: tenantId,
        slug: APP_SLUG,
    }).lean();
    if (existing) {
        await memory_app_model_1.default.updateOne({ _id: existing._id }, {
            $set: {
                embedding_profile_id: embeddingProfileId,
                status: memory_app_interface_1.MemoryAppStatus.Active,
            },
        });
        const appSecret = crypto_1.default.randomBytes(32).toString("hex");
        const appApiKey = `mak_${crypto_1.default.randomBytes(24).toString("hex")}`;
        await memory_app_model_1.default.updateOne({ _id: existing._id }, {
            $set: {
                app_secret_hash: await argon2_1.default.hash(appSecret),
                app_api_key_hash: await argon2_1.default.hash(appApiKey),
            },
        });
        return {
            appId: existing._id,
            appApiKey,
            appSecret,
            created: false,
            rotated: true,
        };
    }
    const appSecret = crypto_1.default.randomBytes(32).toString("hex");
    const appApiKey = `mak_${crypto_1.default.randomBytes(24).toString("hex")}`;
    const appId = `mem_app_${new mongoose_1.Types.ObjectId().toHexString()}`;
    await memory_app_model_1.default.create({
        _id: appId,
        tenant_id: tenantId,
        name: "Customer Memory",
        slug: APP_SLUG,
        description: "Seeded knowledge base for customer, billing, and support recall tests",
        status: memory_app_interface_1.MemoryAppStatus.Active,
        embedding_profile_id: embeddingProfileId,
        app_secret_hash: await argon2_1.default.hash(appSecret),
        app_api_key_hash: await argon2_1.default.hash(appApiKey),
        created_by: CREATED_BY,
    });
    return { appId, appApiKey, appSecret, created: true, rotated: false };
}
async function storeWithRetry(tenantId, appId, collection, item, attempts = 4) {
    let lastError;
    for (let attempt = 1; attempt <= attempts; attempt++) {
        try {
            await memory_ingest_service_1.MemoryIngestService.store({
                tenant_id: tenantId,
                memory_app_id: appId,
                collection,
                id: item.id,
                type: item.type,
                title: item.title,
                tags: item.tags,
                metadata: item.metadata,
                content: item.content,
                created_by: CREATED_BY,
                async: false,
            });
            return;
        }
        catch (err) {
            lastError = err;
            await sleep(250 * attempt);
        }
    }
    throw lastError;
}
async function storeBatches(tenantId, appId, batches) {
    let stored = 0;
    let failed = 0;
    for (const batch of batches) {
        console.log(`Seeding collection=${batch.collection} items=${batch.items.length}`);
        for (const item of batch.items) {
            try {
                await storeWithRetry(tenantId, appId, batch.collection, item);
                stored += 1;
                if (stored % 25 === 0) {
                    console.log(`  stored ${stored}...`);
                }
                await sleep(80);
            }
            catch (err) {
                failed += 1;
                console.error(`  failed ${batch.collection}/${item.id}: ${err?.message || err}`);
                await sleep(300);
            }
        }
    }
    return { stored, failed };
}
async function main() {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY is required");
    }
    await (0, mongo_1.default)();
    const fixturePath = path_1.default.join(__dirname, "../app/flowsync/memory-apps/fixtures/memory-sample-dataset.json");
    const fixture = JSON.parse(fs_1.default.readFileSync(fixturePath, "utf8"));
    const expanded = buildExpandedKnowledge();
    const byCollection = new Map();
    for (const batch of [...fixture.batches, ...expanded]) {
        const collection = batch.collection.replace(/_/g, "-");
        const current = byCollection.get(collection) || [];
        const seen = new Set(current.map((i) => i.id));
        for (const item of batch.items) {
            if (item.id && seen.has(item.id))
                continue;
            if (item.id)
                seen.add(item.id);
            current.push(item);
        }
        byCollection.set(collection, current);
    }
    const batches = [...byCollection.entries()].map(([collection, items]) => ({ collection, items }));
    const totalItems = batches.reduce((n, b) => n + b.items.length, 0);
    console.log(`Tenant ${TENANT_ID}`);
    console.log(`Collections ${batches.length}, items ${totalItems}`);
    const profileId = await ensureGeminiProfile(TENANT_ID);
    console.log(`Embedding profile ${profileId} (gemini / ${GEMINI_MODEL} / ${GEMINI_DIMS})`);
    const app = await ensureMemoryApp(TENANT_ID, profileId);
    console.log(`Memory app ${app.appId} slug=${APP_SLUG} created=${app.created}`);
    console.log(`app_api_key=${app.appApiKey}`);
    console.log(`app_secret=${app.appSecret}`);
    const result = await storeBatches(TENANT_ID, app.appId, batches);
    console.log(`Done. stored=${result.stored} failed=${result.failed}`);
    console.log(`Try portal recall: POST /api-core/cliodot/memory-apps/apps/${app.appId}/recall/search`);
    console.log(`Try query: "Why did James stop paying?" or "failed payment insufficient funds"`);
    process.exit(result.failed > 0 ? 1 : 0);
}
main().catch((err) => {
    console.error(err);
    process.exit(1);
});
