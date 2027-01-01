/**
 * A parsed representation of an OTP code URI.
 */
export interface Code {
    /** A unique id for the corresponding "auth entity" in our system. */
    id: string;
    /** The type of the code. */
    type: "totp" | "hotp" | "steam";
    /** The user's account or email for which this code is used. */
    account?: string;
    /** The name of the entity that issued this code. */
    issuer: string;
    /**
     * Length of the generated OTP.
     */
    length: number;
    /**
     * The time period (in seconds) for which a single OTP generated from this
     * code remains valid.
     */
    period: number;
    /** The (HMAC) algorithm used by the OTP generator. */
    algorithm: "sha1" | "sha256" | "sha512";
    /**
     * HOTP counter.
     * Only valid for HOTP codes.
     */
    counter?: number;
    /**
     * The secret that is used to drive the OTP generator.
     * Base32 encoded.
     */
    secret: string;
    /**
     * Optional metadata containing Ente specific metadata.
     */
    codeDisplay: CodeDisplay | undefined;
    /** The original string from which this code was generated. */
    uriString: string;
}

export interface CodeDisplay {
    /** True if this code is in the Trash. */
    trashed?: boolean;
    /** True if this code has been pinned by the user. */
    pinned?: boolean;
    /** User-provided note or description for this code. */
    note?: string;
    /** Tags for organizing codes. */
    tags?: string[];
    /** Fields owned by other Ente clients (icons, position, usage...). Must be written back unchanged. */
    [key: string]: unknown;
}

/**
 * Theme mode for the extension.
 */
export type ThemeMode = "light" | "dark" | "system";

/**
 * Auth codes and time offset from sync.
 */
export interface AuthCodesAndTimeOffset {
    codes: Code[];
    /** Approximate correction (milliseconds) for TOTP derivation. */
    timeOffset?: number;
}

/**
 * Extension settings stored in local storage.
 */
export interface ExtensionSettings {
    /** Show autofill icon on MFA fields. Default: true */
    showAutofillIcon: boolean;
    /** Automatically fill and submit when single match found. Default: true */
    autoFillSingleMatch: boolean;
    /** Sync interval in minutes. Default: 5 */
    syncInterval: number;
    /** Theme mode. Default: "system" */
    theme: ThemeMode;
    /** Require password when browser restarts. Default: false */
    lockOnBrowserClose: boolean;
    /** Custom server URL for self-hosted instances. Empty string means use Ente Cloud. */
    serverUrl: string;
    /** Custom accounts URL for passkey verification on self-hosted instances. Empty string means use the URL given by the server. */
    accountsUrl: string;
    /** Sort order for codes list. Default: "issuer" */
    sortOrder: "issuer" | "account" | "recent" | "mostUsed";
}

/**
 * Default extension settings.
 */
export const defaultSettings: ExtensionSettings = {
    showAutofillIcon: true,
    autoFillSingleMatch: true,
    syncInterval: 5,
    theme: "system",
    lockOnBrowserClose: false,
    serverUrl: "",
    accountsUrl: "",
    sortOrder: "issuer",
};

/**
 * Form data for creating/updating a code.
 */
export interface CodeFormData {
    issuer: string;
    account?: string;
    secret: string;
    type: "totp" | "hotp" | "steam";
    algorithm: "sha1" | "sha256" | "sha512";
    digits: number;
    period: number;
    counter?: number;
    codeDisplay?: CodeDisplay;
}

/**
 * Parsed QR code data.
 */
export interface ParsedQRCode {
    uri: string;
    issuer: string;
    account?: string;
    secret: string;
    type: "totp" | "hotp" | "steam";
    algorithm: "sha1" | "sha256" | "sha512";
    digits: number;
    period: number;
    counter?: number;
}

/**
 * Message types for communication between extension components.
 */
