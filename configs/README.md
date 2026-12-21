# Client configs

Every config starts the same thin STDIO bridge with npx and sends requests to the hosted Streamable HTTP endpoint at `https://job-search-remote-german-jobs.mcpize.run/mcp`. Replace `YOUR_MCPIZE_API_KEY` with a key from [mcpize.com/mcp/job-search-remote-german-jobs](https://mcpize.com/mcp/job-search-remote-german-jobs).

| Client | File | Where it goes |
| --- | --- | --- |
| Claude Desktop | `configs/claude-desktop.json` | Merge the `job-search` entry into `claude_desktop_config.json`. |
| Claude Code | `configs/claude-code.md` | Run the one-line command, or copy `configs/claude-code.json` to `.mcp.json` in a project root. |
| Cursor | `configs/cursor.mcp.json` | Copy to `.cursor/mcp.json` in a project or `~/.cursor/mcp.json` globally. |
| VS Code | `configs/vscode.mcp.json` | Copy to `.vscode/mcp.json`. VS Code asks for the key once and does not store it in the repository. |

The command in every config is:

```bash
npx -y github:benthepythondev00/job-search-mcp-bridge#v1.0.1
```

The bridge forwards `tools/list`, `tools/call`, resources and prompts to the hosted server. Tool schemas and results stay current without editing this repository.

## Remote HTTP instead

Clients that support Streamable HTTP can skip the local bridge and connect to `https://job-search-remote-german-jobs.mcpize.run/mcp` with the header `Authorization: Bearer YOUR_MCPIZE_API_KEY`. The Claude Code section in `configs/claude-code.md` shows the command.
