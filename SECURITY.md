# Security policy

Keymew observes global keyboard and mouse input, so security reports are taken seriously.

## Reporting a vulnerability

Please report privately through GitHub: **Security → Report a vulnerability** on
<https://github.com/victor-asenjo/keymew/security/advisories/new>. Don't open a public issue for anything that
could expose users. You'll get a reply within a week; fixes are released as soon as they're ready, with credit if
you want it.

Especially welcome:

- any way Keymew could store, log, expose or transmit what someone types, or more than the key positions
  described in [docs/PRIVACY_ARCHITECTURE.md](docs/PRIVACY_ARCHITECTURE.md);
- any network activity from the app;
- privacy mode or password-field protection failing to hide key identities;
- tampered release files (checksums that don't match `SHA256SUMS.txt`).

## Supported versions

Only the latest release receives fixes.

## Verifying downloads

Releases are built by GitHub Actions from tagged commits (`.github/workflows/release.yml`). Compare a file's
SHA-256 with `SHA256SUMS.txt` on the same release page. Builds are not code-signed; see the README for why.
