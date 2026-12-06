#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
exec .local/llama/llama-b13034/llama-server --host 127.0.0.1 --port 5181 -c 4096 --parallel 1 -m models/qwen2.5-1.5b-instruct-q4_k_m.gguf
