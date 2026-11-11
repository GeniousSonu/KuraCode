# Security Policy

## Supported Versions
Security fixes are provided for the latest production release branch:

| Version | Supported          |
| :------ | :----------------- |
| 0.3.x   | :white_check_mark: |
| < 0.3   | :x:                |

---

## Reporting a Vulnerability

We take the security of KuraCode very seriously. If you believe you have discovered a vulnerability or security flaw, **please do not disclose it publicly**.

Please report vulnerabilities directly and privately:

**Email Security Team:**  
Send an encrypted or private email to:  
`kuracode-security@proton.me` or `support@genioussonu.me` with:
- Description of the potential vulnerability
- Step-by-step reproduction instructions or proof of concept (PoC)
- Affected browser, extension version, and operating system
- Any proposed remediation

---

## Response Timeline
- **Initial acknowledgment:** within 48 hours
- **Assessment and triage:** within 5 business days
- **Fix and disclosure schedule:** coordinated release following responsible disclosure principles.

---

## Secret Scanning and Protection
This project enforces automated secret detection via local and CI pre-commit checks (`scripts/verify-client-secrets.ts`). Never commit API keys, personal access tokens, or sensitive user environment parameters.
