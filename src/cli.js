#!/usr/bin/env node

const { init } = require('./commands/init');
const { addGate } = require('./commands/add-gate');
const { addRollback } = require('./commands/add-rollback');
const { validate } = require('./commands/validate');
const { plan } = require('./commands/plan');

const args = process.argv.slice(2);
const command = args[0];

function parseFlags(args) {
  const flags = {};
  for (let i = 1; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      const key = args[i].slice(2);
      flags[key] = args[i + 1] || true;
      i++;
    }
  }
  return flags;
}

const flags = parseFlags(args);

switch (command) {
  case 'init':
    init(flags);
    break;
  case 'add-gate':
    addGate(flags);
    break;
  case 'add-rollback':
    addRollback(flags);
    break;
  case 'validate':
    validate(flags);
    break;
  case 'plan':
    plan(flags);
    break;
  default:
    console.log(`foundry-agent-cicd - Scaffold CI/CD for Microsoft Foundry agents

Commands:
  init          Initialize pipeline for a new agent
  add-gate      Add evaluation gate between environments
  add-rollback  Generate rollback workflow
  validate      Validate generated configuration
  plan          Dry-run deployment plan

Use --help with any command for details.`);
}
