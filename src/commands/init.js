const fs = require('fs');
const path = require('path');

function init(flags) {
  const name = flags.name || 'my-agent';
  const environments = (flags.environments || 'dev,staging,prod').split(',');

  console.log(`Initializing CI/CD pipeline for agent: ${name}`);
  console.log(`Environments: ${environments.join(', ')}`);

  // Create directory structure
  const dirs = [
    '.github/workflows',
    'foundry/environments',
    'foundry/evals'
  ];
  dirs.forEach(d => fs.mkdirSync(d, { recursive: true }));

  // Generate agent definition
  const agentDef = generateAgentDefinition(name, environments);
  fs.writeFileSync('foundry/agent.foundry.yaml', agentDef);

  // Generate environment configs
  environments.forEach(env => {
    const envConfig = generateEnvConfig(name, env);
    fs.writeFileSync(`foundry/environments/${env}.yaml`, envConfig);
  });

  // Generate workflows
  fs.writeFileSync('.github/workflows/agent-deploy.yml', generateDeployWorkflow(name, environments));
  fs.writeFileSync('.github/workflows/agent-rollback.yml', generateRollbackWorkflow(name));
  fs.writeFileSync('.github/workflows/agent-eval-gate.yml', generateEvalGateWorkflow(name, environments));

  // Generate smoke test
  fs.writeFileSync('foundry/evals/smoke.yaml', generateSmokeEval(name));

  console.log('\nGenerated files:');
  console.log('  .github/workflows/agent-deploy.yml');
  console.log('  .github/workflows/agent-rollback.yml');
  console.log('  .github/workflows/agent-eval-gate.yml');
  console.log('  foundry/agent.foundry.yaml');
  environments.forEach(env => console.log(`  foundry/environments/${env}.yaml`));
  console.log('  foundry/evals/smoke.yaml');
  console.log('\nDone! Review the generated files and push to trigger deployment.');
}

function generateAgentDefinition(name, environments) {
  const envBlock = environments.map(env => `  ${env}:
    project: ${name}-${env}
    resource-group: rg-agents-${env}`).join('\n');

  return `name: ${name}
version: 1.0.0
runtime: foundry-agent-service
model: gpt-4.1
tools:
  - bing-grounding
  - azure-ai-search
environments:
${envBlock}
observability:
  app-insights: true
  custom-metrics:
    - agent_latency_p95
    - agent_tool_error_rate
    - agent_user_satisfaction
rollback:
  strategy: canary
  threshold: 0.95
  window: 5m
`;
}

function generateEnvConfig(name, env) {
  const replicas = env === 'prod' ? 3 : env === 'staging' ? 2 : 1;
  return `# Environment: ${env}
agent: ${name}
replicas: ${replicas}
autoscale:
  min: ${replicas}
  max: ${replicas * 3}
  metric: requests_per_second
  target: 100
monitoring:
  alerts:
    error_rate_threshold: ${env === 'prod' ? 0.01 : 0.05}
    latency_p95_ms: ${env === 'prod' ? 2000 : 5000}
`;
}

function generateDeployWorkflow(name, environments) {
  const envJobs = environments.map((env, i) => {
    const needs = i === 0 ? 'build' : `deploy-${environments[i-1]}`;
    return `  deploy-${env}:
    needs: ${needs}
    runs-on: ubuntu-latest
    environment: ${env}
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          creds: \${{ secrets.AZURE_CREDENTIALS_${env.toUpperCase()} }}
      - name: Deploy agent to ${env}
        run: |
          az foundry agent deploy \\
            --name ${name} \\
            --project ${name}-${env} \\
            --config foundry/environments/${env}.yaml \\
            --version \${{ github.sha }}
      - name: Health check
        run: |
          sleep 30
          az foundry agent health \\
            --name ${name} \\
            --project ${name}-${env} \\
            --threshold 0.95
      - name: Run eval gate
        if: success()
        run: |
          az foundry agent evaluate \\
            --name ${name} \\
            --project ${name}-${env} \\
            --eval-file foundry/evals/smoke.yaml \\
            --min-score 0.8`;
  }).join('\n\n');

  return `name: Deploy Foundry Agent
on:
  push:
    branches: [main]
    paths: ['foundry/**', 'src/**']

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Validate agent config
        run: npx foundry-agent-cicd validate
      - name: Package agent
        run: |
          tar -czf agent-package.tar.gz foundry/ src/
      - uses: actions/upload-artifact@v4
        with:
          name: agent-package
          path: agent-package.tar.gz

${envJobs}
`;
}

