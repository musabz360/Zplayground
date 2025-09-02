import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";
import { WorkflowLoader } from './workflow-loader.js';
import { DirectExecutor } from './direct-executor.js';
import { ParameterManager } from './parameter-manager.js';
import { 
  WorkflowData, 
  ParameterValues, 
  ToolExecutionContext,
  DirectExecutorConfig 
} from './types.js';

// Avoid deep generic inference errors with DynamicStructuredTool
const DynamicTool: any = DynamicStructuredTool;

/**
 * Workflow Tools - Custom tools for ReactAgent to manage and execute workflows
 * These tools integrate with the existing Stagehand toolkit
 */

/**
 * Tool to list available workflows
 */
export function createWorkflowListTool(workflowsDir: string = './workflows'): any {
  const tool: any = new (DynamicStructuredTool as any)({
    name: "workflow_list",
    description: "List all available JSON workflow files that can be executed. Shows workflow names, descriptions, and required parameters.",
    schema: z.object({
      filter: z
        .string()
        .describe("Optional filter to match workflow name, description, or id")
        .optional()
        .nullable(),
    }),
    func: async (input: any) => {
      const { filter } = input || {} as any;
      try {
        const loader = new WorkflowLoader(workflowsDir);
        
        let workflows;
        if (filter) {
          workflows = await loader.findWorkflowsByName(filter);
        } else {
          workflows = await loader.listAvailableWorkflows();
        }
        
        if (workflows.length === 0) {
          return "No workflows found" + (filter ? ` matching '${filter}'` : "");
        }
        
        const workflowList = workflows.map((w, index) => 
          `${index + 1}. **${w.name}** (${w.id})\n` +
          `   Description: ${w.description}\n` +
          `   Parameters: ${w.parameters.length > 0 ? w.parameters.join(', ') : 'None'}\n` +
          `   Path: ${w.path}`
        ).join('\n\n');
        
        return `Found ${workflows.length} workflow(s):\n\n${workflowList}`;
        
      } catch (error) {
        return `Error listing workflows: ${error}`;
      }
    }
  });
  return tool;
}

/**
 * Tool to select and load a specific workflow
 */
export function createWorkflowSelectTool(workflowsDir: string = './workflows'): any {
  const tool: any = new (DynamicStructuredTool as any)({
    name: "workflow_select",
    description: "Select and load a specific workflow by name, ID, or path. Returns workflow details and required parameters.",
    schema: z.object({
      workflow_identifier: z
        .string()
        .describe("Workflow name, id, or relative path to the JSON file")
    }),
    func: async (input: any) => {
      const { workflow_identifier } = input as any;
      try {
        const loader = new WorkflowLoader(workflowsDir);
        
        // Try to load directly first
        let workflow: WorkflowData | null = null;
        
        // Try as direct path
        if (workflow_identifier.endsWith('.json')) {
          try {
            workflow = await loader.loadWorkflow(workflow_identifier);
          } catch {
            // Continue to other methods
          }
        }
        
        // Try by ID
        if (!workflow) {
          workflow = await loader.getWorkflowById(workflow_identifier);
        }
        
        // Try by name search
        if (!workflow) {
          const matches = await loader.findWorkflowsByName(workflow_identifier);
          if (matches.length > 0) {
            workflow = await loader.loadWorkflow(matches[0].path);
          }
        }
        
        if (!workflow) {
          return `Workflow '${workflow_identifier}' not found. Use workflow_list to see available workflows.`;
        }
        
        const paramInfo = workflow.parameters.length > 0 
          ? `\nRequired parameters: ${workflow.parameters.join(', ')}`
          : '\nNo parameters required';
        
        return `Selected workflow: **${workflow.name}**\n` +
               `Description: ${workflow.description || workflow.userPrompt}\n` +
               `Commands: ${workflow.commands.length}\n` +
               paramInfo + '\n\n' +
               `Workflow is ready for execution. Use workflow_execute to run it.`;
        
      } catch (error) {
        return `Error selecting workflow: ${error}`;
      }
    }
  });
  return tool;
}

/**
 * Tool to execute a selected workflow
 */
