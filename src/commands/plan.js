const fs = require('fs');

function plan(flags) {
  const env = flags.env || 'dev';
  console.log(`Deployment plan for environment: ${env}\n`);

  const agentFile = 'foundry/agent.foundry.yaml';
  if (!fs.existsSync(agentFile)) {
    console.log('ERROR: foundry/agent.foundry.yaml not found. Run "foundry-agent-cicd init" first.');
    process.exit(1);
  }

  const content = fs.readFileSync(agentFile, 'utf8');
  const nameMatch = content.match(/name:\s*(.+)/);
  const versionMatch = content.match(/version:\s*(.+)/);
  const modelMatch = content.match(/model:\s*(.+)/);

  const name = nameMatch ? nameMatch[1].trim() : 'unknown';
  const version = versionMatch ? versionMatch[1].trim() : '0.0.0';
  const model = modelMatch ? modelMatch[1].trim() : 'not set';

  console.log('Plan Summary:');
  console.log('─'.repeat(50));
  console.log(`  Agent:        ${name}`);
  console.log(`  Version:      ${version}`);
  console.log(`  Model:        ${model}`);
  console.log(`  Target:       ${env}`);
  console.log(`  Project:      ${name}-${env}`);
  console.log('─'.repeat(50));
  console.log('\nSteps:');
  console.log('  1. Package agent code and dependencies');
  console.log('  2. Upload to Foundry project');
  console.log(`  3. Deploy version ${version} to ${env}`);
  console.log('  4. Run health check (30s warmup)');
  console.log('  5. Execute eval gate (smoke.yaml)');
  console.log('  6. Mark deployment as stable');
  console.log('\nThis is a dry run. No changes will be made.');
}

module.exports = { plan };
