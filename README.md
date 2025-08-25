# 🌏 HealthBridge: Decentralized Global Health Data Network

Welcome to HealthBridge, a secure, patient-centric platform built on the Stacks blockchain using Clarity smart contracts! This project tackles the critical challenges faced by refugees, migrants, and global travelers in securely sharing medical data across borders. HealthBridge improves upon traditional systems by addressing data fragmentation, privacy concerns, and lack of interoperability. It empowers patients to control their health records, automates consent management, ensures immutable audit trails, and introduces cross-jurisdictional compliance and real-time translation for multilingual accessibility.

## ✨ Features

🔐 Patient-owned health data with encrypted hashes on-chain  
📜 Dynamic consent management with time-bound and role-based permissions  
🛡️ Immutable audit trails for all data interactions, ensuring transparency  
🌍 Cross-border interoperability with standardized formats (e.g., FHIR-compliant)  
🚑 Emergency access with strict oversight and post-event verification  
✅ Verified provider network for trusted data sharing  
🌐 Multilingual support via real-time metadata translation  
📊 Compliance reporting for GDPR, HIPAA, and local regulations  
🔔 Instant notifications for access requests, approvals, or revocations  

## 🛠 How It Works

HealthBridge uses 9 Clarity smart contracts to create a robust, scalable, and privacy-focused ecosystem. Here's an overview of the contracts and their enhanced roles:

1. **PatientRegistry.clar**: Registers patients with unique IDs linked to Stacks wallet addresses, including optional biometric verification for enhanced security.  
2. **ProviderRegistry.clar**: Onboards healthcare providers with verified credentials, supporting multi-jurisdictional licensing checks.  
3. **ConsentManager.clar**: Manages granular, time-bound consents (e.g., read/write for specific data like lab results or prescriptions). Supports auto-expiry and renewal prompts.  
4. **DataVault.clar**: Stores hashed medical records (SHA-256) with metadata (e.g., record type, timestamp, language). Supports FHIR-standardized schemas for compatibility.  
5. **AccessControl.clar**: Enforces consent-based access rules, integrating role-based checks (e.g., doctor, pharmacist) and jurisdictional policies.  
6. **AuditTrail.clar**: Logs all actions (data uploads, access requests, consent changes) in an immutable ledger, queryable for audits or disputes.  
7. **EmergencyGateway.clar**: Enables time-limited emergency access with mandatory justification, logged transparently, and restricted to pre-verified providers.  
8. **TranslationHub.clar**: Translates metadata (e.g., record descriptions) into target languages using predefined mappings, aiding cross-border usability.  
9. **ComplianceChecker.clar**: Validates data-sharing actions against regional regulations (e.g., GDPR, HIPAA), flagging non-compliant requests for review.  

### How the Contracts Interact
- A patient registers via **PatientRegistry** and uploads hashed records to **DataVault**.  
- Consents are set in **ConsentManager**, specifying providers, data scopes, and durations.  
- Providers, verified via **ProviderRegistry**, request access through **AccessControl**, which checks consents and logs actions in **AuditTrail**.  
- In emergencies, **EmergencyGateway** grants access, with post-event audits.  
- **TranslationHub** ensures metadata is accessible in the provider’s language.  
- **ComplianceChecker** monitors all actions for regulatory adherence, alerting stakeholders of violations.  

**For Patients (Refugees, Migrants, Travelers)**  
- Register with a Stacks wallet and optional biometric ID in **PatientRegistry**.  
- Upload encrypted health data hashes to **DataVault** (store originals off-chain, e.g., IPFS).  
- Manage consents via **ConsentManager**, specifying who, what, and for how long.  
- Receive real-time alerts from **NotificationHub** about access requests or changes.  
- Review audit logs in **AuditTrail** for transparency.  

**For Healthcare Providers**  
- Get verified in **ProviderRegistry** with credentials and jurisdictional licenses.  
- Request data access via **AccessControl**, viewing translated metadata via **TranslationHub**.  
- Use **EmergencyGateway** for urgent cases, providing justification for audit.  
- Ensure compliance with **ComplianceChecker** for cross-border regulations.  

**For Auditors/Regulators**  
- Query **AuditTrail** for a complete, immutable record of all data interactions.  
- Use **ComplianceChecker** to verify adherence to regional laws.  
- Access translated metadata via **TranslationHub** for cross-jurisdictional audits.  

### Improvements Over the Original Idea
- **Multilingual Support**: Added **TranslationHub** to translate metadata, making the platform accessible in diverse linguistic regions.  
- **Regulatory Compliance**: Introduced **ComplianceChecker** to ensure adherence to global standards like GDPR and HIPAA, critical for cross-border use.  
- **Enhanced Consent Flexibility**: **ConsentManager** now supports auto-expiry, renewal prompts, and role-based permissions for finer control.  
- **Biometric Integration**: **PatientRegistry** allows optional biometric verification for secure identity management, vital for displaced populations.  
- **FHIR Standards**: **DataVault** aligns with FHIR for better interoperability with global healthcare systems.  

### Getting Started
1. Deploy the 9 Clarity contracts on the Stacks blockchain.  
2. Integrate with a frontend (e.g., React with Tailwind CSS) for user interaction.  
3. Use off-chain storage (e.g., IPFS or encrypted cloud) for raw medical data, referencing hashes on-chain.  
4. Connect **TranslationHub** to a predefined dictionary or external API for metadata translation.  
5. Test compliance with **ComplianceChecker** using regional regulation templates.  

HealthBridge empowers vulnerable populations like refugees and migrants to carry their medical history securely, ensuring timely and compliant care anywhere in the world. It’s a game-changer for humanitarian organizations and global healthcare providers!
