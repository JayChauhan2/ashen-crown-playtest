import { CreateWebWorkerMLCEngine } from '@mlc-ai/web-llm';
const worker = new Worker(new URL('./council.worker.ts', import.meta.url), { type: 'module' });
export const engine = CreateWebWorkerMLCEngine(worker, 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC');
