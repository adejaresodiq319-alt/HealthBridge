import { describe, expect, it, beforeEach, vi } from "vitest";

// Interfaces for type safety
interface ClarityResponse<T> {
  ok: boolean;
  value: T | number; // number for error codes
}

interface Consent {
  patientId: number;
  provider: string;
  dataTypes: string[];
  permissions: string[];
  role: string;
  startBlock: number;
  expiryBlock: number;
  terms: string;
  autoRenew: boolean;
  status: string;
  lastUpdated: number;
}

interface AuditLog {
  action: string;
  actor: string;
  timestamp: number;
  details: string;
}

interface ConsentState {
  consents: Map<number, Consent>;
  patientConsents: Map<string, { consentId: number }>;
  consentAuditLogs: Map<string, AuditLog>;
  consentCounter: number;
  paused: boolean;
  admin: string;
}

// Mock contract implementation
class ConsentManagerMock {
  private state: ConsentState = {
    consents: new Map(),
    patientConsents: new Map(),
    consentAuditLogs: new Map(),
    consentCounter: 0,
    paused: false,
    admin: "deployer",
  };

  private MAX_DATA_TYPES = 10;
  private MAX_PERMISSIONS = 5;
  private MAX_TERMS_LEN = 500;
  private ERR_UNAUTHORIZED = 100;
  private ERR_NOT_REGISTERED = 101;
  private ERR_INVALID_INPUT = 102;
  private ERR_CONSENT_NOT_FOUND = 103;
  private ERR_CONSENT_EXPIRED = 104;
  private ERR_PAUSED = 105;
  private ERR_INVALID_ROLE = 106;
  private ERR_ALREADY_EXISTS = 107;
  private DEFAULT_CONSENT_DURATION = 52560;
  private currentBlockHeight = 1000;

  private isValidRole(role: string): boolean {
    return ["doctor", "pharmacist", "researcher", "emergency"].includes(role);
  }

  private isValidDataType(dataType: string): boolean {
    return ["lab-results", "vaccinations", "prescriptions", "allergies", "diagnoses"].includes(dataType);
  }

  private incrementCounter(): number {
    this.state.consentCounter += 1;
    return this.state.consentCounter;
  }

  setAdmin(caller: string, newAdmin: string): ClarityResponse<boolean> {
    if (caller !== this.state.admin) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.admin = newAdmin;
    return { ok: true, value: true };
  }

  pauseContract(caller: string): ClarityResponse<boolean> {
    if (caller !== this.state.admin) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.paused = true;
    return { ok: true, value: true };
  }

  unpauseContract(caller: string): ClarityResponse<boolean> {
    if (caller !== this.state.admin) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.paused = false;
    return { ok: true, value: true };
  }

