const PIPELINE_STEPS = [
  'Data',
  'Validation',
  'Intelligence',
  'Risk Scoring',
  'Optimization',
  'Recommendation',
  'AI Explanation',
  'Expected Impact',
  'Audit Trail',
];

export function PipelineBanner({
  scenarioName,
  computationTimeMs,
}: {
  scenarioName: string;
  computationTimeMs?: number;
}) {
  return (
    <section
      aria-label="Supply Intelligence Processing Pipeline"
      className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-700">
          Active Scenario: <span className="text-teal-800">{scenarioName}</span>
        </p>
        {computationTimeMs !== undefined ? (
          <p className="text-xs text-slate-600">
            Deterministic pipeline computed in{' '}
            <span className="font-semibold">{computationTimeMs} ms</span>
          </p>
        ) : null}
      </div>
      <ol className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-600">
        {PIPELINE_STEPS.map((step, i) => (
          <li key={step} className="flex items-center gap-1.5">
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-800">{step}</span>
            {i < PIPELINE_STEPS.length - 1 ? <span aria-hidden="true">→</span> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
