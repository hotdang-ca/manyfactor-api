---
status: accepted
---

# Quorum Release triggers, governance, and deadlock handling

A quorum-gated **Redirect** supports two release paths: (1) **reactive hold-and-release**, where an incoming **2FA Request** body is held in volatile RAM with metadata-only visibility until a **Requester** claims it and **Approvers** reach `M`-of-`N`, and (2) an exclusive, single-use **Release Window**, where a **Requester** gathers `M`-of-`N` approval beforehand so the next incoming **2FA Request** delivers immediately. We chose both paths because reactive hold-and-release matches the core "intercept and hold" mental model while pre-authorized **Release Windows** avoid racing 60–300 second third-party OTP expirations when **Approvers** are not simultaneously online.

We also decided that weakening or deleting a **Quorum Policy** (or removing one of its **Approvers**) must itself pass that existing quorum, with **no unilateral time-delayed break-glass override** in v1. Because a **Redirect** is only a 2FA endpoint (not an irrecoverable cryptographic vault), an **Admin** can permanently **decommission** a deadlocked **Redirect** (releasing any Twilio phone number to stop billing without ever exposing held or future **2FA Requests**), and the **Team** can re-enroll 2FA directly with the third-party provider.

## Considered Options

- **Reactive-only**: simpler state machine, but breaks down for short-lived OTPs when 3+ approvers take more than 60 seconds to respond.
- **Unilateral Admin policy edits or 7-day break-glass**: prevents `M = N` deadlocks without re-enrolling at the third-party provider, but weakens the multi-party guarantee against a rogue Admin (and still cannot unblock a hostile ex-**Approver** who vetoes during the cooling-off window).

## Consequences

- Every **Quorum Policy** enforces `M >= 2`, hard veto on any explicit **Deny**, fresh step-up verification (preferring **Passkey**) on every approval, and at most one active **Release Window** per **Redirect** at a time.
- The UI must warn **Admins** whenever `M = N` that losing an **Approver** permanently deadlocks the **Redirect** (recommending `M < N` when fault tolerance is desired).
- Enrolling an additional **Passkey** requires verifying an existing **Passkey** when one is enrolled; recovery-added **Passkeys** notify affected **Teams** and write an **Audit Log** entry.
