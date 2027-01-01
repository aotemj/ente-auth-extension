# Changelog

## v0.5.7

### Security
- **Codes are only auto-filled on sites that belong to the issuer** — Previously a similar name was enough, so a page on github.evil.com received your GitHub code. Now the site must be in the built-in list, match the issuer's domain, or be in your custom mappings. Other sites open the list, where you can pick a code and remember the site

### Bug Fixes
- **Fixed wrong codes when the computer clock is off** — The time correction was applied in the wrong direction and doubled the error
- **Fixed editing or pinning a code losing data** — Icons, position, usage data and the account's upper/lower case set in other Ente apps are now kept
- **Fixed double submission on sites that send the code from script** — Also waits longer for the site to submit by itself
- **Fixed cooldown on hand-picked codes** — The code you actually picked is the one that won't be auto-filled again

## v0.5.6

### Bug Fixes
- **Fixed passkey login opening the wrong domain** — Ente moved its accounts app from accounts.ente.io to accounts.ente.com, but the extension always opened the old one, where newer passkeys can't be used. It now opens the URL the server returns for your account

## v0.5.5

### Bug Fixes
- **Fixed repeated 2FA attempts locking accounts** — A code is auto-filled once, then not again for 10 minutes, across reloads, redirects and tabs. After that the list opens and you choose whether to try again
- **Fixed double submission** — No longer submits again when the site already submitted the code by itself, and no longer forces a submit while the button is disabled
- **Fixed codes expiring mid-submit** — Auto-fill waits for the next code when the current one has 2 seconds or less left

## v0.5.0

### New Features
- **Usage-based sorting** — Sort codes by "Most used" (use count) or "Recently used" (last used time), with usage statistics synced across devices via browser sync storage
- **Usage count display** — Each code card shows how many times it's been used (×N indicator)
- **Custom mapping import/export** — Export all custom domain mappings as JSON, import from file with merge support
- **"Most used" sort option** — New sort option in the popup dropdown menu

### Bug Fixes
- **Fixed "Recently used" sort** — Previously sorted by code ID (meaningless), now correctly sorts by actual last-used timestamp

### Branding
- Renamed to AuthVault with Emerald Green theme
- New Digital Lock icon
- Published to Edge Add-ons Store

## v0.4.1

- Initial fork with custom domain mappings
- Path-prefix matching for custom mappings
- Sync custom mappings across devices via browser sync storage
