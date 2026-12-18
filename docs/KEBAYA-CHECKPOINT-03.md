# Kebaya Checkpoint 03

## Scope and status

The candidate is an additive storefront at `/kebaya` and an admin portal at
`/kebaya/admin`. The existing marketplace and historical tables remain in place.
The earlier 57-test candidate was not present in the accessible repository or
saved files. Its source and detailed evidence are still needed for a faithful
merge. The current candidate was developed from the existing main branch.

## Local verification

Run `pnpm test`, `pnpm test:kebaya:db`, `pnpm typecheck`, `pnpm lint` and
`pnpm build` using the locked dependencies. The database scripts use an isolated
in-memory PostgreSQL instance with synthetic identities and storage metadata.
The security rehearsal replays the existing repository migrations and checks
function grants. The commerce rehearsal tests ownership, stock, payment
idempotency, fulfillment, returns and a synthetic database snapshot restore.
It does not test real concurrent connections or restore actual Storage objects.

## Deployment

The two 20261218220149 and 20261218220155 migrations were applied to
`opshub-staging` and recorded here. Review migration history and existing
schema before any further deployment. The older hosted migration history
differs from the repository and requires reconciliation before production.
Never apply to production without the owner's final approval. Keep Storage
backups separate from database backups. The image bucket is private and
published product images are served with short-lived signed URLs.

## Providers

ToyyibPay is sandbox-only. Configure the following server-side values through
the existing staging secret manager after merchant approval. Do not commit
values or enable a live endpoint.

- `KEBAYA_PAYMENTS_MODE=sandbox`
- `TOYYIBPAY_SANDBOX_SECRET`
- `TOYYIBPAY_SANDBOX_CATEGORY`
- `KEBAYA_PUBLIC_ORIGIN` (HTTPS preview origin)
- Existing server-only Supabase service role configuration

The callback validates the documented hash and checks the transaction against
the provider API before recording a payment. A failed bill creation stays
claimed for manual reconciliation. Refund requests can be reviewed, but
actual provider refunds and settlement reconciliation remain unimplemented.
Atome and EasyParcel have local test doubles only. Their live integration,
merchant credentials, shipping labels and live tracking require further work.
EasyParcel order submission can incur shipping charges and is not enabled.

## References

- https://toyyibpay.com/apireference/
- https://doc.apaylater.com/v2/
- https://developers.easyparcel.com/my/individual/
- https://www.toyyibpay.com/pricing-plans/

## Release gates

Hosted RLS and Storage tests, multi-connection stock contention, merchant
sandbox transactions, provider refunds, shipment reconciliation, browser UAT,
legal policy approval, SEO/performance checks and verified hosted backup
coverage are pending. No production promotion is authorized.

## Additional candidate features

The storefront has product metadata and private pages are marked noindex.
The policy page is a draft pending owner details and review. Fulfillment
staff can export a daily paid-order summary in MYR as a private CSV.
The dashboard currently displays at most 500 rows per category. Use the
CSV for the paginated paid-order summary. Neither report represents
provider settlement reconciliation.

## Operational gaps

Automatic reservation expiry processing, provider refunds and
settlement reconciliation, real Atome and EasyParcel adapters, and
multi-connection contention testing remain release blockers. No production
deployment or paid merchant activation was performed.

The staging migration 20261218222042 adds an administrator-authorized
manual release for expired reservations with no provider claim. It is
idempotent. Provider-linked reservations require reconciliation. No
automatic scheduler is enabled.

Failed payment attempts remain pending for reconciliation because a provider
bill may still be payable. A later verified successful transaction can
complete the order. Provider-linked stock is never released by the
unclaimed-reservation action.
