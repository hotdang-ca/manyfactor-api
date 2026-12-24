# Manyfactor

Manyfactor captures third-party two-factor authentication messages across mediums (such as SMS and email) and routes, shares, or gates their delivery to individuals and teams.

## Language

**User**:
An individual with an account on Manyfactor.
_Avoid_: Account, member (outside a **Team**)

**Team**:
A named group of **Users** (with **Admin** and **Member** roles) that jointly owns shared **Redirects** and coordinates access to their **2FA Requests**.
_Avoid_: Organization, group, workspace

**Auth Factor**:
A verification method a **User** enrolls to prove their own identity to Manyfactor (such as a **Passkey**, email OTP, SMS OTP, YubiKey OTP, or companion device).
_Avoid_: Credential, login method

**Passkey**:
A WebAuthn **Auth Factor** bound to a **User**'s device or synced keychain, used for passwordless sign-in and high-assurance quorum approvals.
_Avoid_: FIDO key, TPM hardware

**Login Challenge**:
A one-time verification prompt issued by Manyfactor itself to authenticate a **User** via one of their **Auth Factors**.
_Avoid_: Challenge (bare), 2FA request

**Redirect**:
A named inbound endpoint (dedicated phone number, shared shortcode, or email address) owned by a **User** or a **Team** that captures third-party **2FA Requests** and governs how they are delivered or gated.
_Avoid_: Credential, forwarding rule, channel

**2FA Request**:
An individual third-party two-factor authentication message captured by a **Redirect**.
_Avoid_: Challenge, 2FA secret, OTP

## Quorum Release

**Quorum Policy**:
A rule attached to a **Team**-owned **Redirect** requiring an `M`-of-`N` threshold (`M >= 2`) of designated **Approvers** to authorize release of a **2FA Request** (and to weaken or remove the policy itself).
_Avoid_: Launch rule, approval rule

**Approver**:
A **Team** member designated by a **Quorum Policy** to approve or veto **Release Requests** and policy-weakening changes via step-up **Auth Factor** verification.
_Avoid_: Signer, reviewer

**Requester**:
Any **Team** member who initiates or claims a **Release Request** and is the sole recipient of the **2FA Request** once quorum approves; if the **Requester** is also an **Approver**, their step-up-verified request counts as one of the `M` approvals.
_Avoid_: Initiator, claimant

**Release Request**:
A tracked authorization workflow for a quorum-gated **Redirect**—either claiming a held **2FA Request** or requesting a **Release Window**—that succeeds at `M` approvals, aborts immediately on any **Approver** veto, or expires on timeout.
_Avoid_: Launch request, approval ticket

**Release Window**:
A short-lived, single-use, exclusive pre-authorized time span granted to a **Requester** after a proactive **Release Request** reaches quorum, during which the next incoming **2FA Request** delivers immediately to that **Requester** and closes the window.
_Avoid_: Pre-auth slot, grace period

**Audit Log**:
A permanent, metadata-only record of **Release Requests**, approvals, vetoes, and **Quorum Policy** changes that never stores **2FA Request** message bodies.
_Avoid_: Activity feed, message history

**Decommission**:
Permanent archival of a **Redirect** (releasing any attached phone number) that an **Admin** can invoke even when a **Quorum Policy** is deadlocked, without ever exposing held or future **2FA Requests**.
_Avoid_: Force-delete, break-glass
