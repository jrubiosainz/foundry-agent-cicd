const fs = require('fs');

function addGate(flags) {
  const from = flags.from || 'dev';
  const to = flags.to || 'staging';
  const evalFile = flags['eval-file'] || `foundry/evals/promote-${from}-to-${to}.yaml`;

  console.log(`Adding evaluation gate: ${from} → ${to}`);

  fs.mkdirSync('foundry/evals', { recursive: true });

  const evalContent = `# Promotion gate: ${from} → ${to}
name: promote-${from}-to-${to}
description: Evaluation gate for promoting agent from ${from} to ${to}
evaluators:
  - name: response-quality
    type: llm-judge
    model: gpt-4.1
    criteria:
      - relevance
      - groundedness
      - coherence
      - safety
    min_score: 0.85

  - name: regression-check
    type: comparison
    baseline_env: ${from}
    target_env: ${to}
    max_regression: 0.05

  - name: latency-budget
    type: metric
    metric: p95_latency_ms
    max_value: ${to === 'prod' ? 2000 : 4000}

  - name: cost-estimate
    type: metric
    metric: avg_tokens_per_request
    max_value: 5000
`;

  fs.writeFileSync(evalFile, evalContent);
  console.log(`Generated: ${evalFile}`);
}

module.exports = { addGate };
