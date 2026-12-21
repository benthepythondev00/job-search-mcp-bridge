import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createBridge, localResources, DEFAULT_MCP_URL, SIGNUP_URL } from '../server.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const serverJson = JSON.parse(readFileSync(new URL('../server.json', import.meta.url), 'utf8'));
const glama = JSON.parse(readFileSync(new URL('../glama.json', import.meta.url), 'utf8'));
const workflow = readFileSync(new URL('../.github/workflows/publish-mcp-registry.yml', import.meta.url), 'utf8');

const ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

function mockUpstream(overrides = {}) {
  const calls = { tools: [], resources: [], prompts: [] };
  const upstream = {
    calls,
    async listTools() {
      return {
        tools: [
          {
            name: 'search_german_jobs',
            description: 'Search Arbeitsagentur jobs.',
            inputSchema: { type: 'object', properties: { keywords: { type: 'array' } } },
            annotations: ANNOTATIONS,
          },
          {
            name: 'search_all_jobs',
            description: 'Search remote and German jobs.',
            inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
            annotations: ANNOTATIONS,
          },
        ],
      };
    },
    async callTool(params) {
      calls.tools.push(params);
      return { content: [{ type: 'text', text: JSON.stringify({ jobs: [{ title: 'Softwareentwickler (m/w/d)' }], count: 1 }) }] };
    },
    async listResources() {
      return {
        resources: [
          { uri: 'job-search://remote/job/1', name: 'Remote job', mimeType: 'text/markdown' },
        ],
      };
    },
    async listResourceTemplates() {
      return { resourceTemplates: [{ uriTemplate: 'job-search://remote/{id}', name: 'Remote job' }] };
    },
    async readResource(params) {
      calls.resources.push(params);
      return { contents: [{ uri: params.uri, mimeType: 'text/markdown', text: 'remote resource' }] };
    },
    async listPrompts() {
      return { prompts: [] };
    },
    async getPrompt(params) {
      calls.prompts.push(params);
      return { messages: [] };
    },
    ...overrides,
  };
  return upstream;
}

async function connect(upstream) {
  const server = createBridge(upstream);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: 'test', version: '1' }, { capabilities: {} });
  await client.connect(clientTransport);
  return { client, server };
}

test('manifests agree on identity, package, repository and Glama maintainers', () => {
  assert.equal(pkg.mcpName, serverJson.name);
  assert.equal(pkg.name, serverJson.packages[0].identifier);
  assert.equal(pkg.version, serverJson.version);
  assert.equal(pkg.version, serverJson.packages[0].version);
  assert.equal(pkg.version, serverJson._meta['io.modelcontextprotocol.registry/publisher-provided'].bridge.version);
  assert.equal(serverJson.packages[0].transport.type, 'stdio');
  assert.equal(serverJson.packages[0].environmentVariables[0].name, 'MCPIZE_API_KEY');
  assert.equal(serverJson.packages[0].environmentVariables[0].isSecret, true);
  assert.equal(serverJson.remotes[0].url, DEFAULT_MCP_URL);
  assert.equal(serverJson.websiteUrl, SIGNUP_URL);
  assert.equal(serverJson.repository.url, pkg.repository.url.replace('git+', '').replace('.git', ''));
  assert.ok(serverJson.title.length <= 100 && serverJson.description.length <= 100);
  assert.deepEqual(glama.maintainers, ['benthepythondev00']);
  assert.match(workflow, /release:\s*\n\s*types: \[published\]/);
  assert.match(workflow, /mcp-publisher validate server\.json/);
  assert.match(workflow, /mcp-publisher login github-oidc/);
  assert.match(workflow, /mcp-publisher publish/);
});

test('bridge forwards tools, annotations and calls without changing them', async () => {
  const upstream = mockUpstream();
  const { client, server } = await connect(upstream);
  try {
    const tools = await client.listTools();
    assert.deepEqual(tools.tools.map(tool => tool.name), ['search_german_jobs', 'search_all_jobs']);
    assert.deepEqual(tools.tools[0].annotations, ANNOTATIONS);
    assert.deepEqual(tools.tools[1].inputSchema.required, ['query']);
    const result = await client.callTool({ name: 'search_all_jobs', arguments: { query: 'python developer' } });
    assert.equal(result.content[0].type, 'text');
    assert.deepEqual(upstream.calls.tools, [{ name: 'search_all_jobs', arguments: { query: 'python developer' } }]);
  } finally {
    await client.close();
    await server.close();
  }
});

test('bridge lists local documentation resources and forwards upstream resources and templates', async () => {
  const upstream = mockUpstream();
  const { client, server } = await connect(upstream);
  try {
    const expected = [
      'job-search://docs/tools',
      'job-search://docs/remote-boards',
      'job-search://docs/german-jobs',
      'job-search://docs/plans',
      'job-search://docs/bridge',
    ];
    assert.deepEqual(localResources().map(resource => resource.uri), expected);
    const resources = await client.listResources();
    assert.deepEqual(
      resources.resources.map(resource => resource.uri),
      [...expected, 'job-search://remote/job/1']
    );
    const docs = await client.readResource({ uri: 'job-search://docs/tools' });
    assert.equal(docs.contents[0].mimeType, 'text/markdown');
    assert.match(docs.contents[0].text, /search_remote_jobs/);
    assert.match(docs.contents[0].text, /readOnlyHint: true/);
    const remote = await client.readResource({ uri: 'job-search://remote/job/1' });
    assert.equal(remote.contents[0].text, 'remote resource');
    const templates = await client.listResourceTemplates();
    assert.deepEqual(templates.resourceTemplates, [{ uriTemplate: 'job-search://remote/{id}', name: 'Remote job' }]);
  } finally {
    await client.close();
    await server.close();
  }
});

test('bridge tolerates an upstream without resources or prompts support', async () => {
  const methodNotFound = Object.assign(new Error('Method not found'), { code: -32601 });
  const upstream = mockUpstream({
    listResources: async () => { throw methodNotFound; },
    listResourceTemplates: async () => { throw methodNotFound; },
    listPrompts: async () => { throw methodNotFound; },
  });
  const { client, server } = await connect(upstream);
  try {
    const resources = await client.listResources();
    assert.equal(resources.resources.length, 5);
    const templates = await client.listResourceTemplates();
    assert.deepEqual(templates.resourceTemplates, []);
    const prompts = await client.listPrompts();
    assert.deepEqual(prompts.prompts, []);
  } finally {
    await client.close();
    await server.close();
  }
});

test('command line exposes version and help without opening a connection', () => {
  const script = new URL('../server.js', import.meta.url).pathname;
  assert.equal(execFileSync(process.execPath, [script, '--version'], { encoding: 'utf8' }).trim(), pkg.version);
  const help = execFileSync(process.execPath, [script, '--help'], { encoding: 'utf8' });
  assert.match(help, /MCPIZE_API_KEY/);
  assert.ok(help.includes(DEFAULT_MCP_URL));
  assert.ok(help.includes(SIGNUP_URL));
});

test('npm bin symlink invocation exposes version and help', () => {
  const script = new URL('../server.js', import.meta.url).pathname;
  const link = join(dirname(script), `.job-search-bin-${process.pid}`);
  try {
    symlinkSync(script, link);
    assert.equal(execFileSync(link, ['--version'], { encoding: 'utf8' }).trim(), pkg.version);
    const help = execFileSync(link, ['--help'], { encoding: 'utf8' });
    assert.match(help, /MCPIZE_API_KEY/);
    assert.ok(help.includes(DEFAULT_MCP_URL));
  } finally {
    rmSync(link, { force: true });
  }
});
