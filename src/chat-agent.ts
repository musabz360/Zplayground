import { Stagehand } from "@browserbasehq/stagehand";
import { Browserbase } from "@browserbasehq/sdk";
import { StagehandToolkit } from '@langchain/community/agents/toolkits/stagehand';
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { ChatOpenAI } from "@langchain/openai";
import { createAllWorkflowTools, ToolExecutionContext } from './workflow-system/index.js';
import dotenv from 'dotenv';
import * as readline from 'readline';

// Load environment variables
dotenv.config();

/**
 * Interactive CLI Chat with ReactAgent
 * Supports both Stagehand tools and workflow execution
 */
class AgentChat {
    private stagehand: Stagehand | null = null;
    private agent: any = null;
    private rl: readline.Interface;
    private conversationHistory: any[] = [];

    constructor() {
        // Create readline interface for CLI input
        this.rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });
    }

    /**
     * Initialize the agent with both Stagehand and Workflow tools
     */
    async initialize(): Promise<void> {
        try {
            console.log("🚀 Initializing Enhanced ReactAgent...");
            
            // Step 1: Create Browserbase session and configure Stagehand
            const bb = new Browserbase({
                apiKey: process.env.BROWSERBASE_API_KEY!
            });
            const session = await bb.sessions.create({
                projectId: process.env.BROWSERBASE_PROJECT_ID!
            });
            console.log("🆔 Browserbase Session ID:", session.id);

            this.stagehand = new Stagehand({
                env: "BROWSERBASE",
                verbose: 1, // Reduced verbosity for chat
                enableCaching: false,
                headless: false,
                domSettleTimeoutMs: 3000,
                browserbaseSessionID: session.id,
            });

            await this.stagehand.init();
            console.log("✅ Stagehand initialized");
            
            // Step 2: Create Stagehand toolkit
            const stagehandToolkit = await StagehandToolkit.fromStagehand(this.stagehand);
            console.log("✅ Stagehand toolkit created");
            
            // Step 3: Create workflow tools
            const workflowContext: ToolExecutionContext = {
                stagehand: this.stagehand,
                workflowData: undefined,
                parameterValues: undefined,
                executionOptions: undefined
            };
            
            const workflowTools = createAllWorkflowTools(workflowContext, './src/workflows');
            console.log("✅ Workflow tools created");
            
            // Step 4: Create LLM
            const llm = new ChatOpenAI({
                model: "gpt-4",
                temperature: 0.1, // Slightly more creative for conversation
                openAIApiKey: process.env.OPENAI_API_KEY,
            });
            
            // Step 5: Create ReactAgent with ALL tools
            this.agent = createReactAgent({
                llm,
                tools: [
                    ...stagehandToolkit.tools,  // Browser automation tools
                    ...workflowTools            // Workflow management tools
                ],
            });
            
            console.log("✅ ReactAgent created with both Stagehand and Workflow tools");
            console.log(`📊 Total tools available: ${stagehandToolkit.tools.length + workflowTools.length}`);
            
            // Show available tools
            console.log("\n🛠️ Available Tool Categories:");
            console.log("   🌐 Stagehand Tools: navigate, act, observe, extract");
            console.log("   📋 Workflow Tools: list, select, execute, status");
            
        } catch (error) {
            console.error("❌ Failed to initialize agent:", error);
            throw error;
        }
    }

    /**
     * Start the interactive chat session
     */
    async startChat(): Promise<void> {
        console.log("\n" + "=".repeat(60));
        console.log("🤖 ReactAgent Chat - Enhanced with Workflows");
        console.log("=".repeat(60));
        console.log("💡 You can:");
        console.log("   • Use Stagehand tools: 'Navigate to google.com'");
        console.log("   • Use Workflow tools: 'List available workflows'");
        console.log("   • Mix both: 'Navigate to site, then run login workflow'");
        console.log("   • Type 'help' for examples");
        console.log("   • Type 'quit' or 'exit' to end");
        console.log("=".repeat(60));
        
        // Add initial system context
        this.conversationHistory.push({
            role: "system",
            content: `You are an enhanced browser automation agent with access to both Stagehand tools and workflow execution capabilities. 

STAGEHAND TOOLS:
- stagehand_navigate: Navigate to URLs
- stagehand_act: Interact with page elements (click, type, etc.)
- stagehand_observe: Observe and describe page content
- stagehand_extract: Extract structured data from pages

WORKFLOW TOOLS:
- workflow_list: List all available JSON workflows
- workflow_select: Select and load a specific workflow
- workflow_execute: Execute a workflow with parameters
- workflow_status: Get workflow details

You can use these tools individually or combine them. Be conversational and helpful. When users ask about workflows, show them what's available. When they want to execute workflows, guide them through parameter requirements.`
        });
        
        this.promptUser();
    }

    /**
     * Prompt user for input
     */
    private promptUser(): void {
        this.rl.question("\n🗣️  You: ", async (input) => {
            await this.handleUserInput(input.trim());
        });
    }

    /**
     * Handle user input and get agent response
     */
    private async handleUserInput(input: string): Promise<void> {
        if (!input) {
            this.promptUser();
            return;
        }

        // Handle special commands
        if (input.toLowerCase() === 'quit' || input.toLowerCase() === 'exit') {
            await this.cleanup();
            return;
        }

        if (input.toLowerCase() === 'help') {
            this.showHelp();
            this.promptUser();
            return;
        }

        if (input.toLowerCase() === 'clear') {
            console.clear();
            this.promptUser();
            return;
        }

        try {
            console.log("\n🤖 Agent: Thinking...");
            
            // Add user message to conversation
            this.conversationHistory.push({
                role: "user",
                content: input
            });

            // Get agent response
            const result = await this.agent.invoke({
                messages: this.conversationHistory
            });

            // Extract the agent's response
            const agentMessage = result.messages[result.messages.length - 1];
            console.log(`\n🤖 Agent: ${agentMessage.content}`);

            // Add agent response to conversation
            this.conversationHistory.push({
                role: "assistant", 
                content: agentMessage.content
            });

        } catch (error) {
            console.error("\n❌ Agent Error:", error);
            console.log("💡 Try rephrasing your request or type 'help' for examples");
        }

        this.promptUser();
    }

    /**
     * Show help with example prompts
     */
    private showHelp(): void {
        console.log("\n📚 Help - Example Prompts:");
        console.log("\n🌐 STAGEHAND EXAMPLES:");
        console.log("   • 'Navigate to https://google.com'");
        console.log("   • 'Click on the search box and type hello world'");
        console.log("   • 'Observe what is on this page'");
        console.log("   • 'Extract all links from this page'");
        
        console.log("\n📋 WORKFLOW EXAMPLES:");
        console.log("   • 'List all available workflows'");
        console.log("   • 'Show me workflows related to login'");
        console.log("   • 'Execute the google.com workflow with searchQuery=test'");
        console.log("   • 'Run the login workflow with username=testuser password=testpass'");
        
        console.log("\n🔄 COMBINED EXAMPLES:");
        console.log("   • 'Navigate to a login page, then run the login workflow'");
        console.log("   • 'List workflows, help me pick one, then execute it'");
        console.log("   • 'Go to google.com and then run the search workflow'");
        
        console.log("\n⚙️ SPECIAL COMMANDS:");
        console.log("   • 'help' - Show this help");
        console.log("   • 'clear' - Clear screen");
        console.log("   • 'quit' or 'exit' - End session");
    }

    /**
     * Cleanup resources
     */
    private async cleanup(): Promise<void> {
        console.log("\n🧹 Cleaning up...");
        
        this.rl.close();
        
        if (this.stagehand) {
            try {
                await this.stagehand.close();
                console.log("✅ Browser closed");
            } catch (error) {
                console.warn("⚠️ Error closing browser:", error);
            }
        }
        
        console.log("👋 Goodbye!");
        process.exit(0);
    }
}

/**
 * Main execution
 */
async function main() {
    const chat = new AgentChat();
    
    try {
        await chat.initialize();
        await chat.startChat();
    } catch (error) {
        console.error("🔥 Fatal error:", error);
        process.exit(1);
    }
}

// Handle process termination
process.on('SIGINT', async () => {
    console.log("\n\n🛑 Received interrupt signal");
    process.exit(0);
});

process.on('SIGTERM', async () => {
    console.log("\n\n🛑 Received termination signal");
    process.exit(0);
});

// Run the chat
console.log("🚀 Starting ReactAgent Chat...");
main().catch(console.error);
