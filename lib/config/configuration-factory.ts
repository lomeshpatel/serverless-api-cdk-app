import { App, Duration } from 'aws-cdk-lib';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { BillingMode, TableEncryption, AttributeType } from 'aws-cdk-lib/aws-dynamodb';
import {
  EnvironmentConfig,
  ApiGatewayConfig,
  LambdaFunctionConfig,
  LayerConfig,
  DynamoDBConfig,
  MonitoringConfig,
  SecurityConfig
} from '../types';
import { EnvironmentConfigManager, Environment, createEnvironmentConfigManager } from './environment-config';

/**
 * Configuration factory that creates all configuration objects needed by CDK constructs.
 * Centralizes configuration logic and provides type-safe access to environment-specific settings.
 */
export class ConfigurationFactory {
  private readonly configManager: EnvironmentConfigManager;
  private readonly environment: Environment;
  private readonly environmentConfig: EnvironmentConfig;
  private readonly extendedSettings: any;

  constructor(app: App, environment: Environment) {
    this.environment = environment;
    this.configManager = createEnvironmentConfigManager(app, environment);
    this.environmentConfig = this.configManager.loadConfiguration();
    this.extendedSettings = this.configManager.getExtendedConfiguration();
  }

  /**
   * Get the basic environment configuration.
   */
  public getEnvironmentConfig(): EnvironmentConfig {
    return this.environmentConfig;
  }

  /**
   * Create API Gateway configuration for the environment.
   */
  public createApiGatewayConfig(): ApiGatewayConfig {
    return {
      openApiSpecPath: 'src/openapi/api-spec.yaml',
      corsEnabled: true,
      stageName: this.extendedSettings.apiStageName,
      throttlingConfig: {
        rateLimit: this.getApiRateLimit(),
        burstLimit: this.getApiBurstLimit()
      }
    };
  }

  /**
   * Create Lambda function configuration for read operations.
   */
  public createReadLambdaConfig(): LambdaFunctionConfig {
    return {
      functionName: `${this.environmentConfig.resourcePrefix}-read-function`,
      handler: 'read_handler.handler',
      runtime: Runtime.PYTHON_3_11,
      timeout: Duration.seconds(this.extendedSettings.lambdaTimeoutSeconds),
      memorySize: this.extendedSettings.lambdaMemorySize,
      environmentVariables: {
        ENVIRONMENT: this.environment,
        TABLE_NAME: `${this.environmentConfig.resourcePrefix}-data-table`,
        LOG_LEVEL: this.getLogLevel(),
        POWERTOOLS_SERVICE_NAME: 'serverless-api-read',
        POWERTOOLS_METRICS_NAMESPACE: 'ServerlessAPI'
      },
      reservedConcurrency: this.getLambdaConcurrency()
    };
  }

  /**
   * Create Lambda function configuration for write operations.
   */
  public createWriteLambdaConfig(): LambdaFunctionConfig {
    return {
      functionName: `${this.environmentConfig.resourcePrefix}-write-function`,
      handler: 'write_handler.handler',
      runtime: Runtime.PYTHON_3_11,
      timeout: Duration.seconds(this.extendedSettings.lambdaTimeoutSeconds),
      memorySize: this.extendedSettings.lambdaMemorySize,
      environmentVariables: {
        ENVIRONMENT: this.environment,
        TABLE_NAME: `${this.environmentConfig.resourcePrefix}-data-table`,
        LOG_LEVEL: this.getLogLevel(),
        POWERTOOLS_SERVICE_NAME: 'serverless-api-write',
        POWERTOOLS_METRICS_NAMESPACE: 'ServerlessAPI'
      },
      reservedConcurrency: this.getLambdaConcurrency()
    };
  }

  /**
   * Create Lambda layer configuration.
   */
  public createLayerConfig(): LayerConfig {
    return {
      layerName: `${this.environmentConfig.resourcePrefix}-shared-layer`,
      description: 'Shared dependencies and DAL for serverless API functions',
      compatibleRuntimes: [Runtime.PYTHON_3_11],
      codePath: 'src/lambda/layers/shared-layer'
    };
  }

  /**
   * Create DynamoDB table configuration.
   */
  public createDynamoDBConfig(): DynamoDBConfig {
    return {
      tableName: `${this.environmentConfig.resourcePrefix}-data-table`,
      partitionKey: {
        name: 'PK',
        type: AttributeType.STRING
      },
      sortKey: {
        name: 'SK',
        type: AttributeType.STRING
      },
      billingMode: this.extendedSettings.dynamoDbBillingMode === 'PAY_PER_REQUEST' 
        ? BillingMode.PAY_PER_REQUEST 
        : BillingMode.PROVISIONED,
      pointInTimeRecovery: this.extendedSettings.dynamoDbPointInTimeRecovery,
      encryption: this.getDynamoDBEncryption()
    };
  }

  /**
   * Create monitoring configuration.
   */
  public createMonitoringConfig(): MonitoringConfig {
    return {
      enableAlarms: this.extendedSettings.enableMonitoring,
      alarmTopicArn: this.getAlarmTopicArn(),
      metricFilters: this.createMetricFilters()
    };
  }

