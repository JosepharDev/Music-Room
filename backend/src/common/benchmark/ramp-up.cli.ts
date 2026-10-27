import { runRampUpBenchmark } from './ramp-up.benchmark.js';

async function main() {
  const baseUrl = process.env.BENCHMARK_BASE_URL ?? 'http://localhost:3000';
  const report = await runRampUpBenchmark({
    baseUrl,
    stages: [10, 50, 100, 200],
    requestsPerUser: 5,
  });

  console.log('\n=== Music Room Backend — Ramp-Up & Capacity Report ===');
  console.log('Hardware Characteristics:', JSON.stringify(report.hardware, null, 2));
  console.log('Target Endpoint:', report.targetUrl);
  console.table(report.stages);
  console.log(
    `Estimated Simultaneous Active Users Capacity: ~${report.estimatedSimultaneousUsersCapacity} users\n`,
  );
}

await main();
