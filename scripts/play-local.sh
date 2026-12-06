#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
model_pid=
courier_pid=
stop_model() {
  if [ -n "$courier_pid" ]; then kill "$courier_pid" 2>/dev/null || true; fi
  if [ -n "$model_pid" ]; then kill "$model_pid" 2>/dev/null || true; fi
}
trap stop_model EXIT
trap 'exit 130' INT TERM
if ! curl -fsS http://127.0.0.1:5181/health >/dev/null 2>&1; then
  sh scripts/local-model.sh &
  model_pid=$!
  for attempt in $(seq 1 60); do
    if curl -fsS http://127.0.0.1:5181/health >/dev/null 2>&1; then break; fi
    kill -0 "$model_pid" || exit 1
    sleep 1
  done
  curl -fsS http://127.0.0.1:5181/health >/dev/null
fi
if ! curl -fsS http://127.0.0.1:5182/health >/dev/null 2>&1; then
  sh scripts/courier-model.sh &
  courier_pid=$!
  until curl -fsS http://127.0.0.1:5182/health >/dev/null 2>&1; do
    kill -0 "$courier_pid" || exit 1
    sleep 1
  done
fi
npm run dev
