const fs = require('fs');

function addRollback(flags) {
  const strategy = flags.strategy || 'canary';
  const threshold = flags.threshold || '0.95';

  console.log(`Configuring rollback: strategy=${strategy}, threshold=${threshold}`);

  // Update agent.foundry.yaml if it exists
  const agentFile = 'foundry/agent.foundry.yaml';
  if (fs.existsSync(agentFile)) {
    let content = fs.readFileSync(agentFile, 'utf8');
    const rollbackBlock = `rollback:
  strategy: ${strategy}
  threshold: ${threshold}
  window: 5m
  auto: true
  notifications:
    slack: true
    email: true
`;
    if (content.includes('rollback:')) {
      content = content.replace(/rollback:[\s\S]*?(?=\n\w|$)/, rollbackBlock);
    } else {
      content += '\n' + rollbackBlock;
    }
    fs.writeFileSync(agentFile, content);
    console.log(`Updated: ${agentFile}`);
  }

  // Generate monitoring workflow
  const monitorWorkflow = `name: Agent Health Monitor
on:
  schedule:
    - cron: '*/5 * * * *'

jobs:
  monitor:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        env: [dev, staging, prod]
    steps:
      - uses: azure/login@v2
        with:
          creds: \${{ secrets.AZURE_CREDENTIALS_\${{ matrix.env }} }}
      - name: Check health
        id: health
        run: |
          HEALTH=$(az foundry agent health --name \${{ vars.AGENT_NAME }} --project \${{ vars.AGENT_NAME }}-\${{ matrix.env }} --output json)
          SCORE=$(echo $HEALTH | jq -r '.score')
          echo "score=$SCORE" >> $GITHUB_OUTPUT
      - name: Auto-rollback
        if: steps.health.outputs.score < ${threshold}
        run: |
          gh workflow run agent-rollback.yml -f environment=\${{ matrix.env }}
`;

  fs.mkdirSync('.github/workflows', { recursive: true });
  fs.writeFileSync('.github/workflows/agent-monitor.yml', monitorWorkflow);
  console.log('Generated: .github/workflows/agent-monitor.yml');
}

module.exports = { addRollback };
