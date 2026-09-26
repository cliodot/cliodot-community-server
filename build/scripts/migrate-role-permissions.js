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
const permission_model_1 = __importDefault(require("../app/flowsync/permissions/permission.model"));
dotenv.config();
async function migrate() {
    try {
        if (!process.env.MONGODB_URI) {
            throw new Error("MONGODB_URI environment variable is required");
        }
        console.log("Connecting to MongoDB...");
        await mongoose_1.default.connect(process.env.MONGODB_URI);
        console.log("Connected.");
        console.log("Fetching all roles...");
        const roles = await role_model_1.default.find({});
        console.log(`Found ${roles.length} roles.`);
        console.log("Fetching legacy permissions...");
        const permissions = await permission_model_1.default.find({}).lean();
        console.log(`Found ${permissions.length} permissions.`);
        const permissionMap = new Map(); // ID -> Slug
        for (const p of permissions) {
            if (p._id && p.slug) {
                permissionMap.set(p._id.toString(), p.slug);
            }
        }
        console.log(`Mapped ${permissionMap.size} permission IDs to slugs.`);
        let updatedCount = 0;
        let skippedRoles = 0;
        for (const role of roles) {
            let changed = false;
            if (!role.permissions) {
                skippedRoles++;
                continue;
            }
            for (const permRef of role.permissions) {
                const pid = permRef.permission_id;
                // Check if it looks like an ObjectId (24 hex chars)
                if (typeof pid === 'string' && /^[0-9a-fA-F]{24}$/.test(pid)) {
                    const slug = permissionMap.get(pid);
                    if (slug) {
                        permRef.permission_id = slug; // Update to slug
                        changed = true;
                    }
                    else {
                        // It might be already migrated or invalid ID. 
                        // Or maybe permission deleted.
                        // Warn but keep.
                        // console.warn(`Role ${role._id}: Permission ID ${pid} not found in map.`);
                    }
                }
                else {
                    // Already a slug or other format
                }
            }
            if (changed) {
                role.markModified('permissions');
                await role.save();
                updatedCount++;
            }
        }
        console.log(`Updated permissions for ${updatedCount} roles.`);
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
