import { buildDemoDataset } from '../data/demoDataset.js';
import { runIntelligencePipeline } from '../engines/pipelineEngine.js';

function runBenchmark(iterations = 25): void {
  const dataset = buildDemoDataset();
  // Warm up JIT once
  runIntelligencePipeline(dataset);

  const timings: number[] = [];
  for (let i = 0; i < iterations; i += 1) {
    const res = runIntelligencePipeline(dataset);
    timings.push(res.computationTimeMs);
  }

  const sum = timings.reduce((a, b) => a + b, 0);
  const avg = sum / timings.length;
  const min = Math.min(...timings);
  const max = Math.max(...timings);

  console.log(
    JSON.stringify(
      {
        iterations,
        facilities: dataset.facilities.length,
        medicines: dataset.medicines.length,
        batches: dataset.batches.length,
        consumptionRecords: dataset.consumption.length,
        avgMs: Number(avg.toFixed(2)),
        minMs: Number(min.toFixed(2)),
        maxMs: Number(max.toFixed(2)),
      },
      null,
      2
    )
  );
}

runBenchmark();