export type ExtensionMessage =
    | { type: "GET_CODES"; forceSync?: boolean }
    | { type: "GET_CODES_FOR_DOMAIN"; domain: string; path?: string }
    | { type: "CLAIM_AUTO_FILL"; codeId: string }
    | { type: "SYNC_CODES" }
    | { type: "LOGIN"; token: string; keyAttributes: KeyAttributes }
    | { type: "LOGIN_COMPLETE"; token: string; email: string; keyAttributes: KeyAttributes; masterKey: string }
    | { type: "OPEN_LOGIN_PAGE" }
    | { type: "LOGOUT" }
    | { type: "LOCK" }
    | { type: "UNLOCK"; password: string }
    | { type: "GET_AUTH_STATE" }
    | { type: "GET_SETTINGS" }
    | { type: "SET_SETTINGS"; settings: Partial<ExtensionSettings> }
    | { type: "FILL_CODE"; code: string; tabId: number }
    | { type: "GET_CUSTOM_MAPPINGS" }
    | { type: "ADD_CUSTOM_MAPPING"; mapping: Omit<CustomDomainMapping, "createdAt"> }
    | { type: "DELETE_CUSTOM_MAPPING"; domain: string }
    | { type: "IMPORT_CUSTOM_MAPPINGS"; mappings: Omit<CustomDomainMapping, "createdAt">[] }
    | { type: "RECORD_CODE_USAGE"; codeId: string }
    | { type: "GET_USAGE_STATS" }
    | { type: "CREATE_CODE"; code: CodeFormData }
    | { type: "UPDATE_CODE"; id: string; code: CodeFormData }
    | { type: "DELETE_CODE"; id: string }
    | { type: "SCAN_QR_FROM_PAGE" };

/**
 * Response types for extension messages.
 */
export type ExtensionResponse =
    | { success: true; data?: unknown }
    | { success: false; error: string };

/**
 * Authentication state.
 */
export interface AuthState {
    isLoggedIn: boolean;
    isUnlocked: boolean;
    email?: string;
}

/**
 * Key attributes for deriving the master key.
 */
export interface KeyAttributes {
    kekSalt: string;
    opsLimit: number;
    memLimit: number;
    encryptedKey: string;
    keyDecryptionNonce: string;
    publicKey: string;
    encryptedSecretKey: string;
    secretKeyDecryptionNonce: string;
}

/**
 * Encrypted box result.
 */
export interface EncryptedBox {
    encryptedData: string;
    nonce: string;
}

/**
 * Encrypted blob result.
 */
export interface EncryptedBlob {
    encryptedData: string;
    decryptionHeader: string;
}

/**
 * Authenticator entity key from remote.
 */
export interface AuthenticatorEntityKey {
    encryptedKey: string;
    header: string;
}

/**
 * Match result for domain matching.
 */
export interface DomainMatch {
    code: Code;
    confidence: number;
    /** The site is known to belong to this code's issuer. Only these may be filled without a user action. */
    trusted: boolean;
}

/**
 * Custom domain mapping created by the user.
 */
export interface CustomDomainMapping {
    /** The domain to match, e.g., "mycompany.okta.com" or "auth.company.com/realms/prod" */
    domain: string;
    /** The issuer name to match, e.g., "Okta - Work" (matches Code.issuer) */
    issuer: string;
    /** Timestamp when the mapping was created, for sorting */
    createdAt: number;
}

/**
 * Usage statistics for a single code.
 */
export interface CodeUsageEntry {
    /** Timestamp of the last time this code was used */
    lastUsed: number;
    /** Total number of times this code has been used */
    useCount: number;
}

/**
 * Usage statistics for all codes, keyed by code ID.
 * Stored in sync storage for cross-device synchronization.
 */
export type CodeUsageStats = Record<string, CodeUsageEntry>;

/**
 * MFA field detection result.
 */
export interface MFAFieldDetection {
    element: HTMLInputElement;
    confidence: number;
    type: "single" | "split";
    splitInputs?: HTMLInputElement[];
}

/**
 * SRP attributes returned by the server.
 */
export interface SRPAttributes {
    srpUserID: string;
    srpSalt: string;
    memLimit: number;
    opsLimit: number;
    kekSalt: string;
    isEmailMFAEnabled: boolean;
}

/**
 * Response from SRP verification.
 */
export interface SRPVerificationResponse {
    id: number;
    keyAttributes?: KeyAttributes;
    encryptedToken?: string;
    token?: string;
    srpM2: string;
    twoFactorSessionID?: string;
    passkeySessionID?: string;
    /** Accounts app holding this user's passkeys. Passkeys only work on the domain they were created on. */
    accountsUrl?: string;
    twoFactorSessionIDV2?: string;
}

/**
 * Response from email verification.
 */
export interface EmailVerificationResponse {
    id: number;
    keyAttributes?: KeyAttributes;
    encryptedToken?: string;
    token?: string;
    twoFactorSessionID?: string;
    passkeySessionID?: string;
    /** Accounts app holding this user's passkeys. Passkeys only work on the domain they were created on. */
    accountsUrl?: string;
    twoFactorSessionIDV2?: string;
}

/**
 * Response from two-factor authorization.
 */
export interface TwoFactorAuthorizationResponse {
    id: number;
    keyAttributes: KeyAttributes;
    encryptedToken: string;
}
