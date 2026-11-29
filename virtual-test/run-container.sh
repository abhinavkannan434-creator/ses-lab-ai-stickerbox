#!/usr/bin/env bash
set -uo pipefail
cd /app || exit 1
export VIRTUAL_RESULTS=/results VIRTUAL_AUDIO=/tmp/stickerbox-audio
export IMAGE_PROVIDER=mock ASR_PROVIDER=local CLOUD_ENABLED=false ALLOW_PAID_APIS=false PRINT_ENABLED=false AUTO_PRINT=false HISTORY_ENABLED=false
unset NODE_ENV ASR_TEST_WEBM
mkdir -p "$VIRTUAL_RESULTS" || exit 1
status="$VIRTUAL_RESULTS/status.tsv"
printf 'check\tresult\texit_code\n' > "$status"
failed=0
run_check() {
  local name="$1" code result
  shift
  printf '\n=== %s ===\n' "$name"
  "$@" 2>&1 | tee "$VIRTUAL_RESULTS/$name.log"
  local -a rc=("${PIPESTATUS[@]}")
  code="${rc[0]}"
  if [[ "${rc[1]}" != 0 ]]; then code="${rc[1]}"; fi
  result=PASS
  if [[ "$code" != 0 ]]; then result=FAIL; failed=1; fi
  printf '%s\t%s\t%s\n' "$name" "$result" "$code" >> "$status"
}
run_check lint corepack pnpm run lint
run_check typecheck corepack pnpm run typecheck
run_check build corepack pnpm run build
run_check unit corepack pnpm run test
run_check smoke corepack pnpm run smoke
run_check browser-regression corepack pnpm run test:e2e
run_check synthetic-audio python3 virtual-test/synthetic-audio.py "$VIRTUAL_AUDIO"
run_check synthetic-asr-diagnostic node --import tsx virtual-test/asr-diagnostic.mjs
for mode in typed en de; do
  run_check "api-$mode" node --import tsx virtual-test/acceptance.mjs "$mode"
  run_check "browser-$mode" node virtual-test/browser-demo.mjs "$mode"
done
run_check pdf-validation python3 virtual-test/check-pdfs.py "$VIRTUAL_RESULTS"
printf '\nResults:\n'; cat "$status"
printf '\nThese tests do not establish Raspberry Pi installation, real USB printing, microphone hardware, live AI, or child-use approval.\n'
exit "$failed"
