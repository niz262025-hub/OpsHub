# OpsHub Kebaya — Checkpoint 03 status

Date: 19 December 2026 (Malaysia). Production remains HOLD.
Scope excludes MYOPS and reserved slot 12. No paid service was activated.
This score measures verified candidate gates, with each listed gate weighted
equally. It is provisional and is not production certification.

| Phase | Passed | Pending | Score |
| --- | --- | --- | --- |
| Checkpoint 02 preservation | Existing main source retained | Locate original candidate; verify original 57 evidence records | 1/3 |
| Recovery | Synthetic database snapshot restored locally | Hosted backup availability/coverage; actual Storage restore; production-compatible recovery | 1/4 |
| GitHub and deployment | Existing repo and branch identified; isolated commits created; preview built | Successful locked CI | 3/4 |
| Security | Local SQL security tests; hosted RLS metadata; hosted negative SQL role checks | Authenticated hosted isolation and Storage UAT; concurrent connections; production-schema rollback/reapply | 3/6 |
| Admin | Portal implemented; TypeScript and local tests passed | Hosted admin workflow UAT | 2/3 |
| Storefront | Responsive routes implemented; TypeScript and local tests passed | Hosted end-to-end purchase UAT | 2/3 |
| Payments | Sandbox-only ToyyibPay adapter and local provider tests | Merchant sandbox transactions for both providers; refunds; settlement reconciliation | 1/4 |
| Shipping | Local EasyParcel mock | Provider rates and labels; shipment creation/tracking; recovery and reconciliation | 1/4 |
| Release | Preview READY | Browser UAT; measured SEO/performance; policy approval; rollback and final owner approval | 1/5 |

Total 15/36 gates, 41.7% candidate readiness. Commercial release remains NO-GO.

## Evidence and limitations

- Branch `kebaya/checkpoint-03` in `niz262025-hub/OpsHub`.
- Local Vitest 100/100, TypeScript passed, synthetic commerce 21 checks,
  legacy migration privilege rehearsal 10 assertions. Local dependencies
  differ from the lockfile. Offline locked install and local build/lint
  could not complete with available dependencies.
- GitHub CI runs 50400274204 and 50400777739 failed with no steps
  reported. The connector did not expose a failure cause. Inspect Actions
  runner/account diagnostics before treating CI as passed.
- Vercel preview for commit `eb22c6d2b538f0d86c59d10976fee0015b2020fc`
  was READY. A subsequent payment safety fix requires its own preview.
  Deployment protection remains enabled.
- Staging project `iytiyugzmlsofwtortth` has the three recorded migrations
  20261218220149, 20261218220155 and 20261218222042. Migration history
  differs from the repository's older history. Reconcile before promotion.
- Private image bucket and RLS metadata verified. SQL role simulation
  checked anonymous/authenticated privileges. Real customer/admin browser
  sessions and multi-connection stock contention remain unverified.
- The hosted backup screen could not retrieve scheduled backups because
  an access token was missing. The isolated synthetic restore does not
  establish hosted backup or Storage recovery coverage.
- Browser authentication was blocked by automatic review when the
  GitHub/Vercel flow navigated to a Google origin. No Google account
  access was authorized or attempted after the rejection.
- Original Checkpoint 02 candidate and 57-test evidence were unavailable
  in the accessible repository and saved files. Existing main was retained
  and the new work is additive. Obtain the original artifacts for comparison.
- No production deployment, real payment, shipment, refund, paid activation
  or MYOPS modification was performed. Additional purchased services RM0;
  existing platform usage charges were not independently audited.

## Provider requirements and cost

ToyyibPay requires a sandbox account, category and secret configured in
server-side staging secrets. Its published Standard FPX B2C fee is RM1 per
transaction and B2B RM2. Card fees and onboarding/yearly fees may apply.
Verify the actual merchant agreement before activation.
https://www.toyyibpay.com/pricing-plans/
https://toyyibpay.com/apireference/

Atome requires merchant onboarding and approved integration credentials.
Confirm the contracted merchant fees and sandbox access with Atome.
https://help.atome.my/hc/en-gb/articles/4405623301145-How-much-will-it-cost-me-as-a-merchant

EasyParcel requires a merchant account and API access. Courier rates depend
on the shipment and service. Confirm charges before creating shipments.
https://developers.easyparcel.com/my/individual/

## Next actions

1. Recover the Checkpoint 02 source and test evidence.
2. Restore GitHub Actions execution and run locked CI.
3. Obtain hosted backup coverage and isolated database and Storage recovery
   evidence without restoring over production.
4. Complete protected preview browser UAT with authorized test identities.
5. Configure approved sandbox credentials through the secret manager and
   verify payment, refund, shipping and reconciliation independently.
6. Run multi-connection stock tests and production-schema migration rollback
   rehearsals. Review the policy drafts and measure performance.
7. Submit the final release and rollback package for explicit owner approval.
