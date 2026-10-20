# CIM Assure

Incremental modernization of the supplied CIM Assure v2.177.2 evaluation build for the capstone project.

## Repository layout

| Folder | Purpose |
| --- | --- |
| `baseline/` | Unmodified supplied application, provenance, and SHA-256 |
| `src/` | Working application: HTML shell, stylesheet, main script, findings filter, export utilities, CSV parser, XML workflow objects, and XML/XSD/Schematron parser classes |
| `tests/` | Baseline/source integrity, filtering, CSV/export tests, and supplied dataset browser regression |
| `docs/` | Sprint checklist, change notes, and browser smoke-test steps |

## Run locally

From the repository root, with Node.js 22 or newer:

```sh
npm start
```

Open [the prototype walkthrough](http://127.0.0.1:8766/). It links to the application, the three supplied example files, the original baseline and the browser regression. Stop the server with Ctrl+C.

If the port is occupied, use `npm start -- --port 8767`. The server listens only on `127.0.0.1`; it serves the application and demo resources without exposing repository metadata or accepting uploads. No package installation or build step is needed.

The existing Python option remains available: `python -m http.server 8766 --bind 127.0.0.1`, then open `/demo/` or `/src/` directly. Unlike the prototype launcher, Python serves the entire repository directory.

The baseline's external Leaflet, proj4, and Lucide CDN dependencies remain, so this is not a newly verified offline distribution. Use HTTP for consistent browser behavior.

## Check changes

With Node.js 22 or newer:

```sh
npm run check
npm test
```

Tests use Node's built-in runner and have no npm dependencies. GitHub Actions runs the same commands on pushes and pull requests.

## XML vertical slice

The current bounded workflow is **open XML + XSD + Schematron → validate → review/filter findings → export JSON/CSV**. An object-oriented coordinator composes the existing engines. See [scope, UML and acceptance checks](docs/xml-vertical-slice.md). Most existing application code is reused.

## First modernization

The original single HTML file is preserved under `baseline/`. In `src/`, the stylesheet and main application script are separate files; findings filtering is extracted behind an explicit interface and tested against the original. Search now reads updated finding values without mutating findings with a cached search string. The validation engine, RDF worker, rule packs, evaluation checks, and visual design are preserved.

See [current architecture](docs/current-architecture.md), [export extraction](docs/export-extraction.md), [CSV extraction](docs/csv-extraction.md), and [dataset regression instructions](tests/fixtures/risk-results/README.md).

See [modernization notes](docs/modernization.md) and the [reproducible smoke test](docs/smoke-test.md). This is an initial modularization, not a full framework migration or a completed production release.

See [parser extraction](docs/parser-extraction.md) for parser classes and automated browser coverage.

## Team workflow

Use a short-lived branch for each task and submit changes through a pull request. Describe the change and provide relevant verification evidence. Request a teammate's review before merging. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Sprint 2

See the [starting checklist](docs/sprint-2-start.md) for the proposed first milestone.

## Materials

The supplied application is proprietary to Surveying And Mapping, LLC (SAM). Its original evaluation notice and December 31, 2026 expiry are retained. Keep personal resumes, signatures, credentials, and generated working drafts out of commits.

No open-source license has been selected; this repository does not grant a license to sponsor materials.
