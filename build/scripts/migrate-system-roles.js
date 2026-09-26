"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importDefault(require("mongoose"));
const dotenv = __importStar(require("dotenv"));
const role_model_1 = __importDefault(require("../app/flowsync/roles/role.model"));
const role_model_2 = __importDefault(require("../app/flowsync/roles/role.model"));
dotenv.config();
async function migrate() {
    try {
        const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
        if (!uri) {
            throw new Error("MONGODB_URI environment variable is required");
        }
        console.log("Connecting to MongoDB...");
        await mongoose_1.default.connect(uri);
        console.log(`Connected to database: ${mongoose_1.default.connection.name} at host: ${mongoose_1.default.connection.host}`);
        console.log(`Using RoleModel collection: ${role_model_1.default.collection.name}`);
        console.log("Ensuring system roles...");
        // const roles = await RoleService.ensureSystemRoles({ overwrite: true });
        const roles = await role_model_2.default.find({ _id: 'system:developer' });
        console.log("ROLES HERE", roles);
        console.log(`System roles ensured: ${roles.length} roles created/updated.`);
        if (roles.length > 0) {
            console.log("Created Roles Sample:");
            roles.forEach(r => console.log(` - ${r.name} (${r.slug}) [ID: ${r._id}] [Tenant: ${r.tenant_id}]`));
        }
        else {
            console.warn("No roles were returned from ensureSystemRoles.");
        }
        // Explicit verification query
        const count = await role_model_1.default.countDocuments({ tenant_id: 'system' });
        console.log(`\nDouble Check: Database contains ${count} roles with tenant_id='system'.`);
        await mongoose_1.default.disconnect();
        console.log("Disconnected.");
        process.exit(0);
    }
    catch (error) {
        console.error("Migration failed:", error);
        process.exit(1);
    }
}
migrate();
