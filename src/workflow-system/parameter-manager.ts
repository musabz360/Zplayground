import { ParameterValues, WorkflowData } from './types.js';

/**
 * Parameter Manager - Handles parameter substitution and validation
 * Based on the API replay service parameter handling logic
 */
export class ParameterManager {
  
  /**
   * Replace parameter placeholders {{param}} in command text
   * Same logic as API's replaceParameters function
   */
  replaceParameters(command: string, paramValues: ParameterValues): string {
    return Object.entries(paramValues).reduce(
      (result, [param, value]) => 
        result.replace(new RegExp(`\\{\\{${param}\\}\\}`, 'g'), value),
      command
    );
  }

  /**
   * Parse command line arguments in format --paramName=value
   * Same logic as API's parseCommandLineArgs function
   */
  parseCommandLineArgs(): ParameterValues {
    return Object.fromEntries(
      process.argv.slice(2)
        .filter(arg => arg.startsWith('--'))
        .map(arg => arg.substring(2).split('='))
        .filter(parts => parts.length === 2)
    );
  }

  /**
   * Get parameter values from various sources
   */
  async getParameterValues(
    parameters: string[], 
    providedValues?: ParameterValues,
    promptForMissing: boolean = false
  ): Promise<ParameterValues> {
    
    // Start with provided values or empty object
    const paramValues: ParameterValues = { ...providedValues } || {};
    
    // Add command line arguments
    const cliArgs = this.parseCommandLineArgs();
    Object.assign(paramValues, cliArgs);
    
    // Check for missing parameters
    const missingParams = parameters.filter(param => !paramValues[param]);
    
    if (missingParams.length > 0) {
      console.warn(`⚠️ Missing parameters: ${missingParams.join(', ')}`);
      
      if (promptForMissing) {
        // In a real implementation, you might prompt the user
        // For now, we'll use default values or throw an error
        for (const param of missingParams) {
          paramValues[param] = await this.promptForParameter(param);
        }
      } else {
        console.warn(`ℹ️ Usage: Provide parameters like --${parameters[0]}="value"`);
      }
    }
    
    console.log(`📝 Final parameters:`, this.maskSensitiveParameters(paramValues));
    return paramValues;
  }

  /**
   * Validate parameters against workflow requirements
   */
  validateParameters(workflow: WorkflowData, paramValues: ParameterValues): string[] {
    const missingParams = workflow.parameters.filter(param => !paramValues[param]);
    
    if (missingParams.length > 0) {
      console.warn(`⚠️ Missing required parameters: ${missingParams.join(', ')}`);
      console.warn(`ℹ️ Usage: ${workflow.parameters.map(p => `--${p}="value"`).join(' ')}`);
    }
    
    return missingParams;
  }

  /**
   * Extract parameters from workflow commands
   * Finds all {{parameter}} patterns in commands
   */
  extractParametersFromCommands(commands: string[]): string[] {
    const parameterSet = new Set<string>();
    const parameterRegex = /\{\{(\w+)\}\}/g;
    
    for (const command of commands) {
      let match;
      while ((match = parameterRegex.exec(command)) !== null) {
        parameterSet.add(match[1]);
      }
    }
    
    return Array.from(parameterSet);
  }

  /**
   * Validate that all parameters in commands have values
   */
  validateCommandParameters(commands: string[], paramValues: ParameterValues): string[] {
    const requiredParams = this.extractParametersFromCommands(commands);
    const missingParams = requiredParams.filter(param => !paramValues[param]);
    
    if (missingParams.length > 0) {
      console.warn(`⚠️ Commands reference missing parameters: ${missingParams.join(', ')}`);
    }
    
    return missingParams;
  }

  /**
   * Create default parameter values for testing
   */
  createDefaultParameters(parameters: string[]): ParameterValues {
    const defaults: ParameterValues = {};
    
    for (const param of parameters) {
      // Create sensible defaults based on parameter names
      if (param.toLowerCase().includes('username')) {
        defaults[param] = 'testuser';
      } else if (param.toLowerCase().includes('password')) {
        defaults[param] = 'testpass123';
      } else if (param.toLowerCase().includes('email')) {
        defaults[param] = 'test@example.com';
      } else if (param.toLowerCase().includes('phone')) {
        defaults[param] = '+1-555-123-4567';
      } else if (param.toLowerCase().includes('name')) {
        defaults[param] = 'Test User';
      } else {
        defaults[param] = `test_${param}`;
      }
    }
    
    return defaults;
  }

  /**
   * Mask sensitive parameters for logging
   */
  private maskSensitiveParameters(paramValues: ParameterValues): ParameterValues {
    const masked: ParameterValues = {};
    const sensitiveKeys = ['password', 'pass', 'secret', 'key', 'token'];
    
    for (const [key, value] of Object.entries(paramValues)) {
      const isSensitive = sensitiveKeys.some(sensitive => 
        key.toLowerCase().includes(sensitive)
      );
      
      masked[key] = isSensitive ? '***' : value;
    }
    
    return masked;
  }

  /**
   * Prompt user for missing parameter (placeholder for interactive input)
   */
  private async promptForParameter(paramName: string): Promise<string> {
    // In a real implementation, you might use readline or inquirer
    // For now, return a default value
    console.log(`🔍 Parameter '${paramName}' not provided, using default`);
    
    const defaults = this.createDefaultParameters([paramName]);
    return defaults[paramName] || `default_${paramName}`;
  }

  /**
   * Check if parameter substitution is needed
   */
  hasParameterPlaceholders(command: string): boolean {
    return /\{\{\w+\}\}/.test(command);
  }

  /**
   * Get all parameter placeholders from a command
   */
  getParameterPlaceholders(command: string): string[] {
    const matches = command.match(/\{\{(\w+)\}\}/g);
    return matches ? matches.map(match => match.slice(2, -2)) : [];
  }
}
