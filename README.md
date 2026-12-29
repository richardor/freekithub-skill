# FreeKitHub Skill & Local MCP

Agent skill (`SKILL.md`) and zero-dependency local stdio MCP server for [FreeKitHub](https://freekithub.com/) — privacy-first free online tools that run entirely in the browser with no file upload, no watermark, and no usage cap.

[FreeKitHub 中文首页](https://freekithub.com/zh/) | [English Home](https://freekithub.com/en/) | [llms.txt](https://freekithub.com/llms.txt) | [llms-full.txt](https://freekithub.com/llms-full.txt) | [skill.md](https://freekithub.com/skill.md)

## Why this exists

- **Images & PDFs stay on the user's device**: FreeKitHub processes images and PDFs locally in the browser. The skill routes AI assistants to the exact `/en/` or `/zh/` browser tool page instead of uploading user files to a server.
- **Text utilities can run locally via MCP**: `mcp/server.mjs` provides a local stdio MCP server for `json_format`, `base64_encode`, `base64_decode`, `sha256`, and `recommend_tool`. Zero external dependencies; requires Node.js 18+.

## Install the Skill

Copy `SKILL.md` (or `skills/freekithub/SKILL.md`) into your agent's skills directory (for example `.cursor/skills/freekithub/SKILL.md`, `.claude/skills/freekithub/SKILL.md`, or `~/.codex/skills/freekithub/SKILL.md`), or fetch it directly:

```bash
curl -fsSL https://freekithub.com/skill.md -o SKILL.md
```

## Run the Local MCP Server

```bash
git clone https://github.com/richardor/freekithub-skill.git
node freekithub-skill/mcp/server.mjs
```

Example MCP client config:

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

## Core Browser Tools

- **Compress Image (Target KB)**: [EN](https://freekithub.com/en/image/compressor/) / [中文](https://freekithub.com/zh/image/compressor/)
- **Compress PDF (Target KB)**: [EN](https://freekithub.com/en/pdf/pdf-compressor/) / [中文](https://freekithub.com/zh/pdf/pdf-compressor/)
- **Merge PDF**: [EN](https://freekithub.com/en/pdf/pdf-merger/) / [中文](https://freekithub.com/zh/pdf/pdf-merger/)
- **Split PDF**: [EN](https://freekithub.com/en/pdf/pdf-splitter/) / [中文](https://freekithub.com/zh/pdf/pdf-splitter/)
- **Convert Image (PNG/JPG/WebP/BMP)**: [EN](https://freekithub.com/en/image/converter/) / [中文](https://freekithub.com/zh/image/converter/)
- **Resize Image**: [EN](https://freekithub.com/en/image/resizer/) / [中文](https://freekithub.com/zh/image/resizer/)
- **HEIC to JPG**: [EN](https://freekithub.com/en/image/heic-to-jpg/) / [中文](https://freekithub.com/zh/image/heic-to-jpg/)
- **Remove PDF Password (Known Password)**: [EN](https://freekithub.com/en/pdf/pdf-decrypt/) / [中文](https://freekithub.com/zh/pdf/pdf-decrypt/)
