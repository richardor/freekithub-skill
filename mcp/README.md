# FreeKitHub MCP Server

Privacy-first Model Context Protocol (MCP) server for [FreeKitHub](https://freekithub.com).

- **22 zero-dependency tools**:
  - **Discovery (80 tools × 18 guides × 19 languages)**: `search_tools`, `recommend_tool`
  - **Dev & Text**: `json_format`, `base64_encode`, `base64_decode`, `sha256`, `url_encode`, `url_decode`, `uuid_generate`, `timestamp_convert`, `jwt_decode`, `text_diff`, `regex_test`, `json_to_csv`, `csv_to_json`, `word_count`, `color_convert`
  - **Translation Pipeline Helpers**: `json_i18n_extract`, `json_i18n_merge`, `srt_parse`, `srt_rebuild`, `placeholder_validate`
- **File tasks stay local in the browser**: PDF, image, and spreadsheet tools return localized `https://freekithub.com/{lang}/{path}/` links and never upload user files.

## Option 1: Stateless Remote MCP (No Install)

Endpoint: `https://freekithub.com/mcp` (Streamable HTTP)

### Cursor (`.cursor/mcp.json`)
```json
{
  "mcpServers": {
    "freekithub": {
      "url": "https://freekithub.com/mcp"
    }
  }
}
```

### Claude Code
```bash
claude mcp add --transport http freekithub https://freekithub.com/mcp
```

## Option 2: Local stdio MCP

### Cursor / Claude Desktop
```json
{
  "mcpServers": {
    "freekithub": {
      "command": "node",
      "args": ["/path/to/freekithub-mcp/server.mjs"]
    }
  }
}
```

### Codex (`~/.codex/config.toml`)
```toml
[mcp_servers.freekithub]
command = "node"
args = ["/path/to/freekithub-mcp/server.mjs"]
```

## Tests

```bash
npm test
```
