;; Consent Manager Smart Contract
;; Manages patient consents for data sharing in the HealthBridge network.
;; Supports granular, time-bound, and role-based consent rules, with auto-expiry,
;; renewal options, and compliance checks for secure cross-border medical data sharing.

;; Constants
(define-constant ERR-UNAUTHORIZED u100)
(define-constant ERR-NOT-REGISTERED u101)
(define-constant ERR-INVALID-INPUT u102)
(define-constant ERR-CONSENT-NOT-FOUND u103)
(define-constant ERR-CONSENT-EXPIRED u104)
(define-constant ERR-PAUSED u105)
(define-constant ERR-INVALID-ROLE u106)
(define-constant ERR-ALREADY-EXISTS u107)
(define-constant MAX-TERMS-LEN u500)
(define-constant MAX-DATA-TYPES u10)
(define-constant MAX-PERMISSIONS u5)
(define-constant DEFAULT_CONSENT_DURATION u52560) ;; ~1 year in blocks

;; Data Variables
(define-data-var contract-admin principal tx-sender)
(define-data-var paused bool false)
(define-data-var consent-counter uint u0)

;; Data Maps
(define-map consents
  { consent-id: uint }
  {
    patient-id: uint,
    provider: principal,
    data-types: (list MAX-DATA-TYPES (string-ascii 50)), ;; e.g., "lab-results", "vaccinations"
    permissions: (list MAX-PERMISSIONS (string-ascii 20)), ;; e.g., "read", "write"
    role: (string-ascii 20), ;; e.g., "doctor", "pharmacist"
    start-block: uint,
    expiry-block: uint,
    terms: (string-utf8 MAX-TERMS-LEN),
    auto-renew: bool,
    status: (string-ascii 20), ;; "active", "revoked", "expired"
    last-updated: uint
  }
)

(define-map patient-consents
  { patient-id: uint, provider: principal }
  { consent-id: uint }
)

(define-map consent-audit-log
  { consent-id: uint, log-id: uint }
  {
    action: (string-ascii 50), ;; e.g., "created", "revoked", "accessed"
    actor: principal,
    timestamp: uint,
    details: (string-utf8 MAX-TERMS-LEN)
  }
)

;; Private Functions
(define-private (is-admin (caller principal))
  (is-eq caller (var-get contract-admin))
)

(define-private (increment-counter)
  (let ((current (var-get consent-counter)))
    (var-set consent-counter (+ current u1))
    (+ current u1)
  )
)

(define-private (is-valid-role (role (string-ascii 20)))
  (or
    (is-eq role "doctor")
    (is-eq role "pharmacist")
    (is-eq role "researcher")
    (is-eq role "emergency"))
)

(define-private (is-valid-data-type (data-type (string-ascii 50)))
  (or
    (is-eq data-type "lab-results")
    (is-eq data-type "vaccinations")
    (is-eq data-type "prescriptions")
    (is-eq data-type "allergies")
    (is-eq data-type "diagnoses"))
)

(define-private (log-consent-action
  (consent-id uint)
  (action (string-ascii 50))
  (actor principal)
  (details (string-utf8 MAX-TERMS-LEN)))
  (let ((log-id (increment-counter)))
    (map-set consent-audit-log
      { consent-id: consent-id, log-id: log-id }
      {
        action: action,
        actor: actor,
        timestamp: block-height,
        details: details
      }
    )
  )
)

;; Public Functions

;; Create a new consent for a provider
(define-public (create-consent
  (patient-id uint)
  (provider principal)
  (data-types (list MAX-DATA-TYPES (string-ascii 50)))
  (permissions (list MAX-PERMISSIONS (string-ascii 20)))
  (role (string-ascii 20))
  (duration uint)
  (terms (string-utf8 MAX-TERMS-LEN))
  (auto-renew bool))
  (let ((caller tx-sender)
        (consent-id (increment-counter)))
    (if (var-get paused)
      (err ERR-PAUSED)
      (if (map-get? patient-consents { patient-id: patient-id, provider: provider })
        (err ERR-ALREADY-EXISTS)
        (if (or
              (> (len data-types) MAX-DATA-TYPES)
              (> (len permissions) MAX-PERMISSIONS)
              (> (len terms) MAX-TERMS-LEN)
              (is-none (fold and (map is-valid-data-type data-types) true))
              (not (is-valid-role role))
              (is-eq duration u0))
          (err ERR-INVALID-INPUT)
          (begin
            (map-set consents
              { consent-id: consent-id }
              {
                patient-id: patient-id,
                provider: provider,
                data-types: data-types,
                permissions: permissions,
                role: role,
                start-block: block-height,
                expiry-block: (+ block-height (if (is-eq duration u0) DEFAULT_CONSENT_DURATION duration)),
                terms: terms,
                auto-renew: auto-renew,
                status: "active",
                last-updated: block-height
              }
            )
            (map-set patient-consents
              { patient-id: patient-id, provider: provider }
              { consent-id: consent-id }
            )
            (log-consent-action consent-id "created" caller terms)
            (ok consent-id)
          )
        )
      )
    )
  )
)

