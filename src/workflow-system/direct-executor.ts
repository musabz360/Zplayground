import { z } from 'zod';
import { 
  WorkflowData, 
  ParameterValues, 
  QueueItem, 
  CommandPatterns,
  DirectExecutorConfig,
  WorkflowExecutionResult 
} from './types.js';
import { ParameterManager } from './parameter-manager.js';

/**
 * Direct Executor - Executes workflow commands directly using Stagehand SDK
 * Based on the API replay service executeCommand and main functions
 */
export class DirectExecutor {
  private stagehand: any;
  private page: any;
  private agent?: any;
  private paramManager: ParameterManager;
  private config: DirectExecutorConfig;

  // Command patterns for parsing (same as API)
  private patterns: CommandPatterns = {
    goto: /page\.goto\("([^"]+)"\)/,
    wait: /page\.waitForTimeout\((\d+)\)/,
    act: /page\.act\((\{[\s\S]*\})\);?/,
    mouseWheel: /page\.mouse\.wheel\(([^)]+)\)/,
    keyboardType: /page\.keyboard\.type\(['"]([^'"]+)['"]\)/,
    keyboardPress: /page\.keyboard\.press\(['"]([^'"]+)['"]\)/,
    agentExecute: /agent\.execute\((\{[\s\S]*?\})\)/,
    extract: /page\.extract\((\{[\s\S]*?\})\)/,
    assert: /await assert\("([^"]+)",\s*(\d+),\s*"([^"]+)",\s*(\d+)\);?/
  };

  constructor(config: DirectExecutorConfig) {
    this.config = config;
    this.stagehand = config.stagehand;
    this.page = config.page;
    this.agent = config.agent;
    this.paramManager = new ParameterManager();
  }

  /**
   * Execute a complete workflow
   * Based on API's main() function
   */
  async executeWorkflow(
    workflow: WorkflowData, 
    paramValues: ParameterValues = {}
  ): Promise<WorkflowExecutionResult> {
    
    try {
      console.log(`🚀 Executing workflow: ${workflow.name} (${workflow.commands.length} commands)`);
      
      // Validate parameters
      const missingParams = this.paramManager.validateParameters(workflow, paramValues);
      if (missingParams.length > 0 && !this.config.enableRetries) {
        throw new Error(`Missing required parameters: ${missingParams.join(', ')}`);
      }
      
      // Build command queue
      const commandQueue: Record<number, QueueItem> = {};
      workflow.commands.forEach((command, i) => {
        commandQueue[i + 1] = { serial: i + 1, command, times: 1 };
      });
      
      let extractedRows: any[] = [];
      let remainingCommands: string[] = [];
      let extractFound = false;
      let extractResult: any = null;

      // Execute commands sequentially until extract command
      for (const serial of Object.keys(commandQueue)) {
        const { command, times } = commandQueue[+serial];
        
        for (let execution = 0; execution < times; execution++) {
          const processedCommand = this.paramManager.replaceParameters(command, paramValues);
          
          // Check if this is an extract command
          const extractMatch = processedCommand.match(this.patterns.extract);
          if (extractMatch) {
            extractFound = true;
            extractResult = await this.executeCommand(processedCommand);
            
            // Store remaining commands for loop execution
            const remainingSerials = Object.keys(commandQueue).filter(s => +s > +serial);
            remainingCommands = remainingSerials.map(s => commandQueue[+s].command);
            
            // Get extracted rows from the extract result
            if (extractResult && extractResult.rows) {
              extractedRows = extractResult.rows;
            }
            break;
          } else {
            await this.executeCommand(processedCommand);
          }
        }
        
        if (extractFound) {
          break;
        }
        
        delete commandQueue[+serial];
      }

      // If extract was found and we have remaining commands, execute them in a loop
      if (extractFound && remainingCommands.length > 0) {
        console.log(`🔄 Executing remaining ${remainingCommands.length} commands for each of ${extractedRows.length} extracted rows`);
        
        // Get headers from the extract result structure
        const headers = extractResult?.headers || [];
        const rows = extractResult?.rows || [];
        
        // Simple header mapping (can be enhanced with AI later)
        const headerMapping = this.createBasicHeaderMapping(headers, workflow.parameters);
        console.log(`🗺️  Header mapping:`, headerMapping);
        
        for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
          const rowData = rows[rowIndex];
          console.log(`📋 Processing row ${rowIndex + 1}/${rows.length}:`, rowData);
          
          // Create row-specific parameter values
          const rowParamValues: ParameterValues = {};
          for (const [param, header] of Object.entries(headerMapping)) {
            const headerIndex = headers.indexOf(header);
            if (headerIndex >= 0 && rowData && rowData[headerIndex]) {
              rowParamValues[param] = rowData[headerIndex];
            }
          }
          
          for (const command of remainingCommands) {
            const processedCommand = this.paramManager.replaceParameters(
              command, 
              { ...paramValues, ...rowParamValues }
            );
            await this.executeCommand(processedCommand);
          }
        }
      } else if (!extractFound) {
        // If no extract command found, execute remaining commands normally
        for (const serial of Object.keys(commandQueue)) {
          const { command, times } = commandQueue[+serial];
          
          for (let execution = 0; execution < times; execution++) {
            const processedCommand = this.paramManager.replaceParameters(command, paramValues);
            await this.executeCommand(processedCommand);
          }
          
          delete commandQueue[+serial];
        }
      }
      
      console.log("✅ Workflow execution completed!");
      
      return {
        success: true,
        message: "Workflow executed successfully",
        extractedData: extractResult,
        date: new Date().toISOString(),
        processedRows: extractedRows.length
      };
      
    } catch (error: any) {
      console.error("❌ Workflow execution failed:", error);
      return {
        success: false,
        message: "Workflow execution failed",
        error: error.message || String(error),
        date: new Date().toISOString()
      };
    }
  }

  /**
   * Execute a single command with proper error handling
   * Based on API's executeCommand function
   */
  private async executeCommand(command: string): Promise<any> {
    // Skip comments
    if (command.trim().startsWith('//')) {
      console.log(`📌 ${command}`);
      return null;
    }

    try {
      // Navigation
      const gotoMatch = command.match(this.patterns.goto);
      if (gotoMatch?.[1]) {
        console.log(`🌐 Navigating to: ${gotoMatch[1]}`);
        await this.page.goto(gotoMatch[1]);
        return null;
      }

      // Wait timeout
      const waitMatch = command.match(this.patterns.wait);
      if (waitMatch?.[1]) {
        const timeout = parseInt(waitMatch[1]);
        console.log(`⏱️ Waiting for ${timeout}ms`);
        await this.page.waitForTimeout(timeout);
        return null;
      }

      // Mouse wheel
      const mouseWheelMatch = command.match(this.patterns.mouseWheel);
      if (mouseWheelMatch?.[1]) {
        const [deltaX, deltaY] = mouseWheelMatch[1].split(',').map(s => parseInt(s.trim()));
        console.log(`🖱️ Mouse wheel: ${deltaX}, ${deltaY}`);
        await this.page.mouse.wheel(deltaX, deltaY);
        return null;
      }

      // Keyboard type
      const keyboardTypeMatch = command.match(this.patterns.keyboardType);
      if (keyboardTypeMatch?.[1]) {
        console.log(`⌨️ Typing: ${keyboardTypeMatch[1]}`);
        await this.page.keyboard.type(keyboardTypeMatch[1]);
        return null;
      }

      // Keyboard press
      const keyboardPressMatch = command.match(this.patterns.keyboardPress);
      if (keyboardPressMatch?.[1]) {
        console.log(`⌨️ Pressing key: ${keyboardPressMatch[1]}`);
        await this.page.keyboard.press(keyboardPressMatch[1]);
        return null;
      }

      // Page extract
      const extractMatch = command.match(this.patterns.extract);
      if (extractMatch?.[1]) {
        try {
          const extractConfig = JSON.parse(extractMatch[1]);
          console.log(`📊 Extracting data: ${extractConfig.instruction}`);
          
          // Convert JSON schema to Zod schema for Stagehand
          const zodSchema = z.object({
            headers: z.array(z.string()),
            rows: z.array(z.array(z.string())),
          });
          
          const result = await this.page.extract({
            instruction: extractConfig.instruction,
            schema: zodSchema,
            domSettleTimeoutMs: extractConfig.domSettleTimeoutMs || 10000,
            iframes: extractConfig.iframes || true,
          });
          
          console.log(`📊 Extracted data:`, result);
          
          if (result && result.rows) {
            console.log(`📈 Number of rows extracted: ${result.rows.length}`);
          }
          
          return result;
        } catch (error) {
          console.error(`❌ Error parsing page.extract() command: ${error}`);
          console.error(`Command: ${command}`);
        }
        return null;
      }

      // Page action
      const actMatch = command.match(this.patterns.act);
      if (actMatch?.[1]) {
        try {
          const actConfig = JSON.parse(actMatch[1]);
          console.log(`🎯 ${actConfig.method}: ${actConfig.description}`);
          await this.page.act(actConfig);
        } catch (error) {
          console.error(`❌ Error parsing page.act() command: ${error}`);
          console.error(`Command: ${command}`);
        }
        return null;
      }

      // Agent execute (if agent is available)
      const agentExecuteMatch = command.match(this.patterns.agentExecute);
      if (agentExecuteMatch?.[1] && this.agent) {
        try {
          const executeConfig = JSON.parse(agentExecuteMatch[1]);
          console.log(`🤖 Agent execute: ${executeConfig.instruction}`);
          
          const result = await this.executeWithTimeout(
            () => this.agent.execute(executeConfig),
            this.config.timeout || 45000
          );
          
          console.log(`✅ Agent execution completed successfully`);
          return result;
          
        } catch (error) {
          console.error(`❌ Error executing agent command: ${error}`);
          console.error(`Command: ${command}`);
        }
        return null;
      }

      console.warn(`⚠️ Unrecognized command: ${command}`);
      return null;
      
    } catch (error) {
      console.error(`❌ Error executing command: ${command}`, error);
      if (!this.config.enableRetries) {
        throw error;
      }
      return null;
    }
  }

  /**
   * Execute function with timeout
   */
  private async executeWithTimeout<T>(
    fn: () => Promise<T>, 
    timeoutMs: number
  ): Promise<T> {
    return Promise.race([
      fn(),
      new Promise<T>((_, reject) => 
        setTimeout(() => reject(new Error('Execution timeout')), timeoutMs)
      )
    ]);
  }

  /**
   * Create basic header mapping (simplified version of API's AI mapping)
   */
  private createBasicHeaderMapping(
    headers: string[], 
    parameters: string[]
  ): Record<string, string> {
    const mapping: Record<string, string> = {};
    
    for (const param of parameters) {
      // Try to find exact match first
      const exactMatch = headers.find(h => h.toLowerCase() === param.toLowerCase());
      if (exactMatch) {
        mapping[param] = exactMatch;
        continue;
      }
      
      // Try partial match
      const partialMatch = headers.find(h => 
        h.toLowerCase().includes(param.toLowerCase()) || 
        param.toLowerCase().includes(h.toLowerCase())
      );
      if (partialMatch) {
        mapping[param] = partialMatch;
        continue;
      }
      
      // Default to first header if no match found
      if (headers.length > 0) {
        mapping[param] = headers[0];
      }
    }
    
    return mapping;
  }
}
