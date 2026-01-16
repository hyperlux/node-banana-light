# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Development Commands

```bash
npm run dev      # Start Next.js dev server at http://localhost:3000
npm run build    # Build for production
npm run start    # Start production server
npm run lint     # Run Next.js linting
```

## Environment Setup

Create `.env.local` in the root directory:
```
GEMINI_API_KEY=your_gemini_api_key
OPENAI_API_KEY=your_openai_api_key  # Optional, for OpenAI LLM provider
```

## Architecture Overview

Node Banana is a node-based visual workflow editor for AI image generation. Users drag nodes onto a React Flow canvas, connect them via typed handles, and execute pipelines that call AI APIs.

### Core Stack
- **Next.js 16** (App Router) with TypeScript
- **@xyflow/react** (React Flow) for the node editor canvas
- **Konva.js / react-konva** for canvas annotation drawing
- **Zustand** for state management (single store pattern)

### Key Files

| Purpose | Location |
|---------|----------|
| Central workflow state & execution logic | `src/store/workflowStore.ts` |
| All TypeScript type definitions | `src/types/index.ts` |
| Main canvas component & connection validation | `src/components/WorkflowCanvas.tsx` |
| Base node component (shared by all nodes) | `src/components/nodes/BaseNode.tsx` |
| Image generation API route | `src/app/api/generate/route.ts` |
| LLM text generation API route | `src/app/api/llm/route.ts` |
| Cost calculations | `src/utils/costCalculator.ts` |
| Grid splitting utility | `src/utils/gridSplitter.ts` |

### State Management

All application state lives in `workflowStore.ts` using Zustand. Key patterns:
- `useWorkflowStore()` hook provides access to nodes, edges, and all actions
- `executeWorkflow(startFromNodeId?)` runs the pipeline via topological sort
- `getConnectedInputs(nodeId)` retrieves upstream data for a node
- `updateNodeData(nodeId, partialData)` updates node state
- Auto-save runs every 90 seconds when enabled

### Execution Flow

1. User clicks Run or presses `Cmd/Ctrl+Enter`
2. `executeWorkflow()` performs topological sort on node graph
3. Nodes execute in dependency order, calling APIs as needed
4. `getConnectedInputs()` provides upstream images/text to each node
5. Locked groups are skipped; pause edges halt execution

## AI Models

Image generation models (these exist and are recently released):
- `gemini-2.5-flash-preview-image-generation` → internal name: `nano-banana`
- `gemini-3-pro-image-preview` → internal name: `nano-banana-pro`

LLM models:
- Google: `gemini-2.5-flash`, `gemini-3-flash-preview`, `gemini-3-pro-preview`
- OpenAI: `gpt-4.1-mini`, `gpt-4.1-nano`
- Anthropic: `claude-sonnet-4-5` (via Claude Code CLI subprocess, no API key needed)

## Node Types

| Type | Purpose | Inputs | Outputs |
|------|---------|--------|---------|
| `imageInput` | Load/upload images | reference | image |
| `annotation` | Draw on images (Konva) | image | image |
| `prompt` | Text prompt input | none | text |
| `nanoBanana` | AI image generation | image, text | image |
| `llmGenerate` | AI text generation | text, image | text |
| `splitGrid` | Split image into grid cells | image | reference |
| `output` | Display final result | image | none |

## Node Connection System

### Handle Types

| Handle Type | Data Format | Description |
|-------------|-------------|-------------|
| `image` | Base64 data URL | Visual content |
| `text` | String | Text content |

### Connection Rules

1. **Type Matching**: Handles only connect to matching types (`image`→`image`, `text`→`text`)
2. **Direction**: Connections flow from source (output) to target (input)
3. **Multiplicity**: Image inputs accept multiple connections; text inputs accept one

### Data Flow in `getConnectedInputs`

Returns `{ images: string[], text: string | null }`.

**Image data extracted from:**
- `imageInput` → `data.image`
- `annotation` → `data.outputImage`
- `nanoBanana` → `data.outputImage`

**Text data extracted from:**
- `prompt` → `data.prompt`
- `llmGenerate` → `data.outputText`

## Keyboard Shortcuts

- `Cmd/Ctrl + Enter` - Run workflow
- `Cmd/Ctrl + C/V` - Copy/paste nodes
- `Shift + P` - Add prompt node at center
- `Shift + I` - Add image input node
- `Shift + G` - Add generate (nanoBanana) node
- `Shift + L` - Add LLM node
- `Shift + A` - Add annotation node
- `H` - Stack selected nodes horizontally
- `V` - Stack selected nodes vertically
- `G` - Arrange selected nodes in grid

