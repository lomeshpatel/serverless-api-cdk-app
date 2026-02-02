import { App } from 'aws-cdk-lib';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  EnvironmentConfigManager,
  ConfigurationValidationError,
  detectEnvironment,
  createEnvironmentConfigManager,
  Environment
} from '../../lib/config/environment-config';

describe('EnvironmentConfigManager', () => {
  let app: App;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    app = new App();
    originalEnv = { ...process.env };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('loadConfiguration', () => {
    it('should load default configuration for local environment', () => {
      const manager = new EnvironmentConfigManager(app, 'local');
      const config = manager.loadConfiguration();

      expect(config.environment).toBe('local');
      expect(config.accountId).toBe('000000000000');
      expect(config.region).toBe('us-east-1');
      expect(config.resourcePrefix).toBe('local-serverless-api');
      expect(config.tags).toEqual({
        Environment: 'local',
        Project: 'serverless-api',
        Owner: 'developer',
        CostCenter: 'development'
      });
    });

    it('should load default configuration for dev environment', () => {
      // Set a valid account ID for dev environment
      process.env.CDK_DEV_ACCOUNT_ID = '123456789012';
      
      const manager = new EnvironmentConfigManager(app, 'dev');
      const config = manager.loadConfiguration();

      expect(config.environment).toBe('dev');
      expect(config.accountId).toBe('123456789012');
      expect(config.region).toBe('us-east-1');
      expect(config.resourcePrefix).toBe('dev-serverless-api');
      expect(config.tags.Environment).toBe('dev');
      expect(config.tags.Project).toBe('serverless-api');
    });

    it('should override configuration with CDK context', () => {
      app.node.setContext('dev.accountId', '987654321098');
      app.node.setContext('dev.region', 'us-west-2');
      app.node.setContext('dev.resourcePrefix', 'custom-dev-api');

      const manager = new EnvironmentConfigManager(app, 'dev');
      const config = manager.loadConfiguration();

      expect(config.accountId).toBe('987654321098');
      expect(config.region).toBe('us-west-2');
      expect(config.resourcePrefix).toBe('custom-dev-api');
    });

    it('should override configuration with environment variables', () => {
      process.env.CDK_DEV_ACCOUNT_ID = '111222333444';
      process.env.CDK_DEV_REGION = 'eu-west-1';
      process.env.CDK_DEV_RESOURCE_PREFIX = 'env-dev-api';

      const manager = new EnvironmentConfigManager(app, 'dev');
      const config = manager.loadConfiguration();

      expect(config.accountId).toBe('111222333444');
      expect(config.region).toBe('eu-west-1');
      expect(config.resourcePrefix).toBe('env-dev-api');
    });

    it('should prioritize environment variables over CDK context', () => {
      // Set both context and environment variable
      app.node.setContext('dev.accountId', '987654321098');
      process.env.CDK_DEV_ACCOUNT_ID = '111222333444';

      const manager = new EnvironmentConfigManager(app, 'dev');
      const config = manager.loadConfiguration();

      // Environment variable should win
      expect(config.accountId).toBe('111222333444');
    });
  });

  describe('configuration validation', () => {
    it('should throw error for missing account ID in non-local environment', () => {
      const manager = new EnvironmentConfigManager(app, 'dev');
      
      expect(() => manager.loadConfiguration()).toThrow(ConfigurationValidationError);
      expect(() => manager.loadConfiguration()).toThrow('Account ID is required');
    });

    it('should throw error for invalid account ID format', () => {
      process.env.CDK_DEV_ACCOUNT_ID = 'invalid-account-id';
      
      const manager = new EnvironmentConfigManager(app, 'dev');
      
      expect(() => manager.loadConfiguration()).toThrow(ConfigurationValidationError);
      expect(() => manager.loadConfiguration()).toThrow('12-digit number');
    });

    it('should throw error for invalid region format', () => {
      process.env.CDK_DEV_ACCOUNT_ID = '123456789012';
      process.env.CDK_DEV_REGION = 'invalid-region';
      
      const manager = new EnvironmentConfigManager(app, 'dev');
      
      expect(() => manager.loadConfiguration()).toThrow(ConfigurationValidationError);
      expect(() => manager.loadConfiguration()).toThrow('valid AWS region format');
    });

    it('should throw error for invalid resource prefix', () => {
      process.env.CDK_DEV_ACCOUNT_ID = '123456789012';
      process.env.CDK_DEV_RESOURCE_PREFIX = 'Invalid_Prefix!';
      
      const manager = new EnvironmentConfigManager(app, 'dev');
      
      expect(() => manager.loadConfiguration()).toThrow(ConfigurationValidationError);
      expect(() => manager.loadConfiguration()).toThrow('lowercase letters, numbers, and hyphens');
    });

    it('should accept valid configuration', () => {
      process.env.CDK_PROD_ACCOUNT_ID = '123456789012';
      process.env.CDK_PROD_REGION = 'us-east-1';
      process.env.CDK_PROD_RESOURCE_PREFIX = 'valid-prod-api';
      
      const manager = new EnvironmentConfigManager(app, 'prod');
      
      expect(() => manager.loadConfiguration()).not.toThrow();
      
      const config = manager.loadConfiguration();
      expect(config.accountId).toBe('123456789012');
      expect(config.region).toBe('us-east-1');
      expect(config.resourcePrefix).toBe('valid-prod-api');
    });
  });

  describe('getExtendedConfiguration', () => {
    it('should return extended configuration with all settings', () => {
      process.env.CDK_DEV_ACCOUNT_ID = '123456789012';
      
      const manager = new EnvironmentConfigManager(app, 'dev');
      const extendedConfig = manager.getExtendedConfiguration();

      expect(extendedConfig.accountId).toBe('123456789012');
      expect(extendedConfig.region).toBe('us-east-1');
      expect(extendedConfig.apiStageName).toBe('dev');
      expect(extendedConfig.dynamoDbBillingMode).toBe('PAY_PER_REQUEST');
      expect(extendedConfig.lambdaMemorySize).toBe(256);
      expect(extendedConfig.lambdaTimeoutSeconds).toBe(60);
      expect(extendedConfig.enableMonitoring).toBe(true);
      expect(extendedConfig.enableVpc).toBe(false);
    });

    it('should override extended settings with environment variables', () => {
      process.env.CDK_DEV_ACCOUNT_ID = '123456789012';
      process.env.CDK_DEV_LAMBDA_MEMORY_SIZE = '512';
      process.env.CDK_DEV_LAMBDA_TIMEOUT_SECONDS = '120';
      process.env.CDK_DEV_ENABLE_VPC = 'true';
      
      const manager = new EnvironmentConfigManager(app, 'dev');
      const extendedConfig = manager.getExtendedConfiguration();

      expect(extendedConfig.lambdaMemorySize).toBe(512);
      expect(extendedConfig.lambdaTimeoutSeconds).toBe(120);
      expect(extendedConfig.enableVpc).toBe(true);
    });
  });
});

