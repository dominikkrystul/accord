# Accord · Financial Precision

The approved Financial Precision design is preserved here as a prototype. [Run the React application](../README.md#run-the-application) for the interactive simulation. [Before and after](../docs/ui-design.md#before-and-after) · [Prototype screenshots](../docs/ui-design.md#approved-prototype)

## Open the prototype

Run the following command at the repository root with the installed workspace dependencies.

```sh
./node_modules/.bin/vite design --host 127.0.0.1 --port 5187 --strictPort
```

Open [Overview](http://127.0.0.1:5187/), [Agreements](http://127.0.0.1:5187/?view=agreements), [Warehouse API integration](http://127.0.0.1:5187/?view=details&id=126), [New agreement](http://127.0.0.1:5187/?view=create) or [Verify document](http://127.0.0.1:5187/?view=verify). Stop Vite with Ctrl+C. The regular application still uses `npm run dev`. The local font, vector mark and icons work offline.

## What to try

- Follow **View 3 agreements** to check the locks or **Review withdrawal** to inspect the claim on #123. Activity in Overview covers all of this wallet’s agreements. Open an entry to find the sender and transaction hash.
- Open #126 to review a delivery as the client. Expand a participant, SHA-256 digest or activity row and copy the full value. Compare #128 for provider consent, #127 for funding or cancellation, #125 for delivery and #124 for arbitration. Role filters change the list only.
- Compare #123 with #120, where both parties have withdrawn. IDs 117 to 123 show the six settlement routes and cancellation. Use **Look up public ID** for #116, #115 and #114 to see the delivery, review and dispute timeouts available to an unrelated wallet.
- On Verify document, Service-terms.pdf matches the selected record’s terms. Delivery.zip matches its registered delivery. Revised-copy.pdf illustrates a mismatch. No files are read.
- Try a zero amount or duplicate wallet in New agreement. Review valid details, then preview the wallet response. The wallet link opens independent connection examples. Selecting a result leaves all records unchanged.

The [fixtures](fixtures.ts) freeze time at 15 December 2026, 11:00 UTC. All 15 records, addresses, timestamps, wallet balances, transaction IDs and digest strings are fictional. Amounts use integer wei. The sample identifier generator has no cryptographic meaning. Use fictional inputs only. Search filters appear in the URL. Drafts live in memory. There is no wallet access, file hashing, backend or blockchain connection.

[Browser checks](../docs/testing-plan.md#interface-prototypes) · [Asset licenses](../docs/references.md#interface-assets) · [Historical concepts](../docs/evidence/interface/index.html)
