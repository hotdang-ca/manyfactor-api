---
status: accepted
---

# RAM-only storage for 2FA Request payloads with Postgres metadata and Audit Log

We split storage for incoming **2FA Requests** into two layers: durable workflow state and metadata (**Release Requests**, approvals, vetoes, timestamps, and the permanent **Audit Log**) live in PostgreSQL, while **2FA Request** message bodies live strictly in volatile RAM and are never written to PostgreSQL, disk, or application logs. Even encrypted rows deleted after a short TTL still touch Postgres WAL, MVCC heap pages, and automated backups; keeping payloads RAM-only eliminates disk and backup retention of third-party 2FA codes.

For v1 single-instance deployments, payloads sit in a hardened `InMemoryStoreService` behind an ephemeral payload store interface (adding strict TTL eviction, default 10 minutes, immediate wipe on delivery/veto/expiry, and removing all payload logging).

## Considered Options

- **Encrypted short-TTL Postgres**: survives process restarts and multi-replica deploys with zero extra infrastructure, but still writes sensitive 2FA payloads into WAL and database backups.
- **Diskless Redis from day 1 (`save ""`, `appendonly no`)**: preserves the RAM-only guarantee across multiple API replicas, but adds an extra infrastructure dependency before single-instance limits are reached.

## Consequences

- `manyfactor-api` must run as a single instance while backed by in-process RAM; scaling to multiple replicas or zero-downtime rolling deploys later requires swapping the ephemeral store implementation to diskless Redis (still zero disk persistence).
- Process restarts drop any in-flight reactive **2FA Request** payloads, gracefully expiring affected open **Release Requests** so the **Requester** can re-trigger the third-party 2FA code.
- Application logging must never serialize or emit **2FA Request** bodies (fixing the existing `console.log` leaks in `InMemoryStoreService`).
