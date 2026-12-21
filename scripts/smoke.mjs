#!/usr/bin/env node
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const env = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => typeof value === 'string')
);
const args = [new URL('../server.js', import.meta.url).pathname];
if (process.env.SMOKE_URL) args.push('--url', process.env.SMOKE_URL);
const transport = new StdioClientTransport({ command: process.execPath, args, env });
const client = new Client({ name: 'job-search-mcp-bridge-smoke', version: pkg.version }, { capabilities: {} });

const annotationKeys = ['readOnlyHint', 'destructiveHint', 'idempotentHint', 'openWorldHint'];
await client.connect(transport, { timeout: 30_000 });
try {
  const tools = await client.listTools();
  const resources = await client.listResources();
  const templates = await client.listResourceTemplates().catch(() => ({ resourceTemplates: [] }));
  const summary = {
    package: `${pkg.name}@${pkg.version}`,
    tools: tools.tools.map(tool => ({
      name: tool.name,
      annotations: tool.annotations,
      hasInputSchema: Boolean(tool.inputSchema),
    })),
    resources: resources.resources.map(resource => resource.uri),
    resourceTemplates: templates.resourceTemplates.map(template => template.uriTemplate),
  };
  const expectedTools = ['search_remote_jobs', 'search_german_jobs', 'get_german_job_details', 'search_all_jobs'];
  const missing = expectedTools.filter(name => !summary.tools.some(tool => tool.name === name));
  const badAnnotations = summary.tools.filter(tool => !tool.annotations
    || tool.annotations.readOnlyHint !== true
    || annotationKeys.some(key => !(key in tool.annotations)));
  if (missing.length) throw new Error(`Missing tools: ${missing.join(', ')}`);
  if (badAnnotations.length) throw new Error(`Tools without clean read-only annotations: ${badAnnotations.map(t => t.name).join(', ')}`);
  const requiredResources = [
    'job-search://docs/tools',
    'job-search://docs/remote-boards',
    'job-search://docs/german-jobs',
    'job-search://docs/plans',
    'job-search://docs/bridge',
  ];
  const missingResources = requiredResources.filter(uri => !summary.resources.includes(uri));
  if (missingResources.length) throw new Error(`Missing resources: ${missingResources.join(', ')}`);
  if (process.env.SMOKE_TOOL) {
    const toolArgs = JSON.parse(process.env.SMOKE_ARGS || '{}');
    const result = await client.callTool({ name: process.env.SMOKE_TOOL, arguments: toolArgs });
    const text = result.content?.find(item => item.type === 'text')?.text ?? '';
    let parsed = null;
    try { parsed = JSON.parse(text); } catch { /* keep raw text below */ }
    summary.call = {
      tool: process.env.SMOKE_TOOL,
      isError: Boolean(result.isError),
      count: parsed?.count ?? null,
      sourcesFailed: parsed?.sources_failed ?? null,
      firstTitle: parsed?.jobs?.[0]?.title ?? text.slice(0, 160),
    };
  }
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await client.close();
}