function generateRollbackWorkflow(name) {
  return `name: Rollback Foundry Agent
on:
  workflow_dispatch:
    inputs:
      environment:
        description: 'Target environment'
        required: true
        type: choice
        options: [dev, staging, prod]
      version:
        description: 'Version to rollback to (leave empty for previous)'
        required: false

jobs:
  rollback:
    runs-on: ubuntu-latest
    environment: \${{ inputs.environment }}
    steps:
      - uses: azure/login@v2
        with:
          creds: \${{ secrets.AZURE_CREDENTIALS_\${{ inputs.environment }} }}
      - name: Rollback agent
        run: |
          VERSION=\${{ inputs.version }}
          if [ -z "$VERSION" ]; then
            VERSION=$(az foundry agent versions list --name ${name} --project ${name}-\${{ inputs.environment }} --query "[1].version" -o tsv)
          fi
          az foundry agent deploy \\
            --name ${name} \\
            --project ${name}-\${{ inputs.environment }} \\
            --version $VERSION
      - name: Verify rollback
        run: |
          az foundry agent health \\
            --name ${name} \\
            --project ${name}-\${{ inputs.environment }} \\
            --threshold 0.95
`;
}

function generateEvalGateWorkflow(name, environments) {
  return `name: Agent Evaluation Gate
on:
  workflow_call:
    inputs:
      source_env:
        required: true
        type: string
      target_env:
        required: true
        type: string
      min_score:
        required: false
        type: number
        default: 0.85

jobs:
  evaluate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          creds: \${{ secrets.AZURE_CREDENTIALS_\${{ inputs.target_env }} }}
      - name: Run evaluation suite
        id: eval
        run: |
          SCORE=$(az foundry agent evaluate \\
            --name ${name} \\
            --project ${name}-\${{ inputs.source_env }} \\
            --eval-file foundry/evals/smoke.yaml \\
            --output-score)
          echo "score=$SCORE" >> $GITHUB_OUTPUT
      - name: Gate decision
        run: |
          if (( $(echo "\${{ steps.eval.outputs.score }} < \${{ inputs.min_score }}" | bc -l) )); then
            echo "Eval score \${{ steps.eval.outputs.score }} below threshold \${{ inputs.min_score }}"
            exit 1
          fi
          echo "Eval passed: \${{ steps.eval.outputs.score }} >= \${{ inputs.min_score }}"
`;
}

function generateSmokeEval(name) {
  return `# Smoke evaluation for ${name}
name: smoke-test
description: Basic health and quality checks before promotion
evaluators:
  - name: response-quality
    type: llm-judge
    model: gpt-4.1
    criteria:
      - relevance
      - groundedness
      - coherence
    min_score: 0.8

  - name: latency
    type: metric
    metric: p95_latency_ms
    max_value: 3000

  - name: tool-accuracy
    type: tool-call-match
    min_accuracy: 0.9

test_cases:
  - input: "What is the status of my deployment?"
    expected_tools: [azure-devops-status]
  - input: "Search for recent incidents"
    expected_tools: [azure-ai-search]
  - input: "Summarize the last sprint"
    expected_tools: [azure-ai-search, bing-grounding]
`;
}

module.exports = { init };
