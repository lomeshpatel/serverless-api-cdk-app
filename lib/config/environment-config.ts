import { App } from 'aws-cdk-lib';
import { EnvironmentConfig } from '../types';

/**
 * Supported deployment environments.
 */
export type Environment = 'local' | 'dev' | 'preprod' | 'prod';

/**
 * Configuration validation error with detailed context.
 */
export class ConfigurationValidationError extends Error {
  constructor(
    message: string,
    public readonly field: string,
    public readonly value: any,
    public readonly environment: string
  ) {
    super(`Configuration validation failed for environment '${environment}': ${message}`);
    this.name = 'ConfigurationValidationError';
  }
}

/**
 * Environment-specific configuration values.
 * Contains all settings that vary between deployment environments.
 */
interface EnvironmentSettings {
  /** AWS account ID for this environment */
  accountId: string;
  /** AWS region for deployment */
  region: string;
  /** Resource naming prefix */
  resourcePrefix: string;
  /** Environment-specific tags */
  tags: Record<string, string>;
  /** API Gateway stage name */
  apiStageName: string;
  /** DynamoDB billing mode */
  dynamoDbBillingMode: 'PAY_PER_REQUEST' | 'PROVISIONED';
  /** Enable point-in-time recovery for DynamoDB */
  dynamoDbPointInTimeRecovery: boolean;
  /** Lambda function memory size in MB */
  lambdaMemorySize: number;
  /** Lambda function timeout in seconds */
  lambdaTimeoutSeconds: number;
  /** Enable CloudWatch alarms */
  enableMonitoring: boolean;
  /** Enable VPC deployment for Lambda functions */
  enableVpc: boolean;
}

/**
 * Default configuration values for each environment.
 * These can be overridden via CDK context or environment variables.
 */
const DEFAULT_ENVIRONMENT_SETTINGS: Record<Environment, EnvironmentSettings> = {
  local: {
    accountId: '000000000000', // Placeholder for local development
    region: 'us-east-1',
    resourcePrefix: 'local-serverless-api',
    tags: {
      Environment: 'local',
      Project: 'serverless-api',
      Owner: 'developer',
      CostCenter: 'development'
    },
    apiStageName: 'local',
    dynamoDbBillingMode: 'PAY_PER_REQUEST',
    dynamoDbPointInTimeRecovery: false,
    lambdaMemorySize: 128,
    lambdaTimeoutSeconds: 30,
    enableMonitoring: false,
    enableVpc: false
  },
  dev: {
    accountId: '', // Must be provided via context or environment
    region: 'us-east-1',
    resourcePrefix: 'dev-serverless-api',
    tags: {
      Environment: 'dev',
      Project: 'serverless-api',
      Owner: 'development-team',
      CostCenter: 'development'
    },
    apiStageName: 'dev',
    dynamoDbBillingMode: 'PAY_PER_REQUEST',
    dynamoDbPointInTimeRecovery: false,
    lambdaMemorySize: 256,
    lambdaTimeoutSeconds: 60,
    enableMonitoring: true,
    enableVpc: false
  },
  preprod: {
    accountId: '', // Must be provided via context or environment
    region: 'us-east-1',
    resourcePrefix: 'preprod-serverless-api',
    tags: {
      Environment: 'preprod',
      Project: 'serverless-api',
      Owner: 'platform-team',
      CostCenter: 'infrastructure'
    },
    apiStageName: 'preprod',
    dynamoDbBillingMode: 'PAY_PER_REQUEST',
    dynamoDbPointInTimeRecovery: true,
    lambdaMemorySize: 512,
    lambdaTimeoutSeconds: 120,
    enableMonitoring: true,
    enableVpc: true
  },
  prod: {
    accountId: '', // Must be provided via context or environment
    region: 'us-east-1',
    resourcePrefix: 'prod-serverless-api',
    tags: {
      Environment: 'prod',
      Project: 'serverless-api',
      Owner: 'platform-team',
      CostCenter: 'production'
    },
    apiStageName: 'prod',
    dynamoDbBillingMode: 'PROVISIONED',
    dynamoDbPointInTimeRecovery: true,
    lambdaMemorySize: 1024,
    lambdaTimeoutSeconds: 300,
    enableMonitoring: true,
    enableVpc: true
  }
};

/**
 * Environment configuration manager.
 * Handles loading, validation, and merging of environment-specific settings.
 */
