import { runRampUpBenchmark } from './ramp-up.benchmark.js';

async function main() {
  const baseUrl = process.env.BENCHMARK_BASE_URL ?? 'http://localhost:3000';
  const accessToken = process.env.BENCHMARK_ACCESS_TOKEN;
  if (!accessToken) throw new Error('Set BENCHMARK_ACCESS_TOKEN to a valid access token for a test account.');
  const report = await runRampUpBenchmark({
    baseUrl,
    accessToken,
    stages: [10, 50, 100, 200],
    requestsPerUser: 5,
  });

  console.log('\n=== Music Room Backend — Ramp-Up & Capacity Report ===');
  console.log('Hardware Characteristics:', JSON.stringify(report.hardware, null, 2));
  console.log('Target Endpoint:', report.targetUrl);
  console.table(report.stages);
  console.log('These results measure room-list requests using one account; they do not establish overall user capacity.');
}

await main();
