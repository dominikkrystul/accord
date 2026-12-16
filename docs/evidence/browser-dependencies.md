# Browser dependency exposure

**Initial assessment, 15 December 2026.** The [contract security assessment](contract-security-assessment.md#compiler-and-dependency-review) counted npm package findings. They concern software running on the development host or in a future browser build. They do not establish a Solidity defect. The live build assessment below records the browser exposure.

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

### Historical bundle probes

A disposable offline installation used Vite 7.3.8's build API in the frontend directory with configuration discovery off, no minification, no writes and strict entry signatures. Inspecting Rollup module entries with positive rendered length gave 25 modules for `index.html`, without Web3, abitype or Zod. A separate all-export probe with `node_modules/web3/lib/esm/index.js` as input retained 367 modules including Zod v3 types, the validator, abitype, ABI, contract, accounts, ENS, personal and HTTP/WebSocket modules. The probe neither instantiated Web3 nor sent RPC requests. It tests inclusion under broad imports. It does not predict the eventual adapter's exact bundle or demonstrate exploitation. The separate mockup build also excludes Web3 and Zod.

### Historical simulation build

On 2026-12-15, `npm run build` produced the React application with the pinned Vite 7.3.8. A second build from the repository root used Vite's JavaScript API with `root: "frontend"` and `build.write: false`. Both JavaScript chunks matched their on-disk counterparts byte for byte. The inspection counted Rollup module entries with positive rendered length and checked the emitted code for Web3, abitype and Zod identifiers.

| JavaScript chunk | Bytes | Rendered modules | Third-party packages |
| --- | ---: | ---: | --- |
| Application entry | 238,538 | 39 | React, React DOM and Scheduler |
| Dynamically imported simulation | 8,361 | 3 | None |

Neither chunk included Web3.js, web3-validator, abitype, Zod, Truffle or Ganache. Playwright observed no off-origin requests in the [application checks](../testing-plan.md#frontend-application). The simulator ships as a separate chunk and the built entry requires explicit opt-in before using it. Real provider data, file bytes and signing requests were outside the test.

At that checkpoint the manifests and lockfile were unchanged. The counts above overlap.

## Application bundle

The refreshed npm audit on 15 December 2026 returned 132 workspace entries and 19 frontend entries. Zod 3.25.76 was the only frontend package with its own advisory, with 18 dependent entries. The current frontend imports the already locked Web3.js ABI 4.4.1 and utility 4.3.3 modules directly. Their explicit declarations leave every resolved version unchanged. The Vite build was re-created with `build.write: false`. Its emitted JavaScript matched the corresponding on-disk files byte for byte.

| JavaScript chunk | Bytes | Rendered modules | Exposure |
| --- | ---: | ---: | --- |
| Application entry | 243,446 | 40 | React, React DOM and Scheduler. |
| Live adapter | 128,661 | 72 | Web3.js ABI, utility and validator code, abitype and seven Zod v3 modules. |

The build excludes the development simulation, Ganache, Truffle, Web3.js contract and account managers and its HTTP/WebSocket providers. The exact installed Zod release remains affected. This assessment covers the application's reachable paths under a trusted local test environment.

### Interface update, 16 December 2026

The production build and an in-memory Vite rebuild matched byte for byte. The application entry grew by 4,424 bytes to 247,870 bytes across the same 40 rendered modules. CSS grew from approximately 24.03 kB to 30,269 bytes. The live adapter remained at 128,661 bytes and 72 rendered modules, including the same seven Zod v3 modules. The simulation remained excluded. The manifests and lockfile did not change. This was a bundle comparison only. The 15 December registry findings still apply to the local-use decision.

### Reachability and bounds

| Surface | Observed path and controls |
| --- | --- |
| Zod constrained collections | The installed validator builds Zod array and tuple schemas and calls `safeParse`. Accord uses the ABI module's direct function encoder, parameter decoder and log decoder, along with the Keccak helper. ABI schemas exactly match the trusted compiled ABI fingerprint. The agreement output has a single fixed tuple with bounded text, and input arguments and event parameters use fixed shapes and scalar fields. No application path supplies a user-sized collection to the affected schema. |
| RPC JSON and logs | Ganache reads target fixed loopback HTTP with request timeouts and a 192 KiB streamed response limit before JSON parsing. Both event page ranges and transaction retention are capped, and event topics, data and metadata are validated before decoding. MetaMask can still allocate a response before the page sees it. Accord checks the wallet's account list, chain and relevant block responses, and leaves signing to the extension. |
| Title and file input | New titles are bounded to 512 UTF-8 bytes. Agreement ABI payload length and title offset are checked before dynamic decoding. Each picker reads at most one file at a time, with a 16 MiB limit, keeping only the latest queued selection. File bytes go to Web Crypto. |
| Local signing flow | Accord sends only the approved write selector, arguments, sender and optional exact funding value through MetaMask. Deployment keys stay outside the browser application. The localhost JSON-RPC client does not sign or invoke development time-control methods. |

A supported fix within the installed Zod 3 dependency range was unavailable in the registry result. The reported top-level resolution would change Web3.js, and overriding Zod to 4.6.6 would cross declared compatibility. The adapter uses the bounded ABI paths above without a forced upgrade. The advisories remain open for broader deployment or untrusted input. Browser integration uses trusted local Ganache and disposable wallets only.
