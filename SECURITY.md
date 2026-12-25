# Security review

First pass by Claude, the same assistant that wrote much of the code, on 25 December 2026. It is **not** an independent audit.

## Fixed in this pass
- Added content security, anti-framing, referrer and (in production) HTTPS headers.
- Raised the general rate limit, which could block readers sharing a mobile network address. Sign-in and form limits are unchanged.
- Sign-in now takes similar time for unknown and known emails.
- Verification and reset emails are limited to one a minute per account.
- The seed refuses to run when `PUBLIC_URL` is not local.

## Open
- **Registration reveals whether an email is already registered.**
- The content security policy still allows inline scripts. Moving scripts into files would allow a stricter one.
- Two-factor sign-in is optional, not forced, for admins and editors. Its secrets are stored unencrypted in the database, and there are no recovery codes.
- Expired sessions and email tokens are never deleted.
- Rate limits are kept in memory, so they reset on restart.
- Uploaded photos are reachable by anyone who has their random address, even before publication.
- Lockout lets someone who knows an email lock that account for 15 minutes.
- No dependency or secret scanning runs automatically. Turn on Dependabot and secret scanning in GitHub.
- Not tested: a deployed server, real email delivery, load, or a penetration test.

## If something leaks
Revoke the token or password first, then check the GitHub and activity logs.
