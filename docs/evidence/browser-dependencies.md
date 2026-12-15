# Browser dependency exposure

**Initial assessment, 15 December 2026.** The [contract security assessment](contract-security-assessment.md#compiler-and-dependency-review) counted npm package findings. They concern software running on the development host or in a future browser build. They do not establish a Solidity defect. Browser integration still requires a focused assessment.

## Confirmed observations

With npm 10.9.8 and the unchanged [lockfile](../../package-lock.json), read-only registry queries returned the following results. Affected package entries include dependants. Counts can change with the registry.

| Scope and command | Critical | High | Moderate | Low | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Entire workspace, `npm audit --json` | 13 | 62 | 40 | 17 | 132 |
| Browser workspace without development dependencies, `npm audit --workspace @accord/frontend --omit=dev --json` | 0 | 19 | 0 | 0 | 19 |

- The [root development dependencies](../../package.json) include Truffle 5.11.5, Ganache 7.9.2 and solc 0.8.30. The root Web3.js 1.10.0 installation is marked development-only. Examples of critical paths include Truffle's interface adapter and its nested elliptic, Ganache's nested pbkdf2 and webpack, and legacy request, form-data and tar tooling. They were absent from the browser probes. Isolate the host, keep RPC on loopback and use disposable accounts and trusted artifacts. Development-only status still leaves installation and tool execution risks.
- The [frontend manifest](../../frontend/package.json) pins Web3.js 4.16.0 separately. In the production-scope audit, Zod 3.25.76 was the only package with a direct advisory. The other 18 entries were propagated through abitype and Web3 packages, including web3-validator, web3-eth-abi, web3-eth-contract, web3-core, web3-utils and web3 itself. React and React DOM had no entries in that result. The two counts overlap and must not be added or subtracted to classify exposures.
- The registry identifies [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) as high severity, covering Zod below 4.6.6 and memory exhaustion during oversized constrained collection validation. The lock records web3-validator 2.0.6 depending on Zod ^3.21.4 and abitype 0.7.1 declaring a Zod 3 peer. A direct cross-major override would bypass declared compatibility.
- The installed `web3-validator/lib/esm/validator.js` imports Zod, constructs array validators with optional minimum and maximum item counts, uses tuple handling for certain schemas and calls `safeParse`. There is a plausible validation path. Whether a specific Accord action reaches a vulnerable constrained collection with uncontrolled size remains unresolved.

### Bundle evidence

A disposable offline installation used Vite 7.3.8's build API in the frontend directory with configuration discovery off, no minification, no writes and strict entry signatures. Inspecting Rollup module entries with positive rendered length gave 25 modules for `index.html`, without Web3, abitype or Zod. A separate all-export probe with `node_modules/web3/lib/esm/index.js` as input retained 367 modules including Zod v3 types, the validator, abitype, ABI, contract, accounts, ENS, personal and HTTP/WebSocket modules. The probe neither instantiated Web3 nor sent RPC requests. It tests inclusion under broad imports. It does not predict the eventual adapter's exact bundle or demonstrate exploitation. The separate mockup build also excludes Web3 and Zod.

## Application bundle

On 2026-12-15, `npm run build` produced the React application with the pinned Vite 7.3.8. A second build from the repository root used Vite's JavaScript API with `root: "frontend"` and `build.write: false`. Both JavaScript chunks matched their on-disk counterparts byte for byte. The inspection counted Rollup module entries with positive rendered length and checked the emitted code for Web3, abitype and Zod identifiers.

| JavaScript chunk | Bytes | Rendered modules | Third-party packages |
| --- | ---: | ---: | --- |
| Application entry | 238,538 | 39 | React, React DOM and Scheduler |
| Dynamically imported simulation | 8,361 | 3 | None |

Neither chunk included Web3.js, web3-validator, abitype, Zod, Truffle or Ganache. Playwright observed no off-origin requests in the [application checks](../testing-plan.md#frontend-application). The simulator ships as a separate chunk and the built entry requires explicit opt-in before using it. Real provider data, file bytes and signing requests were outside the test.

The manifests and lockfile are unchanged. The 132 workspace and 19 frontend findings above are earlier overlapping audit results. Bundle inspection does not resolve installed-package advisories. Reassess the exact adapter, decoder paths and provider inputs before enabling live operation.

## Expected use and remaining work

| Surface | Expected use and proposed controls before integration |
| --- | --- |
| Contract calls and decoding | The reviewed ABI has scalar write arguments and a fixed record shape with a dynamic title. Expect argument checks and decoding through Web3. Accept only the approved ABI and verified deployment. Bound input lengths before parsing, validate addresses, digest sizes, uint256 values and timestamps. Reject unexpected collection and tuple shapes before expensive processing where the provider permits. |
| Log queries and provider data | RPC results, batches, log topics, receipts and event histories can contain collections. Bound block ranges, page sizes, concurrency, retries and retained history. Cap response sizes where possible. An injected provider may allocate a response before application code sees it. Treat that boundary separately. |
| Titles and files | Set a documented UTF-8 byte budget for new titles and isolate malformed or oversized titles per row. The contract has no corresponding application limit. Check file size before reading bytes for local SHA-256. File bytes have no reason to enter Web3. The mockup's sample field limits are illustrative. |
| Signing and optional features | MetaMask would authorize transactions. Accord needs no imported private keys, local signing, ENS lookup, personal RPC, IPC or separate WebSocket endpoint. Avoid invoking those features. Unused features can still ship through broad imports. |

Before enabling live inputs, inspect the precise production bundle and actual validation schemas for each read, write, event and error path. Establish numeric resource budgets with normal, bounded fixtures and browser memory measurements. Review maintained compatible fixes, dependency constraints and any remaining risk before changing the pins. Recheck with the locked toolchain and obtain approval for any migration. No forced fixes, package upgrades, stress tests, live provider calls or browser security clearance occurred here.
