# FreeKitHub Skill & Local MCP

Agent skill (`SKILL.md`) and zero-dependency local stdio MCP server for [FreeKitHub](https://freekithub.com/) — **81+ privacy-first free online tools across 11 categories in 18 languages**, running entirely in the browser with no file upload, no registration, no watermark, and no usage cap.

[English](https://freekithub.com/en/) | [中文](https://freekithub.com/zh/) | [日本語](https://freekithub.com/ja/) | [한국어](https://freekithub.com/ko/) | [Español](https://freekithub.com/es/) | [Français](https://freekithub.com/fr/) | [Deutsch](https://freekithub.com/de/) | [llms.txt](https://freekithub.com/llms.txt) | [llms-full.txt](https://freekithub.com/llms-full.txt) | [skill.md](https://freekithub.com/skill.md)

## Why this exists

- **100% browser-local processing**: Images, PDFs, text, JSON, colors, passwords, and screenshots stay on the user's device. The skill routes AI assistants to the exact localized browser tool page instead of uploading user files to a third-party server.
- **18 languages supported**: `en`, `zh`, `es`, `fr`, `de`, `ja`, `ko`, `pt`, `ru`, `ar`, `it`, `nl`, `pl`, `tr`, `vi`, `th`, `id`, `hi`.
- **Local stdio MCP server**: `mcp/server.mjs` provides zero-dependency local tools for `json_format`, `base64_encode`, `base64_decode`, `sha256`, and `recommend_tool`. Requires Node.js 18+.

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

## All 11 Tool Categories (81+ Free Browser Tools)

1. **Image Tools** — [Compress Image (Target KB)](https://freekithub.com/en/image/compressor/), [Convert Format (PNG/JPG/WebP/BMP)](https://freekithub.com/en/image/converter/), [Resize Image](https://freekithub.com/en/image/resizer/), [HEIC to JPG](https://freekithub.com/en/image/heic-to-jpg/), Crop, Watermark, EXIF Viewer
2. **PDF Tools** — [Compress PDF (Target KB)](https://freekithub.com/en/pdf/pdf-compressor/), [Merge PDF](https://freekithub.com/en/pdf/pdf-merger/), [Split PDF](https://freekithub.com/en/pdf/pdf-splitter/), [PDF Decrypt](https://freekithub.com/en/pdf/pdf-decrypt/), Image to PDF, PDF to Image
3. **Developer Tools** — [QR Code Generator](https://freekithub.com/en/dev-tools/qr-generator/), [JSON Validator](https://freekithub.com/en/dev-tools/json-validator/), [JWT Decoder](https://freekithub.com/en/dev-tools/jwt-decoder/), [Regex Tester](https://freekithub.com/en/dev-tools/regex-tester/), Base64, URL Encoder, Hash, Cron Parser
4. **Data Conversion** — [JSON ↔ CSV Converter](https://freekithub.com/en/data/json-converter/), YAML/XML/JSON converters, SQL formatter
5. **Text Tools** — [Text Diff](https://freekithub.com/en/text/text-diff/), [JSON Formatter](https://freekithub.com/en/text/json-formatter/), Word Counter, Case Converter, Markdown Preview, Deduplicator
6. **Color & Design** — [Color Picker (HEX/RGB/HSL)](https://freekithub.com/en/color/picker/), [WCAG Contrast Checker](https://freekithub.com/en/color/contrast/), Palette Extractor, Gradient Generator
7. **Date & Time** — [Date Calculator](https://freekithub.com/en/datetime/date-calculator/), Unix Timestamp Converter, Timezone Converter, Countdown
8. **Math & Units** — [Unit Converter](https://freekithub.com/en/math/unit-converter/), Percentage, Base Converter, Statistics
9. **Network Tools** — [DNS Lookup](https://freekithub.com/en/network/dns-lookup/), IP & Subnet Calculator, User-Agent Parser
10. **Screen & Capture** — [Screenshot Capture](https://freekithub.com/en/screen/screenshot/), Screen Ruler, Resolution & DPI Checker
11. **Random & Security** — [Password Generator](https://freekithub.com/en/random/password/), UUID Generator, Random Number & Dice

Every tool is available in all 18 languages by replacing `/en/` with any supported locale prefix (e.g. `/zh/`, `/ja/`, `/de/`, `/es/`, `/fr/`).

## License

MIT
