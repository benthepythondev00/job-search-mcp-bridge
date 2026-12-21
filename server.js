#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { realpathSync, readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

export const SERVER_NAME = 'Job Search MCP STDIO Bridge';
export const DEFAULT_MCP_URL = 'https://job-search-remote-german-jobs.mcpize.run/mcp';
export const SIGNUP_URL = 'https://mcpize.com/mcp/job-search-remote-german-jobs';
const { version: VERSION } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

const DOCS = {
  'job-search://docs/tools': {
    name: 'Job Search MCP tools',
    description: 'The four read-only tools, their limits and their tool annotations.',
    text: `# Job Search MCP tools

All four tools are read-only and return JSON. One tool call uses one MCPize call. The default limit is 15 jobs and the maximum is 30 jobs per call.

- \`search_remote_jobs\`: search Arbeitnow, Jobicy, Himalayas, RemoteOK, Remotive, Working Nomads and We Work Remotely. Filters include \`eligible_from\`, \`exclude_hybrid\`, \`visa_sponsorship_only\`, \`min_salary_usd\`, \`job_types\`, \`seniority_levels\` and \`posted_within_days\`. Every row carries \`remote_scope\`, \`eligible_locations\`, \`eligibility_evidence\` and a validated canonical apply URL.
- \`search_german_jobs\`: search Germany's federal Arbeitsagentur Jobsuche by keyword, city or postcode, radius, offer type and work schedules.
- \`get_german_job_details\`: read one Arbeitsagentur reference number with public contacts and description. Missing detail fields fall back to the search row with \`details_available: false\`.
- \`search_all_jobs\`: search the seven remote boards and Arbeitsagentur in one call. Per-source failures are returned in \`sources_failed\`.

Tool annotations: \`readOnlyHint: true\`, \`destructiveHint: false\`, \`idempotentHint: true\`, \`openWorldHint: true\`.
`,
  },
  'job-search://docs/remote-boards': {
    name: 'Remote job boards',
    description: 'The seven remote boards and how country eligibility is checked.',
    text: `# Remote job boards

The server searches seven public remote boards: arbeitnow, jobicy, himalayas, remoteok, remotive, workingnomads and weworkremotely.

Pass \`eligible_from\` as country names or ISO-2 codes, for example \`["DE"]\`, \`["IN"]\`, \`["US"]\` or \`["Europe", "EMEA"]\`. Worldwide jobs always pass; jobs restricted to another country are dropped. \`eligibility_evidence\` quotes the employer sentence used to classify each job.
`,
  },
  'job-search://docs/german-jobs': {
    name: 'German Arbeitsagentur jobs',
    description: 'Search Germany\'s federal Arbeitsagentur Jobsuche board.',
    text: `# German Arbeitsagentur jobs

\`search_german_jobs\` reads Germany's federal Arbeitsagentur Jobsuche board. Inputs cover German cities or postcodes, a radius up to 200 km, offer types (1 Employment, 2 Self-employment, 4 Ausbildung / dual study, 34 Internship) and work schedules (vz, tz, snw, ho Homeoffice, mj Minijob).

Every result includes a canonical \`https://www.arbeitsagentur.de/jobsuche/jobdetail/{reference}\` URL. Use \`get_german_job_details\` with the reference number for the description and public contact fields.
`,
  },
  'job-search://docs/plans': {
    name: 'Job Search MCP plans',
    description: 'Live MCPize plans and limits.',
    text: `# Plans and limits

- Free: $0, 50 calls a month, no card.
- Individual: $5 a month, 500 calls.
- Power: $9 a month, 2,000 calls.

One tool call uses one call, whatever the number of jobs returned up to 30. Plans are month to month with no annual lock-in. Get a key at ${SIGNUP_URL}.
`,
  },
  'job-search://docs/bridge': {
    name: 'STDIO bridge setup',
    description: 'Environment variables and client configuration for this bridge.',
    text: `# STDIO bridge setup

Run \`npx -y job-search-mcp-bridge@${VERSION}\` from any MCP client that launches local commands. The bridge forwards tools, tool schemas, annotations, resources and prompts to ${DEFAULT_MCP_URL}.

Set \`MCPIZE_API_KEY\` to a key from ${SIGNUP_URL}. Set \`JOB_SEARCH_MCP_URL\` only to target another compatible Streamable HTTP endpoint.

\`\`\`json
{
  "mcpServers": {
    "job-search": {
      "command": "npx",
      "args": ["-y", "job-search-mcp-bridge@${VERSION}"],
      "env": { "MCPIZE_API_KEY": "YOUR_MCPIZE_API_KEY" }
    }
  }
}
\`\`\`
`,
  },
};

