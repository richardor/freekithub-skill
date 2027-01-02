# FreeKitHub Skill & MCP Server

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-richardor-freekithub-skill-ded60628/badge.svg)](https://www.tensorblock.co/mcp/servers/github-richardor-freekithub-skill-ded60628)

Official agent skill and Model Context Protocol (MCP) server for [FreeKitHub](https://freekithub.com) — **80 free, privacy-first browser tools** across **11 categories** and **18 step-by-step guides**, localized in **19 languages** (`en, zh, es, fr, de, ja, ko, pt, ru, ar, hi, it, nl, sv, tr, pl, th, vi, id`).

- **Privacy-first**: Image, PDF, text, data, color, math, and screen tools run locally in your browser. User files are never uploaded.
- **22 zero-dependency MCP tools**:
  - **Discovery (80 tools × 18 guides × 19 languages)**: `search_tools`, `recommend_tool`
  - **Dev & Text**: `json_format`, `base64_encode`, `base64_decode`, `sha256`, `url_encode`, `url_decode`, `uuid_generate`, `timestamp_convert`, `jwt_decode`, `text_diff`, `regex_test`, `json_to_csv`, `csv_to_json`, `word_count`, `color_convert`
  - **Translation Pipeline Helpers**: `json_i18n_extract`, `json_i18n_merge`, `srt_parse`, `srt_rebuild`, `placeholder_validate`

## Remote MCP (Zero Install)

Connect directly to the stateless Streamable HTTP endpoint:

`https://freekithub.com/mcp`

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

## Local stdio MCP

```bash
git clone https://github.com/richardor/freekithub-skill.git
node freekithub-skill/mcp/server.mjs
```

### Cursor / Claude Desktop
```json
{
  "mcpServers": {
    "freekithub": {
      "command": "node",
      "args": ["/path/to/freekithub-skill/mcp/server.mjs"]
    }
  }
}
```

## Agent Skill

- Skill file: [`SKILL.md`](./SKILL.md) (also served live at `https://freekithub.com/skill.md`)
- LLM index: `https://freekithub.com/llms.txt` and `https://freekithub.com/llms-full.txt`
- Well-known MCP discovery: `https://freekithub.com/.well-known/mcp.json` (and [`server.json`](./server.json))
