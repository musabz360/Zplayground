/**
 * TypeScript interfaces for Workflow Execution System
 * Based on the API replay service structure
 */

// Main workflow data structure (matches JSON format)
export interface WorkflowData {
  workflow_id: string;
  name: string;
  description?: string;
  status?: string;
  systemPrompt: string;
  userPrompt: string;
  commands: string[];
  parameters: string[];
  last_message?: string;
}

// Parameter values for workflow execution
export type ParameterValues = Record<string, string>;

// Command execution queue item
export interface QueueItem {
  serial: number;
  command: string;
  times: number;
}

// Workflow execution options
export interface WorkflowExecutionOptions {
  contextId?: string;
  timeout?: number;
  maxRetries?: number;
  enableLogging?: boolean;
  parameterValues?: ParameterValues;
}

// Workflow execution result
export interface WorkflowExecutionResult {
  success: boolean;
  message: string;
  extractedData?: any;
  date: string;
  processedRows?: number;
  error?: string;
}

// Command patterns for parsing (same as API)
export interface CommandPatterns {
  goto: RegExp;
  wait: RegExp;
  act: RegExp;
  mouseWheel: RegExp;
  keyboardType: RegExp;
  keyboardPress: RegExp;
  agentExecute: RegExp;
  extract: RegExp;
  assert: RegExp;
}

// Workflow tool configuration
export interface WorkflowToolConfig {
  name: string;
  description: string;
  parameters: {
    type: string;
    properties: Record<string, any>;
    required: string[];
  };
}

// Workflow list item for selection
export interface WorkflowListItem {
  id: string;
  name: string;
  description: string;
  path: string;
  parameters: string[];
  lastModified: Date;
}

// Direct executor configuration
export interface DirectExecutorConfig {
  stagehand: any;
  page: any;
  agent?: any;
  enableRetries: boolean;
  timeout: number;
}

// Tool execution context
export interface ToolExecutionContext {
  stagehand: any;
  workflowData?: WorkflowData;
  parameterValues?: ParameterValues;
  executionOptions?: WorkflowExecutionOptions;
}