  createConsent(
    caller: string,
    patientId: number,
    provider: string,
    dataTypes: string[],
    permissions: string[],
    role: string,
    duration: number,
    terms: string,
    autoRenew: boolean
  ): ClarityResponse<number> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const consentKey = `${patientId}-${provider}`;
    if (this.state.patientConsents.has(consentKey)) {
      return { ok: false, value: this.ERR_ALREADY_EXISTS };
    }
    if (
      dataTypes.length > this.MAX_DATA_TYPES ||
      permissions.length > this.MAX_PERMISSIONS ||
      terms.length > this.MAX_TERMS_LEN ||
      !dataTypes.every((dt) => this.isValidDataType(dt)) ||
      !this.isValidRole(role) ||
      duration === 0
    ) {
      return { ok: false, value: this.ERR_INVALID_INPUT };
    }
    const consentId = this.incrementCounter();
    const consent: Consent = {
      patientId,
      provider,
      dataTypes,
      permissions,
      role,
      startBlock: this.currentBlockHeight,
      expiryBlock: this.currentBlockHeight + (duration || this.DEFAULT_CONSENT_DURATION),
      terms,
      autoRenew,
      status: "active",
      lastUpdated: this.currentBlockHeight,
    };
    this.state.consents.set(consentId, consent);
    this.state.patientConsents.set(consentKey, { consentId });
    this.state.consentAuditLogs.set(`${consentId}-${consentId}`, {
      action: "created",
      actor: caller,
      timestamp: this.currentBlockHeight,
      details: terms,
    });
    return { ok: true, value: consentId };
  }

  revokeConsent(caller: string, consentId: number): ClarityResponse<boolean> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const consent = this.state.consents.get(consentId);
    if (!consent) {
      return { ok: false, value: this.ERR_CONSENT_NOT_FOUND };
    }
    if (consent.status === "revoked" || consent.status === "expired") {
      return { ok: false, value: this.ERR_CONSENT_NOT_FOUND };
    }
    const consentKey = `${consent.patientId}-${consent.provider}`;
    if (!this.state.patientConsents.has(consentKey)) {
      return { ok: false, value: this.ERR_NOT_REGISTERED };
    }
    consent.status = "revoked";
    consent.lastUpdated = this.currentBlockHeight;
    this.state.consents.set(consentId, consent);
    this.state.patientConsents.delete(consentKey);
    this.state.consentAuditLogs.set(`${consentId}-${this.incrementCounter()}`, {
      action: "revoked",
      actor: caller,
      timestamp: this.currentBlockHeight,
      details: "Consent revoked by patient",
    });
    return { ok: true, value: true };
  }

  checkConsent(patientId: number, provider: string): ClarityResponse<{ valid: boolean; details: Consent | null }> {
    const consentKey = `${patientId}-${provider}`;
    const consentId = this.state.patientConsents.get(consentKey)?.consentId;
    if (!consentId) {
      return { ok: true, value: { valid: false, details: null } };
    }
    const consent = this.state.consents.get(consentId);
    if (!consent || consent.status === "revoked" || (consent.status === "active" && this.currentBlockHeight > consent.expiryBlock)) {
      return { ok: true, value: { valid: false, details: null } };
    }
    return { ok: true, value: { valid: true, details: consent } };
  }

  updateConsent(
    caller: string,
    consentId: number,
    newDataTypes: string[] | null,
    newPermissions: string[] | null,
    newTerms: string | null,
    newAutoRenew: boolean | null
  ): ClarityResponse<boolean> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const consent = this.state.consents.get(consentId);
    if (!consent) {
      return { ok: false, value: this.ERR_CONSENT_NOT_FOUND };
    }
    const consentKey = `${consent.patientId}-${consent.provider}`;
    if (!this.state.patientConsents.has(consentKey)) {
      return { ok: false, value: this.ERR_NOT_REGISTERED };
    }
    if (consent.status === "revoked" || consent.status === "expired") {
      return { ok: false, value: this.ERR_CONSENT_NOT_FOUND };
    }
    if (newDataTypes && !newDataTypes.every((dt) => this.isValidDataType(dt))) {
      return { ok: false, value: this.ERR_INVALID_INPUT };
    }
    const updatedConsent = {
      ...consent,
      dataTypes: newDataTypes ?? consent.dataTypes,
      permissions: newPermissions ?? consent.permissions,
      terms: newTerms ?? consent.terms,
      autoRenew: newAutoRenew ?? consent.autoRenew,
      lastUpdated: this.currentBlockHeight,
    };
    this.state.consents.set(consentId, updatedConsent);
    this.state.consentAuditLogs.set(`${consentId}-${this.incrementCounter()}`, {
      action: "updated",
      actor: caller,
      timestamp: this.currentBlockHeight,
      details: "Consent terms or permissions updated",
    });
    return { ok: true, value: true };
  }
}

// Test setup
const accounts = {
  deployer: "deployer",
  patient: "wallet_1",
  provider: "wallet_2",
  unauthorized: "wallet_3",
};

