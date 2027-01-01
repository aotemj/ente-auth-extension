/**
 * Domain matching utilities for matching websites to stored auth codes.
 */
import type { Code, CustomDomainMapping, DomainMatch } from "./types";
import KNOWN_DOMAIN_MAPPINGS from "../data/domain-mappings.json";

/**
 * Runtime storage for custom domain mappings.
 * These are set by the background script from user preferences.
 */
let customMappings: CustomDomainMapping[] = [];

/**
 * Set custom domain mappings for use in matching.
 * Custom mappings take priority over built-in mappings.
 */
export const setCustomMappings = (mappings: CustomDomainMapping[]): void => {
    customMappings = mappings;
};

/**
 * Get the current custom mappings (for testing/debugging).
 */
export const getCustomMappings = (): CustomDomainMapping[] => {
    return customMappings;
};

/**
 * Get the built-in domain mappings (for display in settings).
 */
export const getBuiltInMappings = (): Record<string, string[]> => {
    return KNOWN_DOMAIN_MAPPINGS;
};

/**
 * Calculate Levenshtein distance between two strings.
 */
const levenshteinDistance = (a: string, b: string): number => {
    const matrix: number[][] = [];

    for (let i = 0; i <= b.length; i++) {
        matrix[i] = [i];
    }

    for (let j = 0; j <= a.length; j++) {
        matrix[0]![j] = j;
    }

    for (let i = 1; i <= b.length; i++) {
        for (let j = 1; j <= a.length; j++) {
            if (b.charAt(i - 1) === a.charAt(j - 1)) {
                matrix[i]![j] = matrix[i - 1]![j - 1]!;
            } else {
                matrix[i]![j] = Math.min(
                    matrix[i - 1]![j - 1]! + 1,
                    matrix[i]![j - 1]! + 1,
                    matrix[i - 1]![j]! + 1
                );
            }
        }
    }

    return matrix[b.length]![a.length]!;
};

/**
 * Calculate similarity between two strings (0-1).
 */
const similarity = (a: string, b: string): number => {
    const maxLen = Math.max(a.length, b.length);
    if (maxLen === 0) return 1;
    const distance = levenshteinDistance(a.toLowerCase(), b.toLowerCase());
    return 1 - distance / maxLen;
};

/**
 * Extract the base domain from a hostname.
 * e.g., "accounts.google.com" -> "google.com"
 */
export const getBaseDomain = (hostname: string): string => {
    const parts = hostname.split(".");
    // Country domains like "shop.co.uk" need three parts.
    const size = /\.(co|com|net|org|gov|edu|ac)\.[a-z]{2}$/.test(hostname) ? 3 : 2;
    return parts.slice(-size).join(".");
};

/**
 * Domains in the built-in list where anyone can publish a page. They may suggest
 * a code but must never receive one automatically.
 */
const USER_CONTENT_DOMAINS = ["github.io", "githubusercontent.com", "netlify.app", "herokucdn.com"];

/**
 * Normalize issuer name for comparison.
 */
const normalizeIssuer = (issuer: string): string => {
    return issuer
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "")
        .trim();
};

/**
 * Check if a hostname matches a domain (exact or subdomain).
 */
const domainMatches = (hostname: string, domain: string): boolean => {
    return hostname === domain || hostname.endsWith(`.${domain}`);
};

/**
 * Parse a custom mapping domain string into hostname and optional path prefix.
 * e.g., "auth.company.com/realms/prod" → { hostname: "auth.company.com", path: "/realms/prod" }
 * e.g., "company.com" → { hostname: "company.com", path: "/" }
 */
const parseMappingDomain = (mappingDomain: string): { hostname: string; path: string } => {
    const slashIndex = mappingDomain.indexOf("/");
    if (slashIndex === -1) {
        return { hostname: mappingDomain, path: "/" };
    }
    return {
        hostname: mappingDomain.slice(0, slashIndex),
        path: mappingDomain.slice(slashIndex),
    };
};

/**
 * Find the best matching custom mapping for a given hostname and path.
 * When multiple mappings match, the one with the longest (most specific) path wins.
 */
const findBestCustomMapping = (hostname: string, currentPath: string): CustomDomainMapping | undefined => {
    let bestMapping: CustomDomainMapping | undefined;
    let bestPathLength = -1;

    for (const mapping of customMappings) {
        const { hostname: mappingHost, path: mappingPath } = parseMappingDomain(mapping.domain.toLowerCase());

        // Check if hostname matches
        if (!domainMatches(hostname, mappingHost) && hostname !== mappingHost) {
            continue;
        }

        // Check if path matches (prefix match)
        if (mappingPath !== "/" && !currentPath.startsWith(mappingPath)) {
            continue;
        }

        // Prefer the most specific (longest) path match
        if (mappingPath.length > bestPathLength) {
            bestPathLength = mappingPath.length;
            bestMapping = mapping;
        }
    }

    return bestMapping;
};

/**
 * Match codes to a domain.
 *
 * @param codes The list of codes to search.
 * @param domain The domain to match against.
 * @param path Optional URL path for path-prefix based custom mapping matching.
 * @returns Sorted list of matches with confidence scores.
 */
