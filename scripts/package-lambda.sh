#!/usr/bin/env bash
set -euo pipefail

LAMBDA_NAME="${1:?Usage: package-lambda.sh <lambda-name>}"
ENTRY="src/lambdas/${LAMBDA_NAME}/handler.ts"
TMP_DIR="dist/tmp/${LAMBDA_NAME}"
OUT_FILE="dist/${LAMBDA_NAME}.zip"

if [[ ! -f "${ENTRY}" ]]; then
  echo "Error: entry point not found at ${ENTRY}" >&2
  exit 1
fi

echo "Packaging Lambda: ${LAMBDA_NAME}"

mkdir -p "${TMP_DIR}"

pnpm exec esbuild "${ENTRY}" \
  --bundle \
  --platform=node \
  --target=node22 \
  --format=cjs \
  --external:pg-native \
  --outfile="${TMP_DIR}/index.js"

(cd "${TMP_DIR}" && zip -q "../../${LAMBDA_NAME}.zip" index.js)

rm -rf "${TMP_DIR}"

echo "Created: ${OUT_FILE}"