## Adding New Node Types

1. Define the data interface in `src/types/index.ts`
2. Add to `NodeType` union in `src/types/index.ts`
3. Create default data in `createDefaultNodeData()` in `workflowStore.ts`
4. Add dimensions to `defaultDimensions` in `workflowStore.ts`
5. Create the component in `src/components/nodes/`
6. Export from `src/components/nodes/index.ts`
7. Register in `nodeTypes` in `WorkflowCanvas.tsx`
8. Add minimap color in `WorkflowCanvas.tsx`
9. Update `getConnectedInputs()` if the node produces consumable output
10. Add execution logic in `executeWorkflow()` if the node requires processing
11. Update `ConnectionDropMenu.tsx` to include the node in source/target lists

### Handle Naming Convention

Use descriptive handle IDs matching the data type:
- `id="image"` for image data
- `id="text"` for text data

### Validation

- Connection validation: `isValidConnection()` in `WorkflowCanvas.tsx`
- Workflow validation: `validateWorkflow()` in `workflowStore.ts`

## API Routes

All routes in `src/app/api/`:

| Route | Timeout | Purpose |
|-------|---------|---------|
| `/api/generate` | 5 min | Image generation via Gemini |
| `/api/llm` | 1 min | Text generation (Google/OpenAI) |
| `/api/workflow` | default | Save/load workflow files |
| `/api/save-generation` | default | Auto-save generated images |
| `/api/logs` | default | Session logging |

## localStorage Keys

- `node-banana-workflow-configs` - Project metadata (paths)
- `node-banana-workflow-costs` - Cost tracking per workflow
- `node-banana-nanoBanana-defaults` - Sticky generation settings
- `node-banana-api-keys` - User-configured API keys (Gemini, OpenAI)

## Recent Session: 2026-01-14

### Fork Created
- Forked from `shrimbly/node-banana` to `hyperlux/node-banana-light`
- Git remotes: `origin` → fork, `upstream` → original

### Features Added

#### 1. API Key Input UI
Added ability to configure API keys directly in the UI instead of .env.local:

**Files modified:**
- `src/store/workflowStore.ts` - Added `geminiApiKey`, `openaiApiKey` state + localStorage persistence
- `src/components/Header.tsx` - Settings gear icon now always visible (not just when project configured)
- `src/components/ProjectSetupModal.tsx` - Added API key input fields with show/hide toggles
- `src/app/api/generate/route.ts` - Accepts `X-Gemini-Key` header
- `src/app/api/llm/route.ts` - Accepts `X-Gemini-Key` and `X-OpenAI-Key` headers
- `src/app/api/quickstart/route.ts` - Accepts `X-Gemini-Key` header
- `src/components/quickstart/PromptWorkflowView.tsx` - Sends API key header
- `src/components/quickstart/QuickstartTemplatesView.tsx` - Sends API key header

#### 2. Claude (Anthropic) as LLM Provider
Added Claude Sonnet 4.5 as an LLM option using Claude Code CLI subprocess (no API key needed):

**Files modified:**
- `src/types/index.ts` - Added `"anthropic"` to `LLMProvider`, `"claude-sonnet-4-5"` to `LLMModelType`
- `src/components/nodes/LLMGenerateNode.tsx` - Added Anthropic provider with Claude Sonnet 4.5 model
- `src/app/api/llm/route.ts` - Added `generateWithClaude()` function using `claude --print` subprocess

**How Claude integration works:**
```typescript
// Calls Claude Code CLI directly - no API key needed
execAsync(`claude --print --dangerously-skip-permissions '${prompt}'`)
```

**Limitation:** Claude CLI subprocess doesn't support image inputs (ignored with warning)

#### 3. "Improve Prompt" Button (Claude Code CLI)
Added a button to the Prompt node that enhances prompts using Claude Code CLI:

**Files created/modified:**
- `src/app/api/improve-prompt/route.ts` - New API route that calls `claude --print` with a meta-prompt
- `src/components/nodes/PromptNode.tsx` - Added "Improve" button with sparkle icon

**How it works:**
1. User types a prompt like "a cat sitting"
2. Clicks the purple "Improve" button (✨)
3. Claude Code CLI is called to enhance the prompt
4. Prompt is replaced with improved version

**No API key needed** - uses existing Claude Code CLI access.

### TODO / Not Yet Verified
- Test that Anthropic option appears in LLM Generate node dropdown (user reported not seeing it - may need hard refresh)
- Test the "Improve" button in Prompt node
