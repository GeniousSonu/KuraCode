# Security Policy

## Supported Versions
Security fixes are provided for the latest production release branch:

| Version | Supported          |
| :------ | :----------------- |
| 0.4.x   | :white_check_mark: |
| < 0.4   | :x:                |

---

## Reporting a Vulnerability

We take the security of KuraCode very seriously. If you believe you have discovered a vulnerability or security flaw, **please do not disclose it publicly**.

Please report vulnerabilities directly and privately:

**Email Security:**  
Send an email to: `talk2sahinur@gmail.com` with:
- Description of the potential vulnerability
- Step-by-step reproduction instructions or proof of concept (PoC)
- Affected browser, extension version, and operating system
- Any proposed remediation

---

## Secret Scanning and Protection
This project enforces automated secret detection via local and CI pre-commit checks (`scripts/verify-client-secrets.ts`). Never commit API keys, personal access tokens, or sensitive user environment parameters.