export function localResources() {
  return Object.entries(DOCS).map(([uri, entry]) => ({
    uri,
    name: entry.name,
    description: entry.description,
    mimeType: 'text/markdown',
  }));
}

function ignored(error) {
  return error?.code === -32601 || error?.code === 'MethodNotFound';
}

export function createBridge(upstream) {
  const server = new Server(
    { name: SERVER_NAME, version: VERSION },
    { capabilities: { tools: {}, resources: {}, prompts: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, (request, extra) =>
    upstream.listTools(request.params ?? {}, { signal: extra.signal })
  );
  server.setRequestHandler(CallToolRequestSchema, (request, extra) =>
    upstream.callTool(request.params, undefined, { signal: extra.signal })
  );
  server.setRequestHandler(ListResourcesRequestSchema, async (request, extra) => {
    let remote = [];
    try {
      const result = await upstream.listResources(request.params ?? {}, { signal: extra.signal });
      remote = result?.resources ?? [];
    } catch (error) {
      if (!ignored(error)) throw error;
    }
    const local = localResources();
    const seen = new Set(local.map(resource => resource.uri));
    return { resources: [...local, ...remote.filter(resource => !seen.has(resource.uri))] };
  });
  server.setRequestHandler(ListResourceTemplatesRequestSchema, async (request, extra) => {
    try {
      return await upstream.listResourceTemplates(request.params ?? {}, { signal: extra.signal });
    } catch (error) {
      if (ignored(error)) return { resourceTemplates: [] };
      throw error;
    }
  });
  server.setRequestHandler(ReadResourceRequestSchema, async (request, extra) => {
    const doc = DOCS[request.params.uri];
    if (doc) {
      return { contents: [{ uri: request.params.uri, mimeType: 'text/markdown', text: doc.text }] };
    }
    return upstream.readResource(request.params, { signal: extra.signal });
  });
  server.setRequestHandler(ListPromptsRequestSchema, async (request, extra) => {
    try {
      return await upstream.listPrompts(request.params ?? {}, { signal: extra.signal });
    } catch (error) {
      if (ignored(error)) return { prompts: [] };
      throw error;
    }
  });
  server.setRequestHandler(GetPromptRequestSchema, (request, extra) =>
    upstream.getPrompt(request.params, { signal: extra.signal })
  );
  return server;
}

function parseArgs(argv) {
  let url = process.env.JOB_SEARCH_MCP_URL || DEFAULT_MCP_URL;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h' || arg === '--version' || arg === '-v') continue;
    if (arg === '--url') {
      url = argv[++i];
      if (!url) throw new Error('--url needs a value.');
    } else if (arg.startsWith('--url=')) {
      url = arg.slice('--url='.length);
    } else {
      throw new Error(`Unknown argument: ${arg}. Use --help for usage.`);
    }
  }
  return { url };
}

function help() {
  console.log(`Job Search MCP STDIO bridge ${VERSION}

Usage: job-search-mcp-bridge [--url URL] [--help | --version]

Connects an MCP client over STDIO to ${DEFAULT_MCP_URL}.
Set MCPIZE_API_KEY to a key from ${SIGNUP_URL}.
Set JOB_SEARCH_MCP_URL to target another compatible Streamable HTTP endpoint.
Running the command alone waits for MCP input from a host.`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    help();
    return;
  }
  if (args.length === 1 && ['--version', '-v'].includes(args[0])) {
    console.log(VERSION);
    return;
  }
  const { url } = parseArgs(args);
  const token = (process.env.MCPIZE_API_KEY || process.env.JOB_SEARCH_MCP_TOKEN || '').trim();
  const options = token ? { requestInit: { headers: { Authorization: `Bearer ${token}` } } } : undefined;
  const upstream = new Client(
    { name: 'Job Search MCP STDIO Bridge Client', version: VERSION },
    { capabilities: {} }
  );
  await upstream.connect(new StreamableHTTPClientTransport(new URL(url), options), { timeout: 20_000 });
  const server = createBridge(upstream);
  let closing;
  const close = () => closing ??= Promise.allSettled([server.close(), upstream.close()]);
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
  process.stdin.once('end', close);
  server.onclose = () => { void upstream.close(); };
  try {
    await server.connect(new StdioServerTransport());
  } catch (error) {
    await close();
    throw error;
  }
}

function realpath(path) {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

if (process.argv[1] && realpath(fileURLToPath(import.meta.url)) === realpath(process.argv[1])) {
  main().catch(error => {
    const hint = /401|unauthori[sz]ed|bearer/i.test(error.message)
      ? ` Set MCPIZE_API_KEY to a key from ${SIGNUP_URL}.`
      : '';
    console.error(`Could not connect to Job Search MCP: ${error.message}.${hint}`);
    process.exitCode = 1;
  });
}
