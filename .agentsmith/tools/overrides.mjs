// Per-project tailoring, kept apart from the canonical agents so that sync.mjs
// can update agents without conflicting with (or losing) project tuning.
//
//   <project>/.agentsmith/overrides.json
//   {
//     "context":  "text added to every agent as '## Project Context'",
//     "disabled": ["firmware-engineer"],
//     "agents": {
//       "database-engineer": {
//         "context": "extra text for this agent only",
//         "model": "sonnet",            // null = inherit the session model
//         "tools": "Read, Grep, Glob",  // replaces the canonical list
//         "skills": "testing"           // replaces the canonical list
//       }
//     }
//   }
//
// Text values may also be arrays of strings (context: lines; tools/skills: items).
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';

const TOP_KEYS = ['context', 'disabled', 'agents'];
const AGENT_KEYS = ['context', 'model', 'tools', 'skills'];
const REQUIRED = ['orchestrator', 'project-intake'];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string'
  || (Array.isArray(v) && v.every((x) => typeof x === 'string'));
const text = (v, sep) => (Array.isArray(v) ? v.join(sep) : v || '').trim();

// Project root: where .claude/ is written. Same rule for every tool.
export function outputRoot(src) {
  if (process.env.AGENTSMITH_OUT) return process.env.AGENTSMITH_OUT;
  return basename(src) === '.agentsmith' ? dirname(src) : src;
}

// Returns { overrides, errors }. A missing file is valid and means "no tailoring".
export function loadOverrides(out, agentNames) {
  const empty = { context: '', disabled: new Set(), agents: {} };
  const file = join(out, '.agentsmith', 'overrides.json');
  if (!existsSync(file)) return { overrides: empty, errors: [] };

  const errors = [];
  const err = (msg) => errors.push(`overrides.json: ${msg}`);
  let raw;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    err(`invalid JSON (${e.message})`);
    return { overrides: empty, errors };
  }
  if (!isObject(raw)) {
    err('must be a JSON object');
    return { overrides: empty, errors };
  }

  const known = new Set(agentNames);
  for (const k of Object.keys(raw)) if (!TOP_KEYS.includes(k)) err(`unknown key '${k}'`);
  if (raw.context !== undefined && !isText(raw.context)) err("'context' must be text");

  const disabled = raw.disabled ?? [];
  if (!Array.isArray(disabled)) err("'disabled' must be an array of agent names");
  else for (const n of disabled) {
    if (!known.has(n)) err(`'disabled' names unknown agent '${n}'`);
    if (REQUIRED.includes(n)) err(`'${n}' cannot be disabled`);
  }

  const agents = raw.agents ?? {};
  if (!isObject(agents)) err("'agents' must be an object keyed by agent name");
  else for (const [n, o] of Object.entries(agents)) {
    if (!known.has(n)) err(`'agents' names unknown agent '${n}'`);
    if (!isObject(o)) { err(`'agents.${n}' must be an object`); continue; }
    for (const [k, v] of Object.entries(o)) {
      if (!AGENT_KEYS.includes(k)) err(`unknown key 'agents.${n}.${k}'`);
      else if (k === 'model' ? v !== null && typeof v !== 'string' : !isText(v))
        err(`'agents.${n}.${k}' has the wrong type`);
      // An empty tools field would be omitted, which grants every tool.
      else if (k === 'tools' && !text(v, ', ')) err(`'agents.${n}.tools' must not be empty`);
    }
  }

  if (errors.length) return { overrides: empty, errors };
  return { overrides: { context: text(raw.context, '\n'), disabled: new Set(disabled), agents }, errors };
}

// Merge overrides into one canonical agent ({ name, fm, body }).
export function applyOverrides(agent, overrides) {
  const o = Object.hasOwn(overrides.agents, agent.name) ? overrides.agents[agent.name] : {};
  const fm = { ...agent.fm };
  if (o.model !== undefined) fm.model = o.model || '';
  if (o.tools !== undefined) fm.tools = text(o.tools, ', ');
  if (o.skills !== undefined) fm.skills = text(o.skills, ', ');

  const context = [overrides.context, text(o.context, '\n')].filter(Boolean);
  // Canonical text may point at roles this project switched off.
  const missing = [...overrides.disabled].filter((n) => agent.body.includes(`\`${n}\``)).sort();
  if (missing.length) {
    context.push(`Not available in this project (skip these roles): ${missing.map((n) => `\`${n}\``).join(', ')}`);
  }
  const body = context.length
    ? `## Project Context\n\n${context.join('\n\n')}\n\n${agent.body.trim()}`
    : agent.body;
  return { ...agent, fm, body };
}