;; Revoke an existing consent
(define-public (revoke-consent (consent-id uint))
  (let ((caller tx-sender)
        (consent (map-get? consents { consent-id: consent-id })))
    (match consent details
      (if (or (is-eq (get status details) "revoked") (is-eq (get status details) "expired"))
        (err ERR-CONSENT-NOT-FOUND)
        (if (not (is-eq (get patient-id details) (unwrap! (map-get? patient-consents { patient-id: (get patient-id details), provider: (get provider details) }) ERR-NOT-REGISTERED)))
          (err ERR-UNAUTHORIZED)
          (begin
            (map-set consents
              { consent-id: consent-id }
              (merge details { status: "revoked", last-updated: block-height })
            )
            (map-delete patient-consents { patient-id: (get patient-id details), provider: (get provider details) })
            (log-consent-action consent-id "revoked" caller "Consent revoked by patient")
            (ok true)
          )
        )
      )
      (err ERR-CONSENT-NOT-FOUND)
    )
  )
)

;; Check if consent is valid for a provider
(define-read-only (check-consent (patient-id uint) (provider principal))
  (let ((consent-id (map-get? patient-consents { patient-id: patient-id, provider: provider })))
    (match consent-id id
      (let ((consent (map-get? consents { consent-id: id })))
        (match consent details
          (if (or
                (is-eq (get status details) "revoked")
                (and (is-eq (get status details) "active") (> block-height (get expiry-block details))))
            (ok { valid: false, details: none })
            (ok { valid: true, details: (some details) })
          )
          (ok { valid: false, details: none })
        )
      )
      (ok { valid: false, details: none })
    )
  )
)

;; Update consent terms or permissions
(define-public (update-consent
  (consent-id uint)
  (new-data-types (optional (list MAX-DATA-TYPES (string-ascii 50))))
  (new-permissions (optional (list MAX-PERMISSIONS (string-ascii 20))))
  (new-terms (optional (string-utf8 MAX-TERMS-LEN)))
  (new-auto-renew (optional bool)))
  (let ((caller tx-sender)
        (consent (map-get? consents { consent-id: consent-id })))
    (match consent details
      (if (not (is-eq (get patient-id details) (unwrap! (map-get? patient-consents { patient-id: (get patient-id details), provider: (get provider details) }) ERR-NOT-REGISTERED)))
        (err ERR-UNAUTHORIZED)
        (if (or (is-eq (get status details) "revoked") (is-eq (get status details) "expired"))
          (err ERR-CONSENT-NOT-FOUND)
          (if (match new-data-types types (not (fold and (map is-valid-data-type types) true)) false)
            (err ERR-INVALID-INPUT)
            (begin
              (map-set consents
                { consent-id: consent-id }
                (merge details {
                  data-types: (default-to (get data-types details) new-data-types),
                  permissions: (default-to (get permissions details) new-permissions),
                  terms: (default-to (get terms details) new-terms),
                  auto-renew: (default-to (get auto-renew details) new-auto-renew),
                  last-updated: block-height
                })
              )
              (log-consent-action consent-id "updated" caller "Consent terms or permissions updated")
              (ok true)
            )
          )
        )
      )
      (err ERR-CONSENT-NOT-FOUND)
    )
  )
)

;; Admin Functions

;; Pause contract
(define-public (pause-contract)
  (begin
    (asserts! (is-admin tx-sender) (err ERR-UNAUTHORIZED))
    (var-set paused true)
    (ok true)
  )
)

;; Unpause contract
(define-public (unpause-contract)
  (begin
    (asserts! (is-admin tx-sender) (err ERR-UNAUTHORIZED))
    (var-set paused false)
    (ok true)
  )
)

;; Set new admin
(define-public (set-admin (new-admin principal))
  (begin
    (asserts! (is-admin tx-sender) (err ERR-UNAUTHORIZED))
    (var-set contract-admin new-admin)
    (ok true)
  )
)