export class EnvironmentConfigManager {
  private readonly app: App;
  private readonly environment: Environment;

  constructor(app: App, environment: Environment) {
    this.app = app;
    this.environment = environment;
  }

  /**
   * Load and validate environment configuration.
   * Merges default settings with CDK context and environment variables.
   * 
   * @returns Validated environment configuration
   * @throws {ConfigurationValidationError} When validation fails
   */
  public loadConfiguration(): EnvironmentConfig {
    // Start with default settings for the environment
    const defaultSettings = DEFAULT_ENVIRONMENT_SETTINGS[this.environment];
    
    // Merge with CDK context values
    const contextSettings = this.loadFromContext();
    
    // Merge with environment variables
    const envSettings = this.loadFromEnvironmentVariables();
    
    // Merge all settings (environment variables override context, context overrides defaults)
    const mergedSettings: EnvironmentSettings = {
      ...defaultSettings,
      ...contextSettings,
      ...envSettings
    };

    // Validate the merged configuration
    this.validateConfiguration(mergedSettings);

    // Convert to EnvironmentConfig format
    return {
      environment: this.environment,
      accountId: mergedSettings.accountId,
      region: mergedSettings.region,
      resourcePrefix: mergedSettings.resourcePrefix,
      tags: mergedSettings.tags
    };
  }

  /**
   * Load configuration values from CDK context.
   * Context keys follow the pattern: {environment}.{setting}
   */
  private loadFromContext(): Partial<EnvironmentSettings> {
    const settings: Partial<EnvironmentSettings> = {};

    // Helper function to get context value with type checking
    const getContextValue = <T>(key: string, defaultValue?: T): T | undefined => {
      const fullKey = `${this.environment}.${key}`;
      const value = this.app.node.tryGetContext(fullKey);
      return value !== undefined ? value : defaultValue;
    };

    // Load all possible context values
    const accountId = getContextValue<string>('accountId');
    if (accountId) settings.accountId = accountId;

    const region = getContextValue<string>('region');
    if (region) settings.region = region;

    const resourcePrefix = getContextValue<string>('resourcePrefix');
    if (resourcePrefix) settings.resourcePrefix = resourcePrefix;

    const apiStageName = getContextValue<string>('apiStageName');
    if (apiStageName) settings.apiStageName = apiStageName;

    const dynamoDbBillingMode = getContextValue<'PAY_PER_REQUEST' | 'PROVISIONED'>('dynamoDbBillingMode');
    if (dynamoDbBillingMode) settings.dynamoDbBillingMode = dynamoDbBillingMode;

    const dynamoDbPointInTimeRecovery = getContextValue<boolean>('dynamoDbPointInTimeRecovery');
    if (dynamoDbPointInTimeRecovery !== undefined) settings.dynamoDbPointInTimeRecovery = dynamoDbPointInTimeRecovery;

    const lambdaMemorySize = getContextValue<number>('lambdaMemorySize');
    if (lambdaMemorySize) settings.lambdaMemorySize = lambdaMemorySize;

    const lambdaTimeoutSeconds = getContextValue<number>('lambdaTimeoutSeconds');
    if (lambdaTimeoutSeconds) settings.lambdaTimeoutSeconds = lambdaTimeoutSeconds;

    const enableMonitoring = getContextValue<boolean>('enableMonitoring');
    if (enableMonitoring !== undefined) settings.enableMonitoring = enableMonitoring;

    const enableVpc = getContextValue<boolean>('enableVpc');
    if (enableVpc !== undefined) settings.enableVpc = enableVpc;

    // Load custom tags from context
    const customTags = getContextValue<Record<string, string>>('tags');
    if (customTags) {
      settings.tags = { ...DEFAULT_ENVIRONMENT_SETTINGS[this.environment].tags, ...customTags };
    }

    return settings;
  }

