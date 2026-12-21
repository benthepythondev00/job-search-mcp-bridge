# Claude Code

Use the hosted HTTP endpoint directly:

```bash
claude mcp add --transport http --scope user job-search \
  https://job-search-remote-german-jobs.mcpize.run/mcp \
  --header "Authorization: Bearer YOUR_MCPIZE_API_KEY"
```

Or run the thin STDIO bridge with npx:

```bash
claude mcp add --scope user \
  --env MCPIZE_API_KEY=YOUR_MCPIZE_API_KEY \
  job-search -- npx -y github:benthepythondev00/job-search-mcp-bridge#v1.0.1
```

For a project file, copy `configs/claude-code.json` to `.mcp.json` in the project root and replace `YOUR_MCPIZE_API_KEY`.
