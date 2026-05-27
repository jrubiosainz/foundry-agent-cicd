# foundry-agent-cicd

CLI that scaffolds production-grade CI/CD pipelines for deploying AI agents on Microsoft Foundry.

Based on the [official CI/CD reference architecture](https://techcommunity.microsoft.com/blog/educatordeveloperblog/cicd-for-ai-agents-on-microsoft-foundry/4522218) released May 22, 2026.

## What it does

- Generates GitHub Actions workflows for Foundry agent deployment
- Multi-environment promotion (dev → staging → prod)
- Versioned agent deployments with semantic versioning
- Automatic rollback on health check failure
- Observability hooks (Application Insights integration)
- Agent evaluation gates between environments

## Quick start

```bash
npx foundry-agent-cicd init --name my-agent --environments dev,staging,prod
```

This generates:

```
.github/
  workflows/
    agent-deploy.yml        # Main deployment pipeline
    agent-rollback.yml      # Manual rollback trigger
    agent-eval-gate.yml     # Evaluation gate between envs
foundry/
  agent.foundry.yaml        # Agent definition
  environments/
    dev.yaml
    staging.yaml
    prod.yaml
  evals/
    smoke.yaml              # Smoke tests per environment
```

## Commands

```bash
# Initialize pipeline for a new agent
foundry-agent-cicd init --name <agent-name> --environments <env1,env2,...>

# Add evaluation gate between environments
foundry-agent-cicd add-gate --from dev --to staging --eval-file evals/promote.yaml

# Generate rollback workflow
foundry-agent-cicd add-rollback --strategy canary --threshold 0.95

# Validate generated configuration
foundry-agent-cicd validate

# Dry-run: show what would be deployed
foundry-agent-cicd plan --env staging
```

## Generated workflow example

The main `agent-deploy.yml` handles:

1. **Build** - Package agent code + dependencies
2. **Evaluate** - Run eval suite against dev Foundry project
3. **Promote** - Deploy to next environment if eval passes threshold
4. **Monitor** - Watch health metrics for 5 minutes post-deploy
5. **Rollback** - Auto-revert if error rate exceeds threshold

## Configuration

`agent.foundry.yaml`:

```yaml
name: my-agent
version: 1.2.0
runtime: foundry-agent-service
model: gpt-4.1
tools:
  - bing-grounding
  - azure-ai-search
environments:
  dev:
    project: my-foundry-dev
    resource-group: rg-agents-dev
  staging:
    project: my-foundry-staging
    resource-group: rg-agents-staging
  prod:
    project: my-foundry-prod
    resource-group: rg-agents-prod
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
```

## Why this matters

Microsoft published the reference architecture for CI/CD on Foundry agents, but there is no tooling to actually scaffold it. You still have to manually write hundreds of lines of YAML. This CLI does it in one command and keeps your pipelines consistent across agents.

## Requirements

- Node.js 18+
- GitHub CLI (`gh`) authenticated
- Azure CLI (`az`) with Foundry access
- A Microsoft Foundry project

## License

MIT