export function createWorkflowExecuteTool(
  context: ToolExecutionContext,
  workflowsDir: string = './workflows'
): any {
  const tool: any = new (DynamicStructuredTool as any)({
    name: "workflow_execute",
    description: "Execute a workflow with the provided parameters. The workflow will run directly using the current browser session.",
    schema: z.object({
      workflow_identifier: z
        .string()
        .describe("Workflow name, id, or relative path to the JSON file"),
      parameters: z
        .record(z.string())
        .describe("Key-value parameters for the workflow")
        .optional()
        .nullable(),
      use_defaults: z
        .boolean()
        .describe("Whether to fill missing parameters with default values")
        .optional()
        .nullable(),
    }),
    func: async (input: any) => {
      const { workflow_identifier, parameters = {}, use_defaults = false } = (input || {}) as any;
      try {
        const loader = new WorkflowLoader(workflowsDir);
        const paramManager = new ParameterManager();
        
        // Load workflow (same logic as select tool)
        let workflow: WorkflowData | null = null;
        
        if (workflow_identifier.endsWith('.json')) {
          try {
            workflow = await loader.loadWorkflow(workflow_identifier);
          } catch {
            // Continue to other methods
          }
        }
        
        if (!workflow) {
          workflow = await loader.getWorkflowById(workflow_identifier);
        }
        
        if (!workflow) {
          const matches = await loader.findWorkflowsByName(workflow_identifier);
          if (matches.length > 0) {
            workflow = await loader.loadWorkflow(matches[0].path);
          }
        }
        
        if (!workflow) {
          return `Workflow '${workflow_identifier}' not found. Use workflow_list to see available workflows.`;
        }
        
        // Prepare parameters
        let paramValues: ParameterValues = { ...parameters };
        
        // Add CLI arguments if available
        const cliArgs = paramManager.parseCommandLineArgs();
        paramValues = { ...paramValues, ...cliArgs };
        
        // Use defaults if requested and parameters are missing
        if (use_defaults) {
          const defaults = paramManager.createDefaultParameters(workflow.parameters);
          paramValues = { ...defaults, ...paramValues };
        }
        
        // Validate parameters
        const missingParams = paramManager.validateParameters(workflow, paramValues);
        if (missingParams.length > 0) {
          return `Missing required parameters: ${missingParams.join(', ')}\n` +
                 `Available parameters: ${JSON.stringify(paramValues, null, 2)}\n` +
                 `Use use_defaults=true to use default values, or provide the missing parameters.`;
        }
        
        // Create executor configuration
        const executorConfig: DirectExecutorConfig = {
          stagehand: context.stagehand,
          page: context.stagehand.page,
          agent: context.stagehand.agent ? context.stagehand.agent({
            provider: "openai",
            model: "gpt-4",
            instructions: "You are a helpful browser automation assistant."
          }) : undefined,
          enableRetries: true,
          timeout: 45000
        };
        
        // Execute workflow
        const executor = new DirectExecutor(executorConfig);
        const result = await executor.executeWorkflow(workflow, paramValues);
        
        if (result.success) {
          let response = `✅ Workflow '${workflow.name}' executed successfully!\n`;
          response += `Execution time: ${result.date}\n`;
          
          if (result.extractedData) {
            response += `Data extracted: ${result.processedRows || 0} rows\n`;
          }
          
          if (result.extractedData && result.extractedData.rows) {
            response += `\nExtracted data preview:\n${JSON.stringify(result.extractedData.rows.slice(0, 3), null, 2)}`;
          }
          
          return response;
        } else {
          return `❌ Workflow execution failed: ${result.error}\nExecution time: ${result.date}`;
        }
        
      } catch (error) {
        return `Error executing workflow: ${error}`;
      }
    }
  });
  return tool;
}

/**
 * Tool to get workflow status and information
 */
export function createWorkflowStatusTool(workflowsDir: string = './workflows'): any {
  const tool: any = new (DynamicStructuredTool as any)({
    name: "workflow_status",
    description: "Get detailed information about a specific workflow including its commands and parameters.",
    schema: z.object({
      workflow_identifier: z
        .string()
        .describe("Workflow name, id, or relative path to the JSON file")
    }),
    func: async (input: any) => {
      const { workflow_identifier } = input as any;
      try {
        const loader = new WorkflowLoader(workflowsDir);
        
        // Load workflow (same logic as other tools)
        let workflow: WorkflowData | null = null;
        
        if (workflow_identifier.endsWith('.json')) {
          try {
            workflow = await loader.loadWorkflow(workflow_identifier);
          } catch {
            // Continue to other methods
          }
        }
        
        if (!workflow) {
          workflow = await loader.getWorkflowById(workflow_identifier);
        }
        
        if (!workflow) {
          const matches = await loader.findWorkflowsByName(workflow_identifier);
          if (matches.length > 0) {
            workflow = await loader.loadWorkflow(matches[0].path);
          }
        }
        
        if (!workflow) {
          return `Workflow '${workflow_identifier}' not found.`;
        }
        
        const commandPreview = workflow.commands.slice(0, 5).map((cmd, i) => 
          `${i + 1}. ${cmd.length > 80 ? cmd.substring(0, 80) + '...' : cmd}`
        ).join('\n');
        
        return `**Workflow Status: ${workflow.name}**\n\n` +
               `ID: ${workflow.workflow_id || 'N/A'}\n` +
               `Description: ${workflow.description || workflow.userPrompt}\n` +
               `Status: ${workflow.status || 'Ready'}\n` +
               `Total Commands: ${workflow.commands.length}\n` +
               `Parameters: ${workflow.parameters.length > 0 ? workflow.parameters.join(', ') : 'None'}\n\n` +
               `**Command Preview:**\n${commandPreview}` +
               (workflow.commands.length > 5 ? `\n... and ${workflow.commands.length - 5} more commands` : '');
        
      } catch (error) {
        return `Error getting workflow status: ${error}`;
      }
    }
  });
  return tool;
}

/**
 * Create all workflow tools at once
 */
export function createAllWorkflowTools(
  context: ToolExecutionContext,
  workflowsDir: string = './workflows'
) {
  return [
    createWorkflowListTool(workflowsDir),
    createWorkflowSelectTool(workflowsDir),
    createWorkflowExecuteTool(context, workflowsDir),
    createWorkflowStatusTool(workflowsDir)
  ];
}
