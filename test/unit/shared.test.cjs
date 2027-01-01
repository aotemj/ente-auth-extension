const test = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load.cjs");

const { matchCodesToDomain, getAutoFillMatch, setCustomMappings } = load("domain-matcher");
const { codeFromURIString, codeToURIString } = load("code");
const { generateOTPs } = load("otp");
const { generateKey, encryptBox } = load("crypto");
const { getAuthCodes } = load("api");

const code = (issuer) => ({ id: issuer, issuer, type: "totp" });
const autoFilled = (issuers, host) =>
    getAutoFillMatch(matchCodesToDomain(issuers.map(code), host, "/"))?.code.issuer;
const listed = (issuers, host) => matchCodesToDomain(issuers.map(code), host, "/").map((m) => m.code.issuer);

test.afterEach(() => setCustomMappings([]));

test("auto-fills on sites that belong to the issuer", () => {
    assert.equal(autoFilled(["GitHub"], "github.com"), "GitHub");
    assert.equal(autoFilled(["Google"], "accounts.google.com"), "Google");
    assert.equal(autoFilled(["AWS - Adam"], "signin.aws.amazon.com"), "AWS - Adam");
    assert.equal(autoFilled(["example.co.uk"], "login.example.co.uk"), "example.co.uk");
});

test("never auto-fills on lookalike or user-published sites", () => {
    for (const host of [
        "github.evil-test.com", "github-login.evil-test.com", "evilgithub.com", "github.com.evil-test.com",
        "githup.com", "evil.github.io", "github.netlify.app",
    ]) {
        assert.equal(autoFilled(["GitHub"], host), undefined, host);
    }
    assert.equal(autoFilled(["Netlify"], "evil.netlify.app"), undefined);
});

test("still lists similar names so the user can pick", () => {
    assert.deepEqual(listed(["GitHub"], "github.mycompany.com"), ["GitHub"]);
    assert.deepEqual(listed(["Acme Corp"], "acme.com"), ["Acme Corp"]);
});

test("short and country domains don't match unrelated issuers", () => {
    assert.deepEqual(listed(["Dropbox", "Netflix"], "x.com"), []);
    assert.deepEqual(listed(["Coinbase", "Telecom"], "shop.co.uk"), []);
    assert.deepEqual(listed(["Telecom"], "bank.com.cn"), []);
});

test("custom mappings are trusted, and non-Latin names don't match each other", () => {
    setCustomMappings([{ domain: "git.internal.test", issuer: "\u963f\u91cc\u4e91", createdAt: 1 }]);
    assert.equal(autoFilled(["\u963f\u91cc\u4e91", "\u817e\u8baf\u4e91"], "git.internal.test"), "\u963f\u91cc\u4e91");
});

test("editing keeps account case and fields from other Ente apps", () => {
    const display = {
        pinned: false, note: "n", tags: ["a"], iconID: "gh", iconSrc: "simpleIcon", position: 3, tapCount: 9, lastUsedAt: 1,
    };
    const uri = "otpauth://totp/GitHub:First.Last@Example.com?secret=JBSWY3DPEHPK3PXP&issuer=GitHub&algorithm=Algorithm.sha256"
        + `&codeDisplay=${encodeURIComponent(JSON.stringify(display))}`;
    const before = codeFromURIString("1", uri);
    const after = codeFromURIString("1", codeToURIString({ ...before, digits: before.length }));
    assert.equal(after.account, "First.Last@Example.com");
    assert.equal(after.algorithm, "sha256");
    assert.deepEqual({ ...after.codeDisplay }, display);
});

test("codes are right when the local clock is off", async (t) => {
    const realNow = Date.now;
    const realFetch = globalThis.fetch;
    t.after(() => { Date.now = realNow; globalThis.fetch = realFetch; });

    const serverTime = 1798800015000;
    const masterKey = await generateKey();
    const box = await encryptBox(await generateKey(), masterKey);
    globalThis.fetch = async (url) => new Response(JSON.stringify(
        String(url).includes("/key")
            ? { encryptedKey: box.encryptedData, header: box.nonce }
            : { diff: [], timestamp: serverTime * 1000 }
    ));
    const totp = codeFromURIString("1", "otpauth://totp/A:b?secret=JBSWY3DPEHPK3PXP&issuer=A");
    Date.now = () => serverTime;
    const expected = generateOTPs(totp, 0)[0];

    for (const skew of [0, 60_000, -60_000, 3_600_000]) {
        Date.now = () => serverTime + skew;
        const { timeOffset } = await getAuthCodes("token", masterKey);
        assert.equal(generateOTPs(totp, timeOffset)[0], expected, `skew ${skew}`);
    }
});
