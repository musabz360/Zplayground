/**
 * Workflow System - Export all components
 * Main entry point for the workflow execution system
 */

// Core classes
export { WorkflowLoader } from './workflow-loader.js';
export { DirectExecutor } from './direct-executor.js';
export { ParameterManager } from './parameter-manager.js';

// Tools for ReactAgent
export { 
  createWorkflowListTool,
  createWorkflowSelectTool,
  createWorkflowExecuteTool,
  createWorkflowStatusTool,
  createAllWorkflowTools
} from './workflow-tools.js';

// Types and interfaces
export * from './types.js';

// Import for internal use
import { createAllWorkflowTools } from './workflow-tools.js';
import { WorkflowLoader } from './workflow-loader.js';
import { DirectExecutor } from './direct-executor.js';
import { ParameterManager } from './parameter-manager.js';

// Convenience function to create a complete workflow system
export function createWorkflowSystem(stagehand: any, workflowsDir: string = './workflows') {
  const context = {
    stagehand,
    workflowData: undefined,
    parameterValues: undefined,
    executionOptions: undefined
  };
  
  return {
    tools: createAllWorkflowTools(context, workflowsDir),
    loader: new WorkflowLoader(workflowsDir),
    executor: new DirectExecutor({
      stagehand,
      page: stagehand.page,
      enableRetries: true,
      timeout: 45000
    }),
    paramManager: new ParameterManager()
  };
}
