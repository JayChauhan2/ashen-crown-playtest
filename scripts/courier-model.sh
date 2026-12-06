#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p models
first=qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf
for shard in "$first" qwen2.5-7b-instruct-q4_k_m-00002-of-00002.gguf; do
  if [ ! -f "models/$shard" ]; then
    curl -fL --retry 2 -o "models/$shard.part" "https://huggingface.co/Qwen/Qwen2.5-7B-Instruct-GGUF/resolve/main/$shard"
    mv "models/$shard.part" "models/$shard"
  fi
done
exec .local/llama/llama-b13034/llama-server --host 127.0.0.1 --port 5182 -c 8192 --parallel 1 -m "models/$first"
