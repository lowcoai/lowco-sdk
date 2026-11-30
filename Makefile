# Lowco API SDKs (docs/api.md). The other products are built per package.

LOWCO_API ?= ../lowco-api
APIGEN := cd tools/apigen && go run .

.PHONY: api-gen api-check api-compat api-sync api-test

# Generate the four SDK sources from specs/lowco-api.json.
api-gen:
	$(APIGEN) -root ../.. -spec ../../specs/lowco-api.json

# Fail when the generated sources are stale.
api-check:
	$(APIGEN) -root ../.. -spec ../../specs/lowco-api.json -check

# Breaking changes from the vendored document to lowco-api's current one.
api-compat:
	$(APIGEN) -compat ../../specs/lowco-api.json $(abspath $(LOWCO_API))/services/api/docs/swagger.json

# Take lowco-api's current document (after the gate) and regenerate.
api-sync: api-compat
	cp $(LOWCO_API)/services/api/docs/swagger.json specs/lowco-api.json
	$(MAKE) api-gen

# Every SDK's tests (npm needs its devDependencies installed).
api-test:
	cd tools/apigen && go test -count=1 ./...
	cd go/api && go vet ./... && go test -count=1 ./...
	cd npm/api && npm test
	cd python/api && python3 -m unittest discover -s tests
	cd flutter/api && dart analyze && dart test

# Releases (docs/releasing.md). scripts/publish-packages.py runs from a virtualenv
# with build and twine, which git ignores, so the checkout stays clean.
#   make release-plan | release-check | release  [ONLY="npm python/engage"]  [GO_VERSIONS="go/engage=0.3.0"]
PYTHON ?= python3
RELEASE_VENV ?= .release-venv
RELEASE_PY := $(RELEASE_VENV)/bin/python
RELEASE := $(RELEASE_PY) scripts/publish-packages.py --lowco-api $(LOWCO_API) \
	$(addprefix --only ,$(ONLY)) $(foreach v,$(GO_VERSIONS),--go-version $(subst =, ,$(v)))

.PHONY: release-plan release-check release

$(RELEASE_PY):
	$(PYTHON) -m venv $(RELEASE_VENV)
	$(RELEASE_PY) -m pip install --quiet --upgrade build twine

# What is pending, skipped or blocked.
release-plan: $(RELEASE_PY)
	$(RELEASE) --dry-run

# Also build, pack and validate every pending package (nothing is uploaded).
release-check: $(RELEASE_PY)
	$(RELEASE) --check

# Publish the pending packages and push the Go/Swift tags.
release: $(RELEASE_PY)
	$(RELEASE) --publish
