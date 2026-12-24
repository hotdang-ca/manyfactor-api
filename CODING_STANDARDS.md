# API code review

## Failure paths

When an operation spans PostgreSQL, volatile storage, or external providers, trace what happens if each step fails independently. Check what survives a rollback, what a retry or concurrent request can deliver twice, and whether cascading deletion leaves a payload in RAM. Ask for a regression test when the outcome could lose, duplicate, or expose a 2FA Request.
