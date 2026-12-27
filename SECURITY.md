# Security

<!-- @author Alaaldeen Hammad · @copyright 2026 Alaaldeen Hammad · @license Apache-2.0 -->

## Report a vulnerability

Please report it privately, not in a public issue: on GitHub, open the repository's **Security** tab and choose **Report a vulnerability**. Say what an attacker can do, and how to reproduce it (a small page is best). Don't include real patient data.

You'll get an answer within 7 days. A confirmed vulnerability is fixed in a new release, credited to you unless you'd rather not be named, and described in `CHANGELOG.md` and a GitHub security advisory.

## Supported versions

Before 1.0, only the latest release gets security fixes. Upgrade to it (`CHANGELOG.md` lists anything that changed).

## What Mawid does

Mawid escapes everything it puts into the page, uses no `eval`, works under a strict Content-Security-Policy, and sends nothing over the network itself: the host's provider does. The details, and what the host must do, are in `docs/guide/security.md`.
