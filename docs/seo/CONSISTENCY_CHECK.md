# Cross-Property Entity Consistency Register (docs/seo/CONSISTENCY_CHECK.md)

*Verified Date: November 2026*  
*Standard: Strict brand, permission, and description consistency across all public touchpoints.*

---

## 1. Multi-Property Consistency Matrix

| Element | Web App / Site (`app.genioussonu.me`) | Chrome Web Store (`store/chrome`) | Edge Add-ons (`store/edge`) | Firefox AMO (`store/firefox`) | Pass? |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Product Name** | `KuraCode` | `KuraCode` | `KuraCode` | `KuraCode` | **YES** |
| **Support Email** | `talk2sahinur@gmail.com` | `talk2sahinur@gmail.com` | `talk2sahinur@gmail.com` | `talk2sahinur@gmail.com` | **YES** |
| **Canonical Version**| `v0.4.0` | `0.4.0` | `0.4.0` | `0.4.0` | **YES** |
| **License** | MIT License | MIT License | MIT License | MIT License | **YES** |
| **Core Category** | Developer Tools | Developer Tools | Developer tools | Developer Tools | **YES** |
| **Local-First Stance**| Local sandbox default | Local sandbox default | Local sandbox default | Local sandbox default | **YES** |
| **Permissions Scope** | N/A | activeTab, contextMenus, storage, unlimitedStorage, clipboardWrite | activeTab, contextMenus, storage, unlimitedStorage, clipboardWrite | activeTab, contextMenus, storage, unlimitedStorage, clipboardWrite | **YES** |
| **Zero Hype Words** | Verified (scan-content-truth) | Verified | Verified | Verified | **YES** |
| **Zero Placeholders**| Verified | Verified | Verified | Verified | **YES** |

---

## 2. Automated Consistency Enforcement
The test script `scripts/scan-content-truth.ts` runs automatically during `pnpm test:content-truth` and `pnpm ship`, asserting:
1. Zero banned terms (`lorem`, `coming soon`, `supercharge`, `game-changing`, `within 48 hours`).
2. Exact matching support email `talk2sahinur@gmail.com`.
3. Zero pre-loaded or mock user accounts.
