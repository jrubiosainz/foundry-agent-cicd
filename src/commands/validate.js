const fs = require('fs');
const path = require('path');
function validate(flags) {
  console.log('Validating Foundry agent CI/CD configuration...\n');
  let errors = 0;
  let warnings = 0;

  // Check agent.foundry.yaml
  const agentFile = 'foundry/agent.foundry.yaml';
  if (!fs.existsSync(agentFile)) {
    console.log('ERROR: foundry/agent.foundry.yaml not found');
    errors++;
  } else {
    const content = fs.readFileSync(agentFile, 'utf8');
    if (!content.includes('name:')) { console.log('ERROR: agent name missing'); errors++; }
    if (!content.includes('version:')) { console.log('ERROR: version missing'); errors++; }
    if (!content.includes('runtime:')) { console.log('ERROR: runtime missing'); errors++; }
    if (!content.includes('model:')) { console.log('WARNING: no model specified'); warnings++; }
    if (!content.includes('environments:')) { console.log('ERROR: environments not defined'); errors++; }
    if (!content.includes('rollback:')) { console.log('WARNING: no rollback config'); warnings++; }
    console.log(`  ${agentFile}: OK`);
  }

  // Check workflows
  const workflows = [
    '.github/workflows/agent-deploy.yml',
    '.github/workflows/agent-rollback.yml'
  ];
  workflows.forEach(wf => {
    if (!fs.existsSync(wf)) {
      console.log(`WARNING: ${wf} not found`);
      warnings++;
    } else {
      console.log(`  ${wf}: OK`);
    }
  });

  // Check environment configs
  const envDir = 'foundry/environments';
  if (fs.existsSync(envDir)) {
    const envFiles = fs.readdirSync(envDir).filter(f => f.endsWith('.yaml'));
    if (envFiles.length === 0) {
      console.log('WARNING: no environment configs found');
      warnings++;
    } else {
      envFiles.forEach(f => console.log(`  foundry/environments/${f}: OK`));
    }
  }

  // Check evals
  const evalDir = 'foundry/evals';
  if (!fs.existsSync(evalDir) || fs.readdirSync(evalDir).length === 0) {
    console.log('WARNING: no evaluation files found');
    warnings++;
  }

  console.log(`\nValidation complete: ${errors} errors, ${warnings} warnings`);
  if (errors > 0) process.exit(1);
}

module.exports = { validate };
