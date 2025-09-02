import { readFileSync, readdirSync, statSync } from 'fs';
import { join, extname } from 'path';
import { WorkflowData, WorkflowListItem, ParameterValues } from './types.js';

/**
 * Workflow Loader - Handles loading and parsing JSON workflow files
 * Based on the API replay service workflow loading logic
 */
export class WorkflowLoader {
  private workflowsDir: string;

  constructor(workflowsDir: string = './workflows') {
    this.workflowsDir = workflowsDir;
  }

  /**
   * Load a specific workflow from JSON file
   */
  async loadWorkflow(filePath: string): Promise<WorkflowData> {
    try {
      console.log(`📂 Loading workflow from: ${filePath}`);
      
      const fullPath = filePath.startsWith('./') ? filePath : join(this.workflowsDir, filePath);
      const fileContent = readFileSync(fullPath, 'utf8');
      const workflow: WorkflowData = JSON.parse(fileContent);
      
      // Validate required fields
      this.validateWorkflow(workflow);
      
      console.log(`✅ Loaded workflow: ${workflow.name} (${workflow.commands.length} commands)`);
      return workflow;
      
    } catch (error) {
      console.error(`❌ Failed to load workflow from ${filePath}:`, error);
      throw new Error(`Failed to load workflow: ${error}`);
    }
  }

  /**
   * List all available workflow files
   */
  async listAvailableWorkflows(): Promise<WorkflowListItem[]> {
    try {
      console.log(`📋 Scanning for workflows in: ${this.workflowsDir}`);
      
      const workflows: WorkflowListItem[] = [];
      
      // Scan root directory
      await this.scanDirectory('./', workflows);
      
      // Scan testing-workflows directory only
      try {
        await this.scanDirectory('testing-workflows', workflows);
      } catch (error) {
        console.warn(`⚠️ Could not scan testing-workflows:`, error);
      }
      
      console.log(`✅ Found ${workflows.length} workflows`);
      return workflows.sort((a, b) => a.name.localeCompare(b.name));
      
    } catch (error) {
      console.error(`❌ Failed to list workflows:`, error);
      throw new Error(`Failed to list workflows: ${error}`);
    }
  }

  /**
   * Scan a directory for workflow files
   */
  private async scanDirectory(relativePath: string, workflows: WorkflowListItem[]): Promise<void> {
    const fullPath = relativePath === './' ? this.workflowsDir : join(this.workflowsDir, relativePath);
    
    try {
      const files = readdirSync(fullPath);
      
      for (const file of files) {
        if (extname(file) === '.json') {
          try {
            const filePath = join(fullPath, file);
            const stats = statSync(filePath);
            const relativePart = relativePath === './' ? file : join(relativePath, file);
            const workflow = await this.loadWorkflow(relativePart);
            
            workflows.push({
              id: workflow.workflow_id || file.replace('.json', ''),
              name: workflow.name || file.replace('.json', ''),
              description: workflow.description || workflow.userPrompt || 'No description',
              path: relativePath === './' ? file : join(relativePath, file),
              parameters: workflow.parameters || [],
              lastModified: stats.mtime
            });
            
          } catch (error) {
            console.warn(`⚠️ Skipping invalid workflow file ${file}:`, error);
          }
        }
      }
    } catch (error) {
      // Directory doesn't exist or can't be read
      console.warn(`⚠️ Cannot read directory ${fullPath}:`, error);
    }
  }

  /**
   * Validate workflow structure
   */
  private validateWorkflow(workflow: WorkflowData): void {
    const required = ['systemPrompt', 'userPrompt', 'commands'];
    const missing = required.filter(field => !workflow[field as keyof WorkflowData]);
    
    if (missing.length > 0) {
      throw new Error(`Missing required fields: ${missing.join(', ')}`);
    }
    
    if (!Array.isArray(workflow.commands)) {
      throw new Error('Commands must be an array');
    }
    
    if (!Array.isArray(workflow.parameters)) {
      workflow.parameters = [];
    }
  }

  /**
   * Get workflow by ID from available workflows
   */
  async getWorkflowById(workflowId: string): Promise<WorkflowData | null> {
    try {
      const workflows = await this.listAvailableWorkflows();
      const workflowItem = workflows.find(w => w.id === workflowId);
      
      if (!workflowItem) {
        return null;
      }
      
      return await this.loadWorkflow(workflowItem.path);
      
    } catch (error) {
      console.error(`❌ Failed to get workflow by ID ${workflowId}:`, error);
      return null;
    }
  }

  /**
   * Find workflows by name pattern
   */
  async findWorkflowsByName(namePattern: string): Promise<WorkflowListItem[]> {
    try {
      const workflows = await this.listAvailableWorkflows();
      const pattern = new RegExp(namePattern, 'i');
      
      return workflows.filter(w => 
        pattern.test(w.name) || 
        pattern.test(w.description) ||
        pattern.test(w.id)
      );
      
    } catch (error) {
      console.error(`❌ Failed to find workflows by name pattern ${namePattern}:`, error);
      return [];
    }
  }

  /**
   * Check if workflow exists
   */
  async workflowExists(workflowPath: string): Promise<boolean> {
    try {
      await this.loadWorkflow(workflowPath);
      return true;
    } catch {
      return false;
    }
  }
}