export const matchCodesToDomain = (
    codes: Code[],
    domain: string,
    path?: string
): DomainMatch[] => {
    const hostname = domain.toLowerCase();
    const baseDomain = getBaseDomain(hostname);
    const currentPath = (path || "/").toLowerCase();
    const matches: DomainMatch[] = [];

    // Check if there's a custom mapping for this domain — if so, only return
    // codes that match the custom mapping. This prevents unrelated codes from
    // showing up alongside the explicitly configured one.
    //
    // Custom mappings support optional path prefixes. When a mapping domain
    // contains a "/" (e.g., "auth.company.com/realms/prod"), the path is
    // extracted and matched as a prefix against the current URL path.
    // When multiple mappings match, the one with the longest (most specific)
    // path wins.
    const activeCustomMapping = findBestCustomMapping(hostname, currentPath);

    for (const code of codes) {
        const issuer = code.issuer.toLowerCase();
        const normalizedIssuer = normalizeIssuer(code.issuer);
        let confidence = 0;
        // Name similarity alone is never trusted: "github.evil.com" looks like GitHub.
        let trusted = false;

        // 0. Check custom mappings FIRST (confidence: 0.99, just below exact match)
        if (activeCustomMapping) {
            const mappingIssuerNormalized = normalizeIssuer(activeCustomMapping.issuer);
            if (
                // Names without Latin letters all normalize to "", so they don't count as equal.
                (normalizedIssuer !== "" && normalizedIssuer === mappingIssuerNormalized) ||
                code.issuer.toLowerCase() === activeCustomMapping.issuer.toLowerCase() ||
                // Also match if code issuer contains the mapping issuer or vice versa
                // This handles cases like code issuer "FinPoints GitLab" matching mapping issuer "GitLab"
                // Only apply substring matching when the shorter string is at least 4 chars
                (mappingIssuerNormalized.length >= 4 && normalizedIssuer.includes(mappingIssuerNormalized)) ||
                (normalizedIssuer.length >= 4 && mappingIssuerNormalized.includes(normalizedIssuer))
            ) {
                confidence = 0.99;
                trusted = true;
            } else {
                // Custom mapping exists but this code doesn't match it — skip
                continue;
            }
        }

        // 1. Exact match (confidence: 1.0)
        if (confidence === 0 && (issuer === hostname || issuer === baseDomain)) {
            confidence = 1.0;
            trusted = true;
        }
        // 2. Check known mappings
        if (confidence === 0) {
            // First try exact match on normalized issuer
            let knownDomains = KNOWN_DOMAIN_MAPPINGS[normalizedIssuer as keyof typeof KNOWN_DOMAIN_MAPPINGS];

            // If no exact match, check if issuer contains any known key as a whole word
            // This handles cases like "AWS - Adam" or "Adam's AWS Account"
            // but avoids false matches like "paws" matching "aws"
            if (!knownDomains) {
                const lowerIssuer = code.issuer.toLowerCase();
                for (const [key, domains] of Object.entries(KNOWN_DOMAIN_MAPPINGS)) {
                    // Use word boundary regex to match the key as a whole word
                    const wordBoundaryRegex = new RegExp(`\\b${key}\\b`, "i");
                    if (wordBoundaryRegex.test(lowerIssuer)) {
                        knownDomains = domains;
                        break;
                    }
                }
            }

            if (knownDomains) {
                for (const knownDomain of knownDomains) {
                    if (domainMatches(hostname, knownDomain)) {
                        confidence = 0.95;
                        trusted = !USER_CONTENT_DOMAINS.includes(knownDomain);
                        break;
                    }
                }
            }
        }

        // 3. Subdomain/partial match (confidence: 0.8)
        // Only apply partial matching if issuer is at least 4 chars to avoid false positives
        if (confidence === 0 && normalizedIssuer.length >= 4) {
            const domainName = baseDomain.split(".")[0]!;

            // Check various partial match scenarios:
            // - hostname contains the issuer (e.g., "snowflakecomputing.com" contains "snowflake")
            // - issuer contains the domain name (e.g., issuer "GitHub Enterprise" contains "github")
            if (
                hostname.includes(normalizedIssuer) ||
                // Short names like "x" are contained in almost any issuer.
                (domainName.length >= 4 && normalizedIssuer.includes(domainName))
            ) {
                confidence = 0.8;
            }
        }

        // 4. Fuzzy match with Levenshtein (confidence based on similarity)
        if (confidence === 0) {
            const baseDomainName = baseDomain.split(".")[0]!;
            const sim = similarity(normalizedIssuer, baseDomainName);
            if (sim > 0.7) {
                confidence = sim * 0.7; // Scale to max 0.49
            }
        }

        if (confidence > 0) {
            // Boost pinned codes slightly within their tier
            const pinnedBoost = code.codeDisplay?.pinned ? 0.001 : 0;
            matches.push({ code, confidence: confidence + pinnedBoost, trusted });
        }
    }

    // Sort by confidence descending
    matches.sort((a, b) => b.confidence - a.confidence);

    return matches;
};

/**
 * The match that may be filled without a user action: the only one, on a site
 * known to belong to its issuer.
 */
export const getAutoFillMatch = (matches: DomainMatch[]): DomainMatch | undefined =>
    matches.length === 1 && matches[0]!.trusted ? matches[0] : undefined;

/**
 * Get the best matching code for a domain.
 */
export const getBestMatch = (
    codes: Code[],
    domain: string,
    path?: string
): DomainMatch | undefined => {
    const matches = matchCodesToDomain(codes, domain, path);
    return matches[0];
};

/**
 * Filter codes matching a search query.
 */
export const searchCodes = (codes: Code[], query: string): Code[] => {
    if (!query.trim()) return codes;

    const lowerQuery = query.toLowerCase().trim();

    return codes.filter((code) => {
        const issuerMatch = code.issuer.toLowerCase().includes(lowerQuery);
        const accountMatch = code.account?.toLowerCase().includes(lowerQuery);
        const noteMatch = code.codeDisplay?.note
            ?.toLowerCase()
            .includes(lowerQuery);

        return issuerMatch || accountMatch || noteMatch;
    });
};
