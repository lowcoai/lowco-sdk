# lowco-sdk

Official client SDKs for the [lowco](https://lowco.ai) platform services.

The repository is a **multi-module monorepo**: one folder per ecosystem (Go / npm / Python / Flutter / Android), and one sub-folder per backend product.

```
lowco-sdk/
├── go/
│   ├── lowcodb/        ← github.com/lowcoai/lowco-sdk/go/lowcodb
│   ├── agentx/         ← github.com/lowcoai/lowco-sdk/go/agentx
│   ├── workflow/       ← github.com/lowcoai/lowco-sdk/go/workflow
│   ├── integrations/   ← github.com/lowcoai/lowco-sdk/go/integrations
│   ├── flux/           ← github.com/lowcoai/lowco-sdk/go/flux
│   ├── docs/           ← github.com/lowcoai/lowco-sdk/go/docs
│   ├── engage/         ← github.com/lowcoai/lowco-sdk/go/engage   (server-side event tracking)
│   └── api/            ← github.com/lowcoai/lowco-sdk/go/api/v2   (generated from specs/lowco-api.json)
├── npm/
│   ├── lowcodb/        ← @lowcoai/lowcodb
│   ├── agentx/         ← @lowcoai/agentx
│   ├── workflow/       ← @lowcoai/workflow
│   ├── integrations/   ← @lowcoai/integrations
│   ├── flux/           ← @lowcoai/flux
│   ├── auth/           ← @lowcoai/auth      (React)
│   ├── engage/         ← @lowcoai/engage    (browser)
│   ├── docs/           ← @lowcoai/docs
│   ├── nodes/          ← @lowcoai/nodes     (write workflow nodes in code; CLI lowco-nodes)
│   ├── workflow-script/ ← @lowcoai/workflow-script (code workflows: the code node's ctx, types, local harness; CLI lowco-script)
│   └── api/            ← @lowcoai/api
├── python/
│   ├── lowcodb/        ← lowcoai-lowcodb       (import lowcoai.lowcodb)
│   ├── agentx/         ← lowcoai-agentx        (import lowcoai.agentx)
│   ├── workflow/       ← lowcoai-workflow      (import lowcoai.workflow)
│   ├── integrations/   ← lowcoai-integrations  (import lowcoai.integrations)
│   ├── flux/           ← lowcoai-flux          (import lowcoai.flux, asyncio)
│   ├── auth/           ← lowcoai-auth          (import lowcoai.auth)
│   ├── engage/         ← lowcoai-engage        (import lowcoai.engage)
│   ├── docs/           ← lowcoai-docs          (import lowcoai.docs)
│   └── api/            ← lowcoai-api           (import lowcoai.api)
├── flutter/
│   ├── lowcodb/        ← lowcoai_lowcodb       (pure Dart)
│   ├── agentx/         ← lowcoai_agentx        (pure Dart)
│   ├── workflow/       ← lowcoai_workflow      (pure Dart)
│   ├── integrations/   ← lowcoai_integrations  (pure Dart)
│   ├── flux/           ← lowcoai_flux          (pure Dart)
│   ├── auth/           ← lowcoai_auth          (Flutter)
│   ├── engage/         ← lowcoai_engage        (Flutter)
│   ├── docs/           ← lowcoai_docs          (pure Dart)
│   └── api/            ← lowcoai_api           (pure Dart)
├── android/
│   └── engage/         ← ai.lowco:engage       (Android library, Kotlin)
├── specs/lowco-api.json ← the Lowco API's OpenAPI document (tools/apigen generates the four api packages)
└── docs/
    ├── lowcodb.md       ← REST surface reference (language-agnostic)
    ├── workflow.md      ← REST surface reference (language-agnostic)
    ├── integrations.md  ← REST surface reference (language-agnostic)
    └── docs.md          ← REST surface reference (language-agnostic)
```

`agentx` is a single SDK covering three services – **agent-manager**, **agent-kb** and **agent-executor** – exposed as `client.Manager`, `client.KB` and `client.Executor` sub-clients (`client.manager` / `client.kb` / `client.executor` in Python and Dart) sharing one HTTP transport.

Each module is independent — you can `go get`, `npm install`, `pip install` or `dart pub add` a single product without pulling the others. The Python packages share the `lowcoai` namespace package, mirroring the `@lowcoai/` npm scope.

The Dart API clients are pure Dart (`package:http` / `web_socket_channel`), so they run in Flutter on iOS, Android, web and desktop as well as on the Dart VM. `lowcoai_auth` and `lowcoai_engage` are Flutter packages: auth drives the system browser and stores tokens in secure storage, engage persists device and session ids.

---

## Products

| Product        | Services covered                          | Go module                                               | npm package             | PyPI package           | pub.dev package        | Docs                                         |
| -------------- | ----------------------------------------- | ------------------------------------------------------- | ----------------------- | ---------------------- | ---------------------- | -------------------------------------------- |
| `lowcodb`      | lowcodb manager                           | `github.com/lowcoai/lowco-sdk/go/lowcodb`      | `@lowcoai/lowcodb`      | `lowcoai-lowcodb`      | `lowcoai_lowcodb`      | [docs/lowcodb.md](docs/lowcodb.md)           |
| `agentx`       | agent-manager · agent-kb · agent-executor | `github.com/lowcoai/lowco-sdk/go/agentx`       | `@lowcoai/agentx`       | `lowcoai-agentx`       | `lowcoai_agentx`       | [go/agentx/README.md](go/agentx/README.md)   |
| `workflow`     | workflow-orchestrator                     | `github.com/lowcoai/lowco-sdk/go/workflow`     | `@lowcoai/workflow`     | `lowcoai-workflow`     | `lowcoai_workflow`     | [docs/workflow.md](docs/workflow.md)         |
| `integrations` | integrations-manager                      | `github.com/lowcoai/lowco-sdk/go/integrations` | `@lowcoai/integrations` | `lowcoai-integrations` | `lowcoai_integrations` | [docs/integrations.md](docs/integrations.md) |
| `docs`         | document manager                          | `github.com/lowcoai/lowco-sdk/go/docs`         | `@lowcoai/docs`         | `lowcoai-docs`         | `lowcoai_docs`         | [docs/docs.md](docs/docs.md)                 |
| `api`          | Lowco API (PDF, render, OCR, Document AI, codes) | `github.com/lowcoai/lowco-sdk/go/api/v2` | `@lowcoai/api`          | `lowcoai-api`          | `lowcoai_api`          | [docs/api.md](docs/api.md)                   |
| `flux`         | flux realtime WebSocket                   | `github.com/lowcoai/lowco-sdk/go/flux`         | `@lowcoai/flux`         | `lowcoai-flux`         | `lowcoai_flux`         | [npm/flux/README.md](npm/flux/README.md)     |
| `auth`         | lowco OAuth (Authorization Code + PKCE)   | —                                                       | `@lowcoai/auth`         | `lowcoai-auth`         | `lowcoai_auth`         | [npm/auth/README.md](npm/auth/README.md)     |
| `engage`       | engage event tracking                     | `github.com/lowcoai/lowco-sdk/go/engage`       | `@lowcoai/engage`       | `lowcoai-engage`       | `lowcoai_engage`       | [npm/engage/README.md](npm/engage/README.md) |
| `nodes`        | workflow node libraries (code nodes)      | —                                                       | `@lowcoai/nodes`        | —                      | —                      | [npm/nodes/README.md](npm/nodes/README.md)   |
| `workflow-script` | code workflows (a code node's script)  | —                                                       | `@lowcoai/workflow-script` | —                   | —                      | [npm/workflow-script/README.md](npm/workflow-script/README.md) |

Every package has its own README with the full surface (`python/<product>/README.md`, `flutter/<product>/README.md`). `engage` also ships a native Android library, `ai.lowco:engage` ([android/engage/README.md](android/engage/README.md)).

Every engage SDK takes the same credentials: an `lc_…` API key is sent as `X-Api-Key` and any other token as `Authorization: Bearer`; `orgId` is required (`X-Org-Id`), and the optional `appId` selects the engage app (`X-Engage-App-Id`, the org's default app when absent).

> Future products will follow the same `go/<product>` + `npm/<product>` + `python/<product>` + `flutter/<product>` pattern.

---

## Quick start

### Go

```bash
go get github.com/lowcoai/lowco-sdk/go/lowcodb
```

```go
import lowcodb "github.com/lowcoai/lowco-sdk/go/lowcodb"

client, _ := lowcodb.NewClient("<token-or-api-key>",
    lowcodb.WithOrgID("org_123"),
)
bases, _ := client.ListBases(ctx, nil)
```

See [go/lowcodb/README.md](go/lowcodb/README.md).

```bash
go get github.com/lowcoai/lowco-sdk/go/agentx
```

```go
import "github.com/lowcoai/lowco-sdk/go/agentx"

client, _ := agentx.NewClient("<token-or-api-key>",
    agentx.WithOrgID("org_123"),
)
agents, _ := client.Manager.ListAgents(ctx, nil)
kbs,    _ := client.KB.ListKnowledgeBases(ctx, nil)
resp,   _ := client.Executor.SendMessage(ctx, "agent_abc", params)
```

See [go/agentx/README.md](go/agentx/README.md).

```bash
go get github.com/lowcoai/lowco-sdk/go/workflow
```

```go
import "github.com/lowcoai/lowco-sdk/go/workflow"

client, _ := workflow.NewClient(workflow.Config{
    Token: "<token-or-api-key>",
    OrgID: "org_123",
})
workflows, _ := client.Workflows.List(ctx, nil)
```

See [go/workflow/README.md](go/workflow/README.md).

```bash
go get github.com/lowcoai/lowco-sdk/go/integrations
```

```go
import "github.com/lowcoai/lowco-sdk/go/integrations"

client, _ := integrations.NewClient(integrations.Config{
    Token: "<token-or-api-key>",
    OrgID: "org_123",
})
apps, _ := client.Applications.List(ctx, nil)
result, _ := client.Actions.Run(ctx, "action_123", integrations.RunActionRequest{
    CredentialID: "conn_456",
    InputBody:    map[string]any{"to": "alice@example.com"},
})
```

See [go/integrations/README.md](go/integrations/README.md).

```bash
go get github.com/lowcoai/lowco-sdk/go/docs
```

```go
import "github.com/lowcoai/lowco-sdk/go/docs"

client, _ := docs.NewClient(docs.Config{
    Token: "<token-or-api-key>",
    OrgID: "org_123",
})
bucket, _ := client.Buckets.Get(ctx)
items, _ := client.Folders.List(ctx, bucket.Name, nil)
file, _ := client.Files.Upload(ctx, bucket.Name,
    docs.UploadFile{FileName: "q3.pdf", Data: data},
    &docs.FileUploadOptions{ParentID: "reports"},
)
url, _ := client.Files.DownloadURL(ctx, bucket.Name, "reports/q3.pdf") // short-lived signed URL
```

See [go/docs/README.md](go/docs/README.md).

```bash
go get github.com/lowcoai/lowco-sdk/go/engage
```

```go
import "github.com/lowcoai/lowco-sdk/go/engage"

client, _ := engage.NewClient(engage.Config{
    APIKey: "lc_…",    // X-Api-Key; any other token goes as Authorization: Bearer
    OrgID:  "org_123",
    AppID:  "app_123", // optional: the org's default app when empty
})
_ = client.Track(ctx, "signup_completed", engage.Metadata{"plan": "pro"},
    &engage.EventOptions{UserID: "user_123"})
```

See [go/engage/README.md](go/engage/README.md).

### npm

```bash
npm install @lowcoai/lowcodb
```

```ts
import { LowcodbClient } from "@lowcoai/lowcodb";

const client = new LowcodbClient({
  token: "<token-or-api-key>",
  orgId: "org_123",
});

const bases = await client.listBases();
```

See [npm/lowcodb/README.md](npm/lowcodb/README.md).

```bash
npm install @lowcoai/agentx
```

```ts
import { AgentxClient } from "@lowcoai/agentx";

const client = new AgentxClient({
  token: "<token-or-api-key>",
  orgId: "org_123",
});

const agents = await client.Manager.listAgents();
const kbs = await client.KB.listKnowledgeBases();
const resp = await client.Executor.sendMessage("agent_abc", params);
```

See [npm/agentx/README.md](npm/agentx/README.md).

```bash
npm install @lowcoai/workflow
```

```ts
import { WorkflowClient } from "@lowcoai/workflow";

const client = new WorkflowClient({
  token: "<token-or-api-key>",
  orgId: "org_123",
});

const workflows = await client.workflows.list();
```

See [npm/workflow/README.md](npm/workflow/README.md).

```bash
npm install @lowcoai/integrations
```

```ts
import { IntegrationsClient } from "@lowcoai/integrations";

const client = new IntegrationsClient({
  token: "<token-or-api-key>",
  orgId: "org_123",
});

const apps = await client.applications.list();
const result = await client.actions.run("action_123", {
  credentialId: "conn_456",
  inputBody: { to: "alice@example.com" },
});
```

See [npm/integrations/README.md](npm/integrations/README.md).

```bash
npm install @lowcoai/docs
```

```ts
import { readFile } from "node:fs/promises";
import { DocsClient } from "@lowcoai/docs";

const client = new DocsClient({
  token: "<token-or-api-key>",
  orgId: "org_123",
});

const bucket = (await client.buckets.get()).name!;
const items = await client.folders.list(bucket);
const file = await client.files.upload(
  bucket,
  { data: await readFile("q3.pdf"), fileName: "q3.pdf" },
  { parentId: "reports" },
);
const url = await client.files.downloadUrl(bucket, "reports/q3.pdf"); // server runtimes only
```

See [npm/docs/README.md](npm/docs/README.md).

### Python

Python 3.10+. Every HTTP product ships a sync client and an asyncio twin (`LowcodbClient` / `AsyncLowcodbClient`, …) with the same methods, built on httpx.

```bash
pip install lowcoai-lowcodb
```

```python
from lowcoai.lowcodb import LowcodbClient

with LowcodbClient("<token-or-api-key>", org_id="org_123") as client:
    bases = client.list_bases()
    rows = client.list_records("app_crm", "leads", filter="status='open'", size=50)
```

```python
from lowcoai.agentx import AsyncAgentxClient

async with AsyncAgentxClient("<token-or-api-key>", org_id="org_123") as client:
    agents = await client.manager.list_agents()
    async for event in client.executor.stream_message("agent_abc", params):
        print(event.data)
```

```python
from lowcoai.workflow import WorkflowClient
from lowcoai.integrations import IntegrationsClient

workflows = WorkflowClient("<token-or-api-key>", org_id="org_123").workflows.list()
apps = IntegrationsClient("<token-or-api-key>", org_id="org_123").applications.list()
```

```python
from lowcoai.docs import DocsClient

with DocsClient("<token-or-api-key>", org_id="org_123") as client:
    bucket = client.buckets.get()["name"]
    items = client.folders.list(bucket)
    with open("q3.pdf", "rb") as f:
        file = client.files.upload(bucket, ("q3.pdf", f), parent_id="reports")
    url = client.files.download_url(bucket, "reports/q3.pdf")
```

```python
from lowcoai.flux import FluxClient

async with FluxClient("<token-or-api-key>", "org_123") as flux:
    channel = await flux.subscribe("channel:<schema>", events=["messages.*"])
    channel.bind("messages.insert", lambda data, msg: print(data))
```

`lowcoai-auth` (PKCE authorize URL, code exchange, refresh) and `lowcoai-engage` (server-side event tracking) are the server-side counterparts of the browser packages. See `python/<product>/README.md`.

### Dart / Flutter

```bash
dart pub add lowcoai_lowcodb   # or: flutter pub add lowcoai_lowcodb
```

```dart
import 'package:lowcoai_lowcodb/lowcoai_lowcodb.dart';

final client = LowcodbClient(token: '<token-or-api-key>', orgId: 'org_123');
final bases = await client.listBases();
final rows = await client.listRecords('app_crm', 'leads', const ListParams(size: 50));
```

```dart
import 'package:lowcoai_agentx/lowcoai_agentx.dart';

final agentx = AgentxClient(token: '<token-or-api-key>', orgId: 'org_123');
final agents = await agentx.manager.listAgents();
await for (final event in agentx.executor.streamMessage('agent_abc', params)) {
  print(tryParseMessage(event));
}
```

```dart
import 'package:lowcoai_flux/lowcoai_flux.dart';

final flux = FluxClient(token: '<token-or-api-key>', orgId: 'org_123')..connect();
flux.subscribe('channel:<schema>', events: ['messages.*']).bind('messages.insert', (data, msg) => print(data));
```

```dart
import 'package:lowcoai_docs/lowcoai_docs.dart';

final client = DocsClient(token: '<token-or-api-key>', orgId: 'org_123');
final bucket = (await client.buckets.get()).name!;
final items = await client.folders.list(bucket);
final file = await client.files.upload(
    bucket, UploadFile(bytes: await File('q3.pdf').readAsBytes(), fileName: 'q3.pdf'),
    parentId: 'reports');
final url = await client.files.downloadUrl(bucket, 'reports/q3.pdf'); // not on Flutter web
```

In Flutter apps, `lowcoai_auth` provides `LowcoAuth` (a `ChangeNotifier`), `LowcoAuthProvider` and `WithAuthenticationRequired` for the lowco PKCE login. `lowcoai_engage` provides `LowcoAnalytics.instance` and a `LowcoAnalyticsObserver` for automatic screen views. See `flutter/<product>/README.md`.

### Android

```kotlin
implementation("ai.lowco:engage:0.1.0")
```

```kotlin
LowcoAnalytics.init(this, EngageConfig(apiKey = "lc_…", orgId = "org_123", appId = "app_123", autoTrack = true))
LowcoAnalytics.track("signup_completed", mapOf("plan" to "pro"))
```

See [android/engage/README.md](android/engage/README.md).

---

## Adding a new product to this SDK

1. Create `go/<product>/` with its own `go.mod` (module path `github.com/lowcoai/lowco-sdk/go/<product>`).
2. Create `npm/<product>/` with its own `package.json` (name `@lowcoai/<product>`).
3. Create `python/<product>/` with its own `pyproject.toml` (distribution `lowcoai-<product>`, package `src/lowcoai/<product>/` — no `src/lowcoai/__init__.py`, it is a namespace package) and matching sync + async clients.
4. Create `flutter/<product>/` with its own `pubspec.yaml` (name `lowcoai_<product>`), pure Dart unless it needs Flutter plugins.
5. Add a `docs/<product>.md` REST reference (or link to the package README).
6. Register it in the table above.

Per-product modules keep dependency surface area small and let consumers upgrade products independently. `python/lowcodb` and `flutter/lowcodb` are the reference layouts to copy.

---

## Development

Each package is self-contained; run its checks from its own folder.

| Ecosystem | Checks |
| --------- | ------ |
| Go        | `go vet ./... && go test ./...` |
| npm       | `npm install && npm run typecheck && npm run build` (`npm/nodes` and `npm/workflow-script`: `npm test`, which also checks their copies of the workflow engine's SDK) |
| Python    | `pip install -e ".[dev]"`, then `pytest`, `ruff check .`, `ruff format --check .`, `mypy src tests` |
| Dart      | `dart pub get && dart format --set-exit-if-changed . && dart analyze && dart test` |
| Flutter   | `flutter pub get && dart format --set-exit-if-changed . && flutter analyze && flutter test` (`flutter/auth`, `flutter/engage`) |
| Android   | `./gradlew testDebugUnitTest` (needs an Android SDK: `ANDROID_HOME` or `local.properties`) |

---

## Releasing SDKs

The step-by-step runbook (setup, version bumps, troubleshooting) is [docs/releasing.md](docs/releasing.md). `make release-plan`, `make release-check` and `make release` run the script below from a virtualenv with `build` and `twine`.

Run the release script from the repository root with Python 3.11 or newer.

```sh
./scripts/publish-packages.py --dry-run
./scripts/publish-packages.py --check
./scripts/publish-packages.py --publish
```

`--dry-run` checks which versions are already available and reports what is ready or blocked. `--check` also builds and validates pending releases. `--publish` requires a clean, committed checkout and uploads the pending versions after the checks pass. Repeat `--only` to select ecosystems or package paths, for example `--only npm --only python/engage`.

- Set the intended versions in the npm, Python, Dart/Flutter, and Android package manifests before releasing. Update `ios/engage/CHANGELOG.md` for Swift. Published versions are skipped, and npm prereleases use the `next` tag.
- Supply an explicit stable version for each changed Go module with `--go-version go/engage VERSION`. Go and Swift tags point to `public/main`, so sync the corresponding source and the root Swift manifest to the public mirror before tagging. If your clone needs the remote, run `git remote add public https://github.com/lowcoai/lowco-sdk.git`. The script pushes only the release tags.
- Configure npm registry access, install `build` and `twine` in the Python environment and configure PyPI credentials, and authenticate the Dart or Flutter CLI with pub.dev. For Android, use the [Maven Central setup](android/engage/README.md#releasing).
- Pending releases of the four generated API packages run the compatibility and generated-source checks. The script uses the sibling `lowco-api` checkout by default. Use `--lowco-api PATH` to point at a different checkout.

If an upload fails, correct the error and rerun the same command. Maven Central can take time to index a successful deployment. Check the Central Portal status before retrying an interrupted Android upload.

---

## Repository conventions

- Every SDK targets the fixed API host `https://api.lowco.ai` (`wss://api.lowco.ai/v1/ws` for flux) — base URLs are not configurable.
- Every SDK authenticates with a required user token or API key sent as `Authorization: Bearer <value>`; user identity is derived from the token, so there is no `X-User-Id` header.
- Org scoping uses the `X-Org-Id` header — never query params.
- Every SDK speaks its service's enveloped JSON response shape (`{ success, data, error, message }`; `{ status, data }` for docs) and unwraps `data` for the caller.
- Errors surface as a typed exception (`*RequestError` / `*Error` class; `…Exception` in Dart) with `statusCode`, `message`, `code`, and the raw body for debugging.
- Method names mirror the controller verbs in the corresponding service so the SDKs and server stay in lockstep (snake_case in Python, lowerCamelCase in Dart).
- Wire payloads keep the server's field names in every language: TypedDicts with camelCase keys in Python, model classes with `fromJson` / `toJson` (nulls omitted) in Dart.

NPM packages — `@lowcoai/lowcodb`, `@lowcoai/agentx`, `@lowcoai/workflow`, `@lowcoai/integrations`, `@lowcoai/docs`, `@lowcoai/flux`, `@lowcoai/auth`, `@lowcoai/engage`, `@lowcoai/nodes`, `@lowcoai/workflow-script`.

PyPI packages — `lowcoai-lowcodb`, `lowcoai-agentx`, `lowcoai-workflow`, `lowcoai-integrations`, `lowcoai-docs`, `lowcoai-flux`, `lowcoai-auth`, `lowcoai-engage`.

pub.dev packages — `lowcoai_lowcodb`, `lowcoai_agentx`, `lowcoai_workflow`, `lowcoai_integrations`, `lowcoai_docs`, `lowcoai_flux`, `lowcoai_auth`, `lowcoai_engage`.

Maven (Android) — `ai.lowco:engage`.
