# MFA and account recovery (DRAFT)

Applies to the GitHub, Supabase and Cloudflare accounts, which together control everything.

1. Enrol two authenticator factors on two separate devices for each account.
2. Save each account's recovery codes in the password manager and on paper stored offline in a safe place.
3. The password manager has its own strong master password and recovery method, written down offline.
4. Use one dedicated email address for these accounts, with MFA enabled on the email account too.
5. Do not use SMS as the only factor.
6. No additional administrator or team members are added without the owner's approval.

If one device is lost: sign in with the other, remove the lost factor, enrol a replacement, and review recent account activity.

If both devices are lost: use the saved recovery codes for each provider, then re-enrol two factors. Each provider's own account-recovery process is the last resort and may be slow. The exact steps are written down per provider once the accounts exist.

Recovery routes are never made weaker to be convenient. A fast recovery path is an attacker's path.