  /**
   * Load configuration values from environment variables.
   * Environment variable names follow the pattern: CDK_{ENVIRONMENT}_{SETTING}
   */
  private loadFromEnvironmentVariables(): Partial<EnvironmentSettings> {
    const settings: Partial<EnvironmentSettings> = {};
    const envPrefix = `CDK_${this.environment.toUpperCase()}_`;

    // Helper function to get environment variable with type conversion
    const getEnvValue = <T>(key: string, converter?: (value: string) => T): T | undefined => {
      const envKey = `${envPrefix}${key.toUpperCase()}`;
      const value = process.env[envKey];
      if (value === undefined) return undefined;
      return converter ? converter(value) : (value as unknown as T);
    };

    // Load all possible environment variables
    const accountId = getEnvValue<string>('ACCOUNT_ID');
    if (accountId) settings.accountId = accountId;

    const region = getEnvValue<string>('REGION');
    if (region) settings.region = region;

    const resourcePrefix = getEnvValue<string>('RESOURCE_PREFIX');
    if (resourcePrefix) settings.resourcePrefix = resourcePrefix;

    const apiStageName = getEnvValue<string>('API_STAGE_NAME');
    if (apiStageName) settings.apiStageName = apiStageName;

    const dynamoDbBillingMode = getEnvValue<'PAY_PER_REQUEST' | 'PROVISIONED'>('DYNAMODB_BILLING_MODE');
    if (dynamoDbBillingMode) settings.dynamoDbBillingMode = dynamoDbBillingMode;

    const dynamoDbPointInTimeRecovery = getEnvValue<boolean>('DYNAMODB_PITR', (v) => v.toLowerCase() === 'true');
    if (dynamoDbPointInTimeRecovery !== undefined) settings.dynamoDbPointInTimeRecovery = dynamoDbPointInTimeRecovery;

    const lambdaMemorySize = getEnvValue<number>('LAMBDA_MEMORY_SIZE', (v) => parseInt(v, 10));
    if (lambdaMemorySize) settings.lambdaMemorySize = lambdaMemorySize;

    const lambdaTimeoutSeconds = getEnvValue<number>('LAMBDA_TIMEOUT_SECONDS', (v) => parseInt(v, 10));
    if (lambdaTimeoutSeconds) settings.lambdaTimeoutSeconds = lambdaTimeoutSeconds;

    const enableMonitoring = getEnvValue<boolean>('ENABLE_MONITORING', (v) => v.toLowerCase() === 'true');
    if (enableMonitoring !== undefined) settings.enableMonitoring = enableMonitoring;

    const enableVpc = getEnvValue<boolean>('ENABLE_VPC', (v) => v.toLowerCase() === 'true');
    if (enableVpc !== undefined) settings.enableVpc = enableVpc;

    return settings;
  }

