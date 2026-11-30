# Releasing the SDKs

`scripts/publish-packages.py` publishes every package in this repository. It finds each package's version, asks the registry whether that version already exists, builds and checks the pending ones, uploads them, and pushes the Go and Swift tags. The `make` targets below run it from a throwaway virtualenv that has `build` and `twine`, so you don't need to install anything into your own Python.

```sh
make release-plan    # what is pending, skipped, or blocked (no side effects)
make release-check   # also builds, packs and validates every pending package
make release         # publishes the pending packages and pushes the Go/Swift tags
```

Pass `ONLY` to limit a run to some ecosystems or package paths, and `GO_VERSIONS` to give a changed Go module its new version:

```sh
make release-check ONLY="npm python/engage"
make release ONLY=go GO_VERSIONS="go/engage=0.3.0 go/flux=0.1.2"
```

You can also call the script directly with any Python 3.11+ that has `build` and `twine`: `./scripts/publish-packages.py --dry-run | --check | --publish [--only X] [--go-version go/X VERSION]`.

## Where each package goes

| Ecosystem | Published to | Name | Set the version in |
| --------- | ------------ | ---- | ------------------ |
| npm | npmjs.com | `@lowcoai/<name>` | `package.json` and `package-lock.json` |
| Python | PyPI | `lowcoai-<name>` | `pyproject.toml` and `__version__` in `src/lowcoai/<name>/__init__.py` |
| Dart / Flutter | pub.dev | `lowcoai_<name>` | `pubspec.yaml`; also `CHANGELOG.md` and the install line in `README.md` |
| Go | tag `go/<name>/vX.Y.Z` on the public mirror | `github.com/lowcoai/lowco-sdk/go/<name>` | `GO_VERSIONS` / `--go-version` at release time |
| Swift | tag `vX.Y.Z` on the public mirror | `LowcoEngage` (root `Package.swift`) | the top `## X.Y.Z` heading of `ios/engage/CHANGELOG.md` |
| Android | Maven Central | `ai.lowco:engage` | `version` in `android/engage/build.gradle.kts` |

Packages marked `"private": true` (npm) or `publish_to: none` (pub) are never published.

## One-time setup

| For | Do this | Check it with |
| --- | ------- | ------------- |
| npm | `npm login` with an account that can publish to the `@lowcoai` scope. Saved tokens expire; a `401 Unauthorized` means log in again. | `npm whoami` |
| PyPI | An API token in `~/.pypirc` under `[pypi]` (`username = __token__`), or `TWINE_USERNAME` / `TWINE_PASSWORD`. | `make release-check ONLY=python` |
| pub.dev | `dart pub login` with an account that is an uploader of the `lowcoai_*` packages. | `dart pub publish --dry-run` in a package |
| Go, Swift | Push access to `https://github.com/lowcoai/lowco-sdk`, added as the `public` remote: `git remote add public https://github.com/lowcoai/lowco-sdk.git`. | `git ls-remote public` |
| Android | Central Portal user token and a published GPG key in your user Gradle properties: see [android/engage/README.md](../android/engage/README.md#releasing). Also an Android SDK and a JDK. | `make release-check ONLY=android` |
| Tooling | Python 3.11+, Node 20+, the Dart and Flutter SDKs, Go, and Xcode (for `swift test`), as needed for what you release. | |

A release of one of the four generated API packages (`*/api`) also runs the API compatibility gate, which reads a `lowco-api` checkout next to this repository. Point it somewhere else with `LOWCO_API=/path/to/lowco-api` (for `make`) or `--lowco-api PATH` (for the script).

## Release steps

1. **See what is pending.** Run `make release-plan`. Each package prints one line:
   - `PLAN`: this version is not on the registry yet and will be published.
   - `SKIP`: this version is already published.
   - `BLOCKED`: a Go or Swift module can't be tagged yet; the line says why. Usually it has changed since its last tag and needs a version (`GO_VERSIONS`), or its source isn't on the public mirror yet.

2. **Look for changes the plan can't see.** `SKIP` only means the version exists; it does not mean the published package matches the code here. For each package you changed, compare its last commit with the publish date, and bump the version if there are commits after it:

   ```sh
   git log -1 --format=%cI -- npm/engage           # last change
   npm view @lowcoai/engage time --json            # npm publish times
   curl -s https://pypi.org/pypi/lowcoai-engage/json | python3 -c "import json,sys; print(json.load(sys.stdin)['urls'][0]['upload_time_iso_8601'])"
   curl -s https://pub.dev/api/packages/lowcoai_engage | python3 -c "import json,sys; print(json.load(sys.stdin)['latest']['published'])"
   ```

   Go and Swift don't need this check: the plan compares their source with the tagged commit.

3. **Bump the versions** in the files listed above. Follow semver. While a package is 0.x, new features bump the minor version and fixes bump the patch version. After changing an npm version, refresh its lockfile with `npm install --package-lock-only --ignore-scripts`. Every npm package needs a committed `package-lock.json`, because the script installs with `npm ci`. Add a changelog entry wherever the package keeps one. A version with a hyphen, such as `1.0.0-beta.1`, goes to npm under the `next` tag instead of `latest`.

4. **Commit on `main` and push it to both remotes:**

   ```sh
   git push origin main
   git push public main
   ```

   Go and Swift tags point at `public/main`, so that push has to happen before they can be tagged. It also keeps the repository links in the published package pages up to date. The public mirror is world-readable, so check what you are pushing.

5. **Validate:** `make release-check`. This runs `npm ci`, `prepublishOnly` and `npm pack` for npm; `python -m build` and `twine check --strict` for Python; `pub publish --dry-run` for Dart and Flutter; `go test` and `swift test` for the modules being tagged; and a local Maven build for Android. Nothing is uploaded.

6. **Publish:** `make release`. The checkout must be clean and committed, and must stay on the same commit until the run finishes. Packages upload one at a time. The Go and Swift tags are pushed together at the end in one atomic push.

7. **Verify:** run `make release-plan` again. Everything you released should now be `SKIP`. Install one package from each registry in a scratch project if you want to be sure. Downstream projects that pin these Go modules need a `go get` / `go mod tidy` to pick up the new tags.

## If something goes wrong

- **A run stops partway.** Fix the cause and run the same command again. Packages that went out now show `SKIP`, and PyPI uploads use `--skip-existing`.
- **`401 Unauthorized` from npm.** Your npm token has expired. Run `npm login`.
- **`429 Too many new projects created` from PyPI.** PyPI limits how many new projects one account can create in a short time. After four new `lowcoai-*` projects in a row, the fifth was refused for a couple of hours. Uploads to existing projects are not affected. Spread first releases of new Python packages over several days.
- **`npm ci` says it needs a package-lock.json.** Run `npm install --package-lock-only --ignore-scripts` in that package and commit the lockfile.
- **A Go or Swift module is `BLOCKED` with "sync … to public/main".** Push `main` to the `public` remote (step 4), then run again.
- **Maven Central doesn't show the release yet.** Central can take a while to index a deployment. Check its status in the Central Portal before you retry.

## What can't be undone

- **npm:** a version number can never be used again, even after it's unpublished. Unpublishing is only allowed for 72 hours after publishing.
- **PyPI:** you can delete or yank a release, but you can't upload the same version again.
- **pub.dev:** publishing is permanent. A version can be retracted within 7 days, but it is never deleted.
- **Go:** the Go module proxy caches a tag the first time anyone fetches it. Don't move or delete a published tag. Release a new version instead.
- **Maven Central:** releases are permanent.

When you're unsure, run `make release-check` first. It does everything except upload.
