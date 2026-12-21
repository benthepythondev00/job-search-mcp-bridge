# Job Search MCP: Remote Jobs (7 Boards) & German Jobs (Arbeitsagentur)

[![Job Search MCP connector](https://glama.ai/mcp/connectors/io.github.benthepythondev00/job-search-remote-german-jobs/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.benthepythondev00/job-search-remote-german-jobs)

Hosted Streamable HTTP MCP server plus a thin STDIO bridge for Claude, Cursor, VS Code and any MCP client. It searches seven remote job boards with country-checked remote eligibility and Germany's federal Arbeitsagentur Jobsuche in one server. The tools are read-only, return JSON, and need no job-board login or site API key.

## Connect by URL

Use Streamable HTTP when your client supports remote servers:

```text
https://job-search-remote-german-jobs.mcpize.run/mcp
```

Send your MCPize key as `Authorization: Bearer <key>`. Get a key at [mcpize.com/mcp/job-search-remote-german-jobs](https://mcpize.com/mcp/job-search-remote-german-jobs). Free: 50 calls a month, no card. Individual: $5 a month for 500 calls. Power: $9 a month for 2,000 calls. One tool call uses one call, default 15 jobs, maximum 30 jobs per call.

## Connect through npx (STDIO bridge)

Use the bridge when your client launches MCP servers as local commands. It requires Node.js 20.12 or newer, npm, and outbound HTTPS access. The bridge opens no local port and forwards `tools/list`, `tools/call`, `resources/*` and `prompts/*` to the hosted endpoint.

One-command install with npx from the public MIT repository:

```bash
npx -y github:benthepythondev00/job-search-mcp-bridge#v1.0.1 --version
```

Ready-to-copy client configs live in [`configs/`](configs/README.md) for Claude Desktop, Claude Code, Cursor and VS Code. The package manifest also reserves the npm name `job-search-mcp-bridge@1.0.1` for the same release.

For `mcpServers` clients such as Claude Desktop or Cursor:

```json
{
  "mcpServers": {
    "job-search": {
      "command": "npx",
      "args": ["-y", "github:benthepythondev00/job-search-mcp-bridge#v1.0.1"],
      "env": {
        "MCPIZE_API_KEY": "YOUR_MCPIZE_API_KEY"
      }
    }
  }
}
```

For VS Code `.vscode/mcp.json`:

```json
{
  "servers": {
    "job-search": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "github:benthepythondev00/job-search-mcp-bridge#v1.0.1"],
      "env": {
        "MCPIZE_API_KEY": "YOUR_MCPIZE_API_KEY"
      }
    }
  }
}
```

Claude Code:

```bash
claude mcp add --transport stdio job-search \
  --env MCPIZE_API_KEY=YOUR_MCPIZE_API_KEY -- npx -y github:benthepythondev00/job-search-mcp-bridge#v1.0.1
```

Environment variables:

| Variable | Required | Purpose |
|---|---|---|
| `MCPIZE_API_KEY` | yes | MCPize API key for the hosted server, sent as `Authorization: Bearer <key>`. |
| `JOB_SEARCH_MCP_URL` | no | Another compatible Streamable HTTP endpoint. Defaults to `https://job-search-remote-german-jobs.mcpize.run/mcp`. |

Check the command without connecting:

```bash
npx -y github:benthepythondev00/job-search-mcp-bridge#v1.0.1 --help
npx -y github:benthepythondev00/job-search-mcp-bridge#v1.0.1 --version
```

Running the command alone waits for MCP input from a host. It is not an interactive terminal.

## Live tool schema and docs

The hosted server stays the source of truth and the bridge forwards its tools live. These committed snapshots make the repository readable and testable without a key:

| File | Contents |
|---|---|
| `schema/tools.json` | Raw `tools/list` response captured from the hosted server on 2026-12-21 (server 2.14.7, 4 tools). |
| `schema/server.json` | `initialize` handshake snapshot with protocol version, capabilities and server instructions. |
| `docs/tools.md` | Every tool parameter, type, required flag and default, generated from the live schema. |
| `examples/sample-output.json` | One real `search_all_jobs` response captured on 2026-12-21 (1 remote row and 1 Arbeitsagentur row from Berlin). |
| `scripts/smoke.mjs` | Live smoke test for the hosted endpoint and bridge. |

## Tools

Every tool is read-only with the annotations `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true` and `openWorldHint: true`.

| Tool | What it returns | Main inputs | Cap |
|---|---|---|---|
| `search_remote_jobs` | Jobs from Arbeitnow, Jobicy, Himalayas, RemoteOK, Remotive, Working Nomads and We Work Remotely. Every row carries `remote_scope`, `eligible_locations`, `eligibility_evidence`, `work_arrangement`, `visa_sponsorship` and a validated canonical apply URL. | `queries`, `platforms`, `eligible_from`, `include_unclear_eligibility`, `exclude_hybrid`, `visa_sponsorship_only`, `min_salary_usd`, `salary_only`, `job_types`, `seniority_levels`, `exclude_keywords`, `company_keywords`, `location_keywords`, `posted_within_days`, `include_description`, `fields`, `limit` | 30 jobs |
| `search_german_jobs` | Germany's federal Arbeitsagentur Jobsuche rows with reference, title, employer, city, region, Homeoffice flag, details availability and canonical `arbeitsagentur.de` URL. | `keywords`, `locations`, `radius_km` (0-200), `offer_type` (1 Employment, 2 Self-employment, 4 Ausbildung, 34 Internship), `work_schedules` (vz, tz, snw, ho, mj), `posted_within_days`, `include_temporary_agencies`, `include_description`, `fields`, `limit` | 30 jobs |
| `get_german_job_details` | Full details and public employer contacts for one Arbeitsagentur reference. When the detail endpoint returns 404 or omits fields, returns the search row with `details_available: false` and the canonical URL. | `reference`, `fallback_summary`, `include_description` | One reference |
| `search_all_jobs` | Remote boards and Arbeitsagentur in one call, with per-source failures in `sources_failed` instead of failing the call. | `query`, `eligible_from`, `german_locations`, `exclude_hybrid`, `visa_sponsorship_only`, `posted_within_days`, `include_description`, `fields`, `limit` | 30 jobs |

## MCP resources

The remote server currently returns an empty resource list. The STDIO bridge adds five read-only documentation resources under `job-search://` and forwards any resources or resource templates the remote server exposes. MCP clients can list them with `resources/list` and read them with `resources/read`:

| Resource URI | Contents |
|---|---|
| `job-search://docs/tools` | The four tools, limits and tool annotations. |
| `job-search://docs/remote-boards` | The seven remote boards and country eligibility rules. |
| `job-search://docs/german-jobs` | Arbeitsagentur filters, offer types and work schedules. |
| `job-search://docs/plans` | Live Free, Individual and Power plans. |
| `job-search://docs/bridge` | Environment variables and copy-paste client setup. |

## Try it

Try the free interactive sample on Listingrail: [Remote and German job search](https://listingrail.com/tools/remote-german-job-search/). It filters 50 saved postings by role, remote country and German city and exports a CSV.

Example first prompts:

- "Find remote Python jobs I can do from Germany, exclude hybrid roles, and search Arbeitsagentur for Softwareentwickler in Berlin."
- "Which UK remote customer support roles offer visa sponsorship?"
- "Show me Ausbildung roles in München on Arbeitsagentur."

Example saved row from Arbeitsagentur snapshot (2026-12-15, shortened):

```json
{
  "reference": "10001-1004161311-S",
  "title": "Softwareentwickler (m/w/d)",
  "employer": "GASAG AG",
  "city": "Berlin",
  "salary_from": 72600,
  "salary_to": 83000,
  "home_office_possible": true,
  "url": "https://www.arbeitsagentur.de/jobsuche/jobdetail/10001-1004161311-S"
}
```

Example saved row from Remote Jobs snapshot (2026-12-15, shortened):

```json
{
  "title": "Senior Programmatic Trader (m/f/d)",
  "company": "Kayzen",
  "location": "Europe",
  "remote_scope": "restricted",
  "job_type": "Full-time",
  "platform": "jobicy",
  "url": "https://jobicy.com/jobs/162166-senior-programmatic-trader-m-f-d"
}
```

## Limits and sources

- One tool call uses one MCPize call and returns at most 30 jobs, 15 by default. Remote searches accept up to 10 queries and 10 filter values per list; German searches accept up to 10 keywords and 10 locations.
- Remote boards publish different fields. A missing salary or date is returned as null, never guessed.
- Remote eligibility is read from the employer's text. `remote_scope` is `worldwide`, `restricted` or `unknown`; `eligibility_evidence` quotes the sentence used. Check the original posting for work authorization rules.
- Arbeitsagentur detail fallbacks keep the canonical URL and mark `details_available: false` instead of failing the call.
- Calls are stateless: no monitor state, history or cookies are kept between calls.
- This is an independent product and is not affiliated with or endorsed by the job boards or Arbeitsagentur.

## Registry and directories

- Official MCP Registry: `io.github.benthepythondev00/job-search-remote-german-jobs` (remote endpoint; the v1.0.1 manifest adds the npm package).
- Glama: [job-search-remote-german-jobs](https://glama.ai/mcp/connectors/io.github.benthepythondev00/job-search-remote-german-jobs).
- MCPize: [job-search-remote-german-jobs](https://mcpize.com/mcp/job-search-remote-german-jobs).
- Listingrail sample page: [Remote and German job search](https://listingrail.com/tools/remote-german-job-search/).

## Develop and test

```bash
npm ci --ignore-scripts
npm run check
npm test
```

Unit tests use an in-memory MCP upstream and do not contact production. For a live check, set `MCPIZE_API_KEY` and run:

```bash
npm run smoke
```

Set `SMOKE_TOOL=search_german_jobs` and `SMOKE_ARGS='{"keywords":["Softwareentwickler"],"locations":["Berlin"],"limit":1}'` to include one live tool call. `SMOKE_URL` overrides the endpoint.

## License

MIT, copyright 2026 benthepythondev00.
