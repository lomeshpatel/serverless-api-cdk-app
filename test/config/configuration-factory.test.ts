import { App, Duration } from 'aws-cdk-lib';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { BillingMode, TableEncryption, AttributeType } from 'aws-cdk-lib/aws-dynamodb';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ConfigurationFactory, createConfigurationFactory } from '../../lib/config/configuration-factory';

describe('ConfigurationFactory', () => {
  let app: App;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    app = new App();
    originalEnv = { ...process.env };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('local environment', () => {
    it('should create correct configuration for local environment', () => {
      const factory = new ConfigurationFactory(app, 'local');
      
      const envConfig = factory.getEnvironmentConfig();
      expect(envConfig.environment).toBe('local');
      expect(envConfig.accountId).toBe('000000000000');
      expect(envConfig.resourcePrefix).toBe('local-serverless-api');

      const apiConfig = factory.createApiGatewayConfig();
      expect(apiConfig.stageName).toBe('local');
      expect(apiConfig.corsEnabled).toBe(true);
      expect(apiConfig.throttlingConfig?.rateLimit).toBe(10);
      expect(apiConfig.throttlingConfig?.burstLimit).toBe(20);

      const readLambdaConfig = factory.createReadLambdaConfig();
      expect(readLambdaConfig.functionName).toBe('local-serverless-api-read-function');
      expect(readLambdaConfig.runtime).toBe(Runtime.PYTHON_3_11);
      expect(readLambdaConfig.memorySize).toBe(128);
      expect(readLambdaConfig.timeout).toEqual(Duration.seconds(30));
      expect(readLambdaConfig.environmentVariables.LOG_LEVEL).toBe('DEBUG');

      const dynamoConfig = factory.createDynamoDBConfig();
      expect(dynamoConfig.tableName).toBe('local-serverless-api-data-table');
      expect(dynamoConfig.billingMode).toBe(BillingMode.PAY_PER_REQUEST);
      expect(dynamoConfig.pointInTimeRecovery).toBe(false);
      expect(dynamoConfig.encryption).toBe(TableEncryption.DEFAULT);
    });
  });

  describe('dev environment', () => {
    beforeEach(() => {
      process.env.CDK_DEV_ACCOUNT_ID = '123456789012';
    });

    it('should create correct configuration for dev environment', () => {
      const factory = new ConfigurationFactory(app, 'dev');
      
      const envConfig = factory.getEnvironmentConfig();
      expect(envConfig.environment).toBe('dev');
      expect(envConfig.accountId).toBe('123456789012');
      expect(envConfig.resourcePrefix).toBe('dev-serverless-api');

      const apiConfig = factory.createApiGatewayConfig();
      expect(apiConfig.stageName).toBe('dev');
      expect(apiConfig.throttlingConfig?.rateLimit).toBe(100);
      expect(apiConfig.throttlingConfig?.burstLimit).toBe(200);

      const readLambdaConfig = factory.createReadLambdaConfig();
      expect(readLambdaConfig.memorySize).toBe(256);
      expect(readLambdaConfig.timeout).toEqual(Duration.seconds(60));
      expect(readLambdaConfig.environmentVariables.LOG_LEVEL).toBe('INFO');
      expect(readLambdaConfig.reservedConcurrency).toBe(10);

      const monitoringConfig = factory.createMonitoringConfig();
      expect(monitoringConfig.enableAlarms).toBe(true);

      const securityConfig = factory.createSecurityConfig();
      expect(securityConfig.enableVpc).toBe(false);
      expect(securityConfig.enableWaf).toBe(false);
    });
  });

  describe('prod environment', () => {
    beforeEach(() => {
      process.env.CDK_PROD_ACCOUNT_ID = '987654321098';
    });

    it('should create correct configuration for prod environment', () => {
      const factory = new ConfigurationFactory(app, 'prod');
      
      const envConfig = factory.getEnvironmentConfig();
      expect(envConfig.environment).toBe('prod');
      expect(envConfig.accountId).toBe('987654321098');
      expect(envConfig.resourcePrefix).toBe('prod-serverless-api');

      const apiConfig = factory.createApiGatewayConfig();
      expect(apiConfig.stageName).toBe('prod');
      expect(apiConfig.throttlingConfig?.rateLimit).toBe(1000);
      expect(apiConfig.throttlingConfig?.burstLimit).toBe(2000);

      const readLambdaConfig = factory.createReadLambdaConfig();
      expect(readLambdaConfig.memorySize).toBe(1024);
      expect(readLambdaConfig.timeout).toEqual(Duration.seconds(300));
      expect(readLambdaConfig.environmentVariables.LOG_LEVEL).toBe('WARN');
      expect(readLambdaConfig.reservedConcurrency).toBe(100);

      const dynamoConfig = factory.createDynamoDBConfig();
      expect(dynamoConfig.billingMode).toBe(BillingMode.PROVISIONED);
      expect(dynamoConfig.pointInTimeRecovery).toBe(true);
      expect(dynamoConfig.encryption).toBe(TableEncryption.AWS_MANAGED);

      const securityConfig = factory.createSecurityConfig();
      expect(securityConfig.enableVpc).toBe(true);
      expect(securityConfig.enableWaf).toBe(true);
      expect(securityConfig.wafRules).toHaveLength(2);
    });
  });

  describe('layer configuration', () => {
    it('should create consistent layer configuration across environments', () => {
      const localFactory = new ConfigurationFactory(app, 'local');
      const localLayerConfig = localFactory.createLayerConfig();

      process.env.CDK_DEV_ACCOUNT_ID = '123456789012';
      const devFactory = new ConfigurationFactory(app, 'dev');
      const devLayerConfig = devFactory.createLayerConfig();

      expect(localLayerConfig.compatibleRuntimes).toEqual([Runtime.PYTHON_3_11]);
      expect(devLayerConfig.compatibleRuntimes).toEqual([Runtime.PYTHON_3_11]);
      expect(localLayerConfig.codePath).toBe('src/lambda/layers/shared-layer');
      expect(devLayerConfig.codePath).toBe('src/lambda/layers/shared-layer');
    });
  });

  describe('DynamoDB configuration', () => {
    it('should create correct partition and sort keys', () => {
      const factory = new ConfigurationFactory(app, 'local');
      const dynamoConfig = factory.createDynamoDBConfig();

      expect(dynamoConfig.partitionKey.name).toBe('PK');
      expect(dynamoConfig.partitionKey.type).toBe(AttributeType.STRING);
      expect(dynamoConfig.sortKey?.name).toBe('SK');
      expect(dynamoConfig.sortKey?.type).toBe(AttributeType.STRING);
    });
  });

  describe('monitoring configuration', () => {
    it('should disable monitoring for local environment', () => {
      const factory = new ConfigurationFactory(app, 'local');
      const monitoringConfig = factory.createMonitoringConfig();

      expect(monitoringConfig.enableAlarms).toBe(false);
      expect(monitoringConfig.metricFilters).toHaveLength(0);
    });

    it('should enable monitoring for non-local environments', () => {
      process.env.CDK_DEV_ACCOUNT_ID = '123456789012';
      const factory = new ConfigurationFactory(app, 'dev');
      const monitoringConfig = factory.createMonitoringConfig();

      expect(monitoringConfig.enableAlarms).toBe(true);
      expect(monitoringConfig.metricFilters).toHaveLength(2);
      expect(monitoringConfig.alarmTopicArn).toContain('dev-serverless-api-alarms');
    });
  });
});

describe('createConfigurationFactory', () => {
  it('should create configuration factory instance', () => {
    const app = new App();
    process.env.CDK_DEV_ACCOUNT_ID = '123456789012';
    const factory = createConfigurationFactory(app, 'dev');
    
    expect(factory).toBeInstanceOf(ConfigurationFactory);
  });
});