describe('detectEnvironment', () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('should detect environment from CDK context', () => {
    const app = new App();
    app.node.setContext('environment', 'prod');
    
    const environment = detectEnvironment(app);
    expect(environment).toBe('prod');
  });

  it('should detect environment from environment variable', () => {
    const app = new App();
    process.env.CDK_ENVIRONMENT = 'preprod';
    
    const environment = detectEnvironment(app);
    expect(environment).toBe('preprod');
  });

  it('should prioritize CDK context over environment variable', () => {
    const app = new App();
    app.node.setContext('environment', 'dev');
    process.env.CDK_ENVIRONMENT = 'prod';
    
    const environment = detectEnvironment(app);
    expect(environment).toBe('dev');
  });

  it('should default to local when no environment is specified', () => {
    const app = new App();
    
    const environment = detectEnvironment(app);
    expect(environment).toBe('local');
  });

  it('should default to local for invalid environment values', () => {
    const app = new App();
    process.env.CDK_ENVIRONMENT = 'invalid';
    
    const environment = detectEnvironment(app);
    expect(environment).toBe('local');
  });
});

describe('createEnvironmentConfigManager', () => {
  it('should create environment config manager instance', () => {
    const app = new App();
    const manager = createEnvironmentConfigManager(app, 'dev');
    
    expect(manager).toBeInstanceOf(EnvironmentConfigManager);
  });
});

describe('ConfigurationValidationError', () => {
  it('should create error with proper message and context', () => {
    const error = new ConfigurationValidationError(
      'Test validation message',
      'testField',
      'testValue',
      'dev'
    );

    expect(error.message).toBe("Configuration validation failed for environment 'dev': Test validation message");
    expect(error.field).toBe('testField');
    expect(error.value).toBe('testValue');
    expect(error.environment).toBe('dev');
    expect(error.name).toBe('ConfigurationValidationError');
  });
});