# Stagehand Form Automation

This project demonstrates web form automation using Stagehand and LangChain JS.

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Set up environment variables:**
   ```bash
   # Edit .env and add your OpenAI API key
   OPENAI_API_KEY=your-actual-openai-api-key
   ```

3. **Run the automation:**
   ```bash
   npm start
   ```

## What This Demo Does

1. **Configures Stagehand for local development** (no Browserbase needed)
2. **Creates a LangChain agent** with Stagehand tools
3. **Automates form filling** on a test website (httpbin.org/forms/post)
4. **Demonstrates both agent-based and direct tool usage**

## Features

- ✅ Local Stagehand configuration
- ✅ LangChain integration with React agent
- ✅ Form automation with natural language instructions
- ✅ Error handling and resource cleanup
- ✅ Direct tool usage examples

## Configuration Options

The script includes two approaches:
1. **Agent-based automation** - Uses LangChain's React agent for complex workflows
2. **Direct tool usage** - Directly calls Stagehand tools for simpler tasks

## Available Tools

- **stagehand_navigate**: Navigate to specific URLs
- **stagehand_act**: Perform browser actions (clicking, typing, etc.)
- **stagehand_extract**: Extract structured data using schemas
- **stagehand_observe**: Analyze page elements and possible actions

## Troubleshooting

- Make sure you have Node.js 18+ installed
- Ensure your OpenAI API key is set in `.env`
- For local development, Stagehand will use your system's Chrome browser
- If you encounter issues, check the console output for detailed error messages

## Example Output

The script will:
1. Open a browser window (unless headless mode is enabled)
2. Navigate to the test form
3. Fill out all form fields automatically
4. Submit the form
5. Display the results in the console