describe("ConsentManager Contract", () => {
  let contract: ConsentManagerMock;

  beforeEach(() => {
    contract = new ConsentManagerMock();
    vi.resetAllMocks();
  });

  it("should allow patient to create consent", () => {
    const result = contract.createConsent(
      accounts.patient,
      1,
      accounts.provider,
      ["lab-results", "vaccinations"],
      ["read"],
      "doctor",
      1000,
      "Share lab results with doctor",
      false
    );
    expect(result).toEqual({ ok: true, value: 1 });
    const consentCheck = contract.checkConsent(1, accounts.provider);
    expect(consentCheck).toEqual({
      ok: true,
      value: {
        valid: true,
        details: expect.objectContaining({
          patientId: 1,
          provider: accounts.provider,
          dataTypes: ["lab-results", "vaccinations"],
          permissions: ["read"],
          role: "doctor",
          status: "active",
        }),
      },
    });
  });

  it("should prevent duplicate consent creation", () => {
    contract.createConsent(
      accounts.patient,
      1,
      accounts.provider,
      ["lab-results"],
      ["read"],
      "doctor",
      1000,
      "Test consent",
      false
    );
    const result = contract.createConsent(
      accounts.patient,
      1,
      accounts.provider,
      ["vaccinations"],
      ["read"],
      "doctor",
      1000,
      "Duplicate consent",
      false
    );
    expect(result).toEqual({ ok: false, value: 107 });
  });

  it("should prevent invalid data types", () => {
    const result = contract.createConsent(
      accounts.patient,
      1,
      accounts.provider,
      ["invalid-type"],
      ["read"],
      "doctor",
      1000,
      "Invalid consent",
      false
    );
    expect(result).toEqual({ ok: false, value: 102 });
  });

  it("should prevent invalid role", () => {
    const result = contract.createConsent(
      accounts.patient,
      1,
      accounts.provider,
      ["lab-results"],
      ["read"],
      "invalid-role",
      1000,
      "Invalid role consent",
      false
    );
    expect(result).toEqual({ ok: false, value: 102 });
  });

  it("should allow patient to revoke consent", () => {
    contract.createConsent(
      accounts.patient,
      1,
      accounts.provider,
      ["lab-results"],
      ["read"],
      "doctor",
      1000,
      "Test consent",
      false
    );
    const result = contract.revokeConsent(accounts.patient, 1);
    expect(result).toEqual({ ok: true, value: true });
    const consentCheck = contract.checkConsent(1, accounts.provider);
    expect(consentCheck).toEqual({ ok: true, value: { valid: false, details: null } });
  });

  it("should allow updating consent terms", () => {
    contract.createConsent(
      accounts.patient,
      1,
      accounts.provider,
      ["lab-results"],
      ["read"],
      "doctor",
      1000,
      "Original terms",
      false
    );
    const result = contract.updateConsent(
      accounts.patient,
      1,
      ["vaccinations"],
      ["read", "write"],
      "Updated terms",
      true
    );
    expect(result).toEqual({ ok: true, value: true });
    const consentCheck = contract.checkConsent(1, accounts.provider);
    expect(consentCheck).toEqual({
      ok: true,
      value: {
        valid: true,
        details: expect.objectContaining({
          dataTypes: ["vaccinations"],
          permissions: ["read", "write"],
          terms: "Updated terms",
          autoRenew: true,
        }),
      },
    });
  });

  it("should prevent updating non-existent consent", () => {
    const result = contract.updateConsent(accounts.patient, 999, null, null, null, null);
    expect(result).toEqual({ ok: false, value: 103 });
  });

  it("should handle paused contract", () => {
    contract.pauseContract(accounts.deployer);
    const createResult = contract.createConsent(
      accounts.patient,
      1,
      accounts.provider,
      ["lab-results"],
      ["read"],
      "doctor",
      1000,
      "Test consent",
      false
    );
    expect(createResult).toEqual({ ok: false, value: 105 });
    contract.unpauseContract(accounts.deployer);
    const createAfterUnpause = contract.createConsent(
      accounts.patient,
      1,
      accounts.provider,
      ["lab-results"],
      ["read"],
      "doctor",
      1000,
      "Test consent",
      false
    );
    expect(createAfterUnpause).toEqual({ ok: true, value: 1 });
  });

  it("should prevent non-admin from pausing", () => {
    const result = contract.pauseContract(accounts.unauthorized);
    expect(result).toEqual({ ok: false, value: 100 });
  });
});