  /**
   * Create security configuration.
   */
  public createSecurityConfig(): SecurityConfig {
    return {
      enableVpc: this.extendedSettings.enableVpc,
      vpcConfig: this.extendedSettings.enableVpc ? this.getVpcConfig() : undefined,
      enableWaf: this.shouldEnableWaf(),
      wafRules: this.shouldEnableWaf() ? this.createWafRules() : undefined
    };
  }

  /**
   * Get environment-specific API rate limit.
   */
  private getApiRateLimit(): number {
    switch (this.environment) {
      case 'local':
        return 10;
      case 'dev':
        return 100;
      case 'preprod':
        return 500;
      case 'prod':
        return 1000;
      default:
        return 100;
    }
  }

  /**
   * Get environment-specific API burst limit.
   */
  private getApiBurstLimit(): number {
    switch (this.environment) {
      case 'local':
        return 20;
      case 'dev':
        return 200;
      case 'preprod':
        return 1000;
      case 'prod':
        return 2000;
      default:
        return 200;
    }
  }

  /**
   * Get environment-specific log level.
   */
  private getLogLevel(): string {
    switch (this.environment) {
      case 'local':
        return 'DEBUG';
      case 'dev':
        return 'INFO';
      case 'preprod':
        return 'INFO';
      case 'prod':
        return 'WARN';
      default:
        return 'INFO';
    }
  }

  /**
   * Get environment-specific Lambda concurrency limit.
   */
  private getLambdaConcurrency(): number | undefined {
    switch (this.environment) {
      case 'local':
        return undefined; // No limit for local
      case 'dev':
        return 10;
      case 'preprod':
        return 50;
      case 'prod':
        return 100;
      default:
        return undefined;
    }
  }

  /**
   * Get environment-specific DynamoDB encryption settings.
   */
  private getDynamoDBEncryption(): TableEncryption {
    switch (this.environment) {
      case 'local':
      case 'dev':
        return TableEncryption.DEFAULT;
      case 'preprod':
      case 'prod':
        return TableEncryption.AWS_MANAGED;
      default:
        return TableEncryption.DEFAULT;
    }
  }

  /**
   * Get SNS topic ARN for CloudWatch alarms.
   */
  private getAlarmTopicArn(): string | undefined {
    if (!this.extendedSettings.enableMonitoring) {
      return undefined;
    }

    // In a real implementation, this would come from context or environment variables
    // For now, return a placeholder that follows AWS ARN format
    return `arn:aws:sns:${this.environmentConfig.region}:${this.environmentConfig.accountId}:${this.environmentConfig.resourcePrefix}-alarms`;
  }

  /**
   * Create environment-specific CloudWatch metric filters.
   */
  private createMetricFilters(): any[] {
    if (!this.extendedSettings.enableMonitoring) {
      return [];
    }

    return [
      {
        filterName: `${this.environmentConfig.resourcePrefix}-error-filter`,
        logGroupName: `/aws/lambda/${this.environmentConfig.resourcePrefix}-read-function`,
        filterPattern: '[timestamp, request_id, level="ERROR", ...]',
        metricNamespace: 'ServerlessAPI/Errors',
        metricName: 'ReadFunctionErrors'
      },
      {
        filterName: `${this.environmentConfig.resourcePrefix}-write-error-filter`,
        logGroupName: `/aws/lambda/${this.environmentConfig.resourcePrefix}-write-function`,
        filterPattern: '[timestamp, request_id, level="ERROR", ...]',
        metricNamespace: 'ServerlessAPI/Errors',
        metricName: 'WriteFunctionErrors'
      }
    ];
  }

  /**
   * Get VPC configuration for Lambda functions.
   */
  private getVpcConfig(): any {
    // In a real implementation, these would come from context or environment variables
    // For now, return undefined to indicate VPC configuration needs to be provided externally
    return undefined;
  }

  /**
   * Determine if WAF should be enabled for this environment.
   */
  private shouldEnableWaf(): boolean {
    return this.environment === 'preprod' || this.environment === 'prod';
  }

  /**
   * Create WAF rules for the environment.
   */
  private createWafRules(): any[] {
    if (!this.shouldEnableWaf()) {
      return [];
    }

    return [
      {
        name: `${this.environmentConfig.resourcePrefix}-rate-limit-rule`,
        priority: 1,
        action: 'BLOCK',
        statement: {
          rateBasedStatement: {
            limit: this.environment === 'prod' ? 2000 : 1000,
            aggregateKeyType: 'IP'
          }
        }
      },
      {
        name: `${this.environmentConfig.resourcePrefix}-geo-block-rule`,
        priority: 2,
        action: 'BLOCK',
        statement: {
          geoMatchStatement: {
            countryCodes: ['CN', 'RU'] // Example: block certain countries in production
          }
        }
      }
    ];
  }
}

/**
 * Factory function to create configuration factory.
 * 
 * @param app CDK App instance
 * @param environment Target environment
 * @returns Configuration factory instance
 */
export function createConfigurationFactory(app: App, environment: Environment): ConfigurationFactory {
  return new ConfigurationFactory(app, environment);
}