  /**
   * Validate configuration settings and throw detailed errors for invalid values.
   * 
   * @param settings Configuration settings to validate
   * @throws {ConfigurationValidationError} When validation fails
   */
  private validateConfiguration(settings: EnvironmentSettings): void {
    // Validate account ID
    if (!settings.accountId || settings.accountId.trim() === '') {
      throw new ConfigurationValidationError(
        'Account ID is required and cannot be empty',
        'accountId',
        settings.accountId,
        this.environment
      );
    }

    if (this.environment !== 'local' && settings.accountId === '000000000000') {
      throw new ConfigurationValidationError(
        'Account ID must be a valid AWS account ID for non-local environments',
        'accountId',
        settings.accountId,
        this.environment
      );
    }

    if (!/^\d{12}$/.test(settings.accountId) && this.environment !== 'local') {
      throw new ConfigurationValidationError(
        'Account ID must be a 12-digit number',
        'accountId',
        settings.accountId,
        this.environment
      );
    }

    // Validate region
    if (!settings.region || settings.region.trim() === '') {
      throw new ConfigurationValidationError(
        'Region is required and cannot be empty',
        'region',
        settings.region,
        this.environment
      );
    }

    if (!/^[a-z]{2}-[a-z]+-\d+$/.test(settings.region)) {
      throw new ConfigurationValidationError(
        'Region must be a valid AWS region format (e.g., us-east-1)',
        'region',
        settings.region,
        this.environment
      );
    }

    // Validate resource prefix
    if (!settings.resourcePrefix || settings.resourcePrefix.trim() === '') {
      throw new ConfigurationValidationError(
        'Resource prefix is required and cannot be empty',
        'resourcePrefix',
        settings.resourcePrefix,
        this.environment
      );
    }

    if (!/^[a-z0-9-]+$/.test(settings.resourcePrefix)) {
      throw new ConfigurationValidationError(
        'Resource prefix must contain only lowercase letters, numbers, and hyphens',
        'resourcePrefix',
        settings.resourcePrefix,
        this.environment
      );
    }

    // Validate Lambda memory size
    const validMemorySizes = [128, 192, 256, 320, 384, 448, 512, 576, 640, 704, 768, 832, 896, 960, 1024, 1088, 1152, 1216, 1280, 1344, 1408, 1472, 1536, 1600, 1664, 1728, 1792, 1856, 1920, 1984, 2048, 2112, 2176, 2240, 2304, 2368, 2432, 2496, 2560, 2624, 2688, 2752, 2816, 2880, 2944, 3008];
    if (!validMemorySizes.includes(settings.lambdaMemorySize)) {
      throw new ConfigurationValidationError(
        `Lambda memory size must be one of: ${validMemorySizes.join(', ')}`,
        'lambdaMemorySize',
        settings.lambdaMemorySize,
        this.environment
      );
    }

    // Validate Lambda timeout
    if (settings.lambdaTimeoutSeconds < 1 || settings.lambdaTimeoutSeconds > 900) {
      throw new ConfigurationValidationError(
        'Lambda timeout must be between 1 and 900 seconds',
        'lambdaTimeoutSeconds',
        settings.lambdaTimeoutSeconds,
        this.environment
      );
    }

    // Validate DynamoDB billing mode
    if (!['PAY_PER_REQUEST', 'PROVISIONED'].includes(settings.dynamoDbBillingMode)) {
      throw new ConfigurationValidationError(
        'DynamoDB billing mode must be either PAY_PER_REQUEST or PROVISIONED',
        'dynamoDbBillingMode',
        settings.dynamoDbBillingMode,
        this.environment
      );
    }

    // Validate API stage name
    if (!settings.apiStageName || settings.apiStageName.trim() === '') {
      throw new ConfigurationValidationError(
        'API stage name is required and cannot be empty',
        'apiStageName',
        settings.apiStageName,
        this.environment
      );
    }

    if (!/^[a-zA-Z0-9-_]+$/.test(settings.apiStageName)) {
      throw new ConfigurationValidationError(
        'API stage name must contain only letters, numbers, hyphens, and underscores',
        'apiStageName',
        settings.apiStageName,
        this.environment
      );
    }

    // Validate tags
    if (!settings.tags || Object.keys(settings.tags).length === 0) {
      throw new ConfigurationValidationError(
        'At least one tag is required',
        'tags',
        settings.tags,
        this.environment
      );
    }

    // Validate required tags
    const requiredTags = ['Environment', 'Project'];
    for (const requiredTag of requiredTags) {
      if (!settings.tags[requiredTag]) {
        throw new ConfigurationValidationError(
          `Required tag '${requiredTag}' is missing`,
          'tags',
          settings.tags,
          this.environment
        );
      }
    }
  }

  /**
   * Get the extended configuration settings for internal use.
   * This includes all environment-specific settings, not just the basic EnvironmentConfig.
   */
  public getExtendedConfiguration(): EnvironmentSettings {
    // Load configuration using the same logic as loadConfiguration()
    const defaultSettings = DEFAULT_ENVIRONMENT_SETTINGS[this.environment];
    const contextSettings = this.loadFromContext();
    const envSettings = this.loadFromEnvironmentVariables();
    
    const mergedSettings: EnvironmentSettings = {
      ...defaultSettings,
      ...contextSettings,
      ...envSettings
    };

    this.validateConfiguration(mergedSettings);
    return mergedSettings;
  }
}

/**
 * Factory function to create environment configuration manager.
 * 
 * @param app CDK App instance
 * @param environment Target environment
 * @returns Environment configuration manager
 */
export function createEnvironmentConfigManager(app: App, environment: Environment): EnvironmentConfigManager {
  return new EnvironmentConfigManager(app, environment);
}

/**
 * Utility function to determine environment from CDK context or environment variables.
 * Falls back to 'local' if not specified.
 * 
 * @param app CDK App instance
 * @returns Detected environment
 */
export function detectEnvironment(app: App): Environment {
  // Try CDK context first
  const contextEnv = app.node.tryGetContext('environment');
  if (contextEnv && ['local', 'dev', 'preprod', 'prod'].includes(contextEnv)) {
    return contextEnv as Environment;
  }

  // Try environment variable
  const envVar = process.env.CDK_ENVIRONMENT;
  if (envVar && ['local', 'dev', 'preprod', 'prod'].includes(envVar)) {
    return envVar as Environment;
  }

  // Default to local
  return 'local';
}