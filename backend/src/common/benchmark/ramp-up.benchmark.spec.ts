import { describe, expect, it, vi } from 'vitest';

import {
  collectHardwareCharacteristics,
  computePercentile,
  runRampUpBenchmark,
} from './ramp-up.benchmark.js';

describe('RampUpBenchmark', () => {
  it('collects host CPU and memory characteristics', () => {
    const hw = collectHardwareCharacteristics();
    expect(hw.cpuLogicalCores).toBeGreaterThan(0);
    expect(hw.totalMemoryGb).toBeGreaterThan(0);
    expect(hw.nodeVersion).toMatch(/^v\d+/);
  });

  it('computes latency percentiles and executes multi-stage ramp-up simulation', async () => {
    expect(computePercentile([], 95)).toBe(0);
    expect(computePercentile([1, 2, 3, 4, 10], 50)).toBe(3);
    expect(computePercentile([1, 2, 3, 4, 10], 95)).toBe(10);

    const mockFetch = vi.fn().mockResolvedValue({ status: 200 });
    const report = await runRampUpBenchmark({
      baseUrl: 'http://localhost:3000',
      accessToken: 'test-token',
      stages: [5, 15],
      requestsPerUser: 2,
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    expect(report.stages).toHaveLength(2);
    expect(report.stages[0].totalRequests).toBe(10);
    expect(report.stages[0].okResponses).toBe(10);
    expect(report.stages[1].totalRequests).toBe(30);
    expect(report.targetUrl).toBe('http://localhost:3000/api/v1/music-events');
    expect(mockFetch).toHaveBeenCalledWith(report.targetUrl, expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer test-token' }),
    }));
  });
});
