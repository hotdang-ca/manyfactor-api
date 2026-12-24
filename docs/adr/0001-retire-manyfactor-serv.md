---
status: accepted
---

# Retire `manyfactor-serv` in favor of direct `manyfactor-api` + `manyfactor-react`

`manyfactor-serv` currently sits in the workspace as a thin Express gateway and static host proxying `/api/*` to `manyfactor-api`, originally introduced to avoid browser CORS issues in Create React App development. We decided to retire `manyfactor-serv` and evolve `manyfactor-api` and `manyfactor-react` directly because `manyfactor-api` already owns CORS and JWT authentication, while maintaining a duplicate proxy layer adds route drift and bugs (such as unforwarded tokens and hanging responses) without architectural value.

## Consequences

- New endpoints for Passkeys, Teams, and Quorum Release are built only in `manyfactor-api` and consumed directly by `manyfactor-react`.
- Static frontend hosting and dev proxying will point directly at `manyfactor-api` (via reverse proxy / static CDN in production and dev server proxy locally) instead of through `manyfactor-serv`.
