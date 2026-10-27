import os from 'node:os';

export interface ServerHardwareCharacteristics {
  deploymentType: 'On-Premise / Local Docker' | 'Cloud Container';
  osPlatform: string;
  osRelease: string;
  architecture: string;
  nodeVersion: string;
  cpuModel: string;
  cpuLogicalCores: number;
  totalMemoryGb: number;
  freeMemoryGb: number;
}

export interface RampUpStageResult {
  concurrentUsers: number;
  totalRequests: number;
  durationMs: number;
  requestsPerSecond: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  okResponses: number;
  throttledResponses: number;
  errorResponses: number;
}

export interface RampUpReport {
  hardware: ServerHardwareCharacteristics;
  targetUrl: string;
  stages: RampUpStageResult[];
  estimatedSimultaneousUsersCapacity: number;
}

export function collectHardwareCharacteristics(): ServerHardwareCharacteristics {
  const cpus = os.cpus();
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();

  return {
    deploymentType: process.env.CLOUD_PROVIDER
      ? 'Cloud Container'
      : 'On-Premise / Local Docker',
    osPlatform: os.platform(),
    osRelease: os.release(),
    architecture: os.arch(),
    nodeVersion: process.version,
    cpuModel: cpus[0]?.model?.trim() ?? 'Generic CPU',
    cpuLogicalCores: cpus.length,
    totalMemoryGb: Number((totalBytes / 1024 ** 3).toFixed(2)),
    freeMemoryGb: Number((freeBytes / 1024 ** 3).toFixed(2)),
  };
}

export function computePercentile(
  sortedLatenciesMs: readonly number[],
  percentile: number,
): number {
  if (sortedLatenciesMs.length === 0) {
    return 0;
  }
  const index = Math.min(
    sortedLatenciesMs.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sortedLatenciesMs.length) - 1),
  );
  return Number(sortedLatenciesMs[index].toFixed(2));
}

export async function runRampUpStage(options: {
  url: string;
  concurrentUsers: number;
  requestsPerUser: number;
  headers?: Record<string, string>;
  fetchFn?: typeof fetch;
}): Promise<RampUpStageResult> {
  const fetchImpl = options.fetchFn ?? fetch;
  const latencies: number[] = [];
  let okResponses = 0;
  let throttledResponses = 0;
  let errorResponses = 0;

  const startedAt = performance.now();

  const workers = Array.from({ length: options.concurrentUsers }, async (_, i) => {
    for (let r = 0; r < options.requestsPerUser; r += 1) {
      const reqStart = performance.now();
      try {
        const response = await fetchImpl(options.url, {
          headers: {
            'x-platform': i % 2 === 0 ? 'iOS' : 'Android',
            'x-device': i % 2 === 0 ? 'iPhone 15 Pro' : 'Pixel 8',
            'x-app-version': '1.0.0',
            ...options.headers,
          },
        });
        latencies.push(performance.now() - reqStart);
        if (response.status >= 200 && response.status < 400) {
          okResponses += 1;
        } else if (response.status === 429) {
          throttledResponses += 1;
        } else {
          errorResponses += 1;
        }
      } catch {
        latencies.push(performance.now() - reqStart);
        errorResponses += 1;
      }
    }
  });

  await Promise.all(workers);

  const durationMs = Math.max(1, performance.now() - startedAt);
  const totalRequests = options.concurrentUsers * options.requestsPerUser;
  const sorted = [...latencies].sort((a, b) => a - b);

  return {
    concurrentUsers: options.concurrentUsers,
    totalRequests,
    durationMs: Number(durationMs.toFixed(2)),
    requestsPerSecond: Number(((totalRequests * 1000) / durationMs).toFixed(2)),
    p50LatencyMs: computePercentile(sorted, 50),
    p95LatencyMs: computePercentile(sorted, 95),
    p99LatencyMs: computePercentile(sorted, 99),
    okResponses,
    throttledResponses,
    errorResponses,
  };
}

export async function runRampUpBenchmark(options: {
  baseUrl?: string;
  stages?: readonly number[];
  requestsPerUser?: number;
  fetchFn?: typeof fetch;
} = {}): Promise<RampUpReport> {
  const baseUrl = options.baseUrl ?? 'http://localhost:3000';
  const targetUrl = `${baseUrl.replace(/\/$/, '')}/api/docs/openapi.json`;
  const concurrencies = options.stages ?? [10, 50, 100, 200];
  const requestsPerUser = options.requestsPerUser ?? 5;
  const hardware = collectHardwareCharacteristics();

  const stages: RampUpStageResult[] = [];
  for (const concurrentUsers of concurrencies) {
    stages.push(
      await runRampUpStage({
        url: targetUrl,
        concurrentUsers,
        requestsPerUser,
        fetchFn: options.fetchFn,
      }),
    );
  }

  const peakRps = Math.max(...stages.map((s) => s.requestsPerSecond), 1);
  const estimatedSimultaneousUsersCapacity = Math.round(peakRps * 3);

  return {
    hardware,
    targetUrl,
    stages,
    estimatedSimultaneousUsersCapacity,
  };
}
