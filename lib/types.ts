import { StackProps } from 'aws-cdk-lib';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { BillingMode, TableEncryption, Attribute } from 'aws-cdk-lib/aws-dynamodb';
import { Duration } from 'aws-cdk-lib';

/**
 * Environment-specific configuration for the serverless API stack.
 * Supports deployment to local, dev, preprod, and prod environments.
 */
export interface EnvironmentConfig {
  /** Environment name (local, dev, preprod, prod) */
  environment: string;
  /** AWS account ID for this environment */
  accountId: string;
  /** AWS region for deployment */
  region: string;
  /** Environment-specific resource naming prefix */
  resourcePrefix: string;
  /** Environment-specific tags to apply to all resources */
  tags: Record<string, string>;
}

/**
 * Props for the main ServerlessApiStack.
 * Extends CDK StackProps with application-specific configuration.
 */
export interface ServerlessApiStackProps extends StackProps {
  /** Environment configuration */
  environmentConfig: EnvironmentConfig;
  /** Path to OpenAPI specification file */
  apiDefinitionPath: string;
  /** Path to Lambda function code directory */
  lambdaCodePath: string;
  /** Path to Lambda layer code directory */
  layerCodePath: string;
}

/**
 * Configuration for API Gateway component.
 * Defines OpenAPI integration and CORS settings.
 */
export interface ApiGatewayConfig {
  /** Path to OpenAPI specification file */
  openApiSpecPath: string;
  /** Enable CORS for cross-origin requests */
  corsEnabled: boolean;
  /** API Gateway stage name */
  stageName: string;
  /** Throttling configuration */
  throttlingConfig?: ThrottlingConfig;
  /** Authentication configuration (optional) */
  authConfig?: AuthConfig;
}

/**
 * Throttling configuration for API Gateway.
 */
export interface ThrottlingConfig {
  /** Rate limit (requests per second) */
  rateLimit: number;
  /** Burst limit (concurrent requests) */
  burstLimit: number;
}

/**
 * Authentication configuration for API Gateway.
 */
export interface AuthConfig {
  /** Authentication type */
  type: 'COGNITO' | 'IAM' | 'LAMBDA';
  /** Authorizer configuration */
  authorizerConfig?: Record<string, any>;
}

/**
 * Configuration for Lambda function components.
 * Defines runtime, memory, timeout, and environment settings.
 */
export interface LambdaFunctionConfig {
  /** Function name */
  functionName: string;
  /** Handler entry point */
  handler: string;
  /** Runtime environment */
  runtime: Runtime;
  /** Function timeout */
  timeout: Duration;
  /** Memory allocation in MB */
  memorySize: number;
  /** Environment variables */
  environmentVariables: Record<string, string>;
  /** Reserved concurrent executions (optional) */
  reservedConcurrency?: number;
}

/**
 * Configuration for Lambda layer component.
 * Defines layer versioning and compatibility.
 */
export interface LayerConfig {
  /** Layer name */
  layerName: string;
  /** Layer description */
  description: string;
  /** Compatible runtimes */
  compatibleRuntimes: Runtime[];
  /** Layer code location */
  codePath: string;
}

/**
 * Configuration for DynamoDB table component.
 * Defines table structure, billing, and security settings.
 */
export interface DynamoDBConfig {
  /** Table name */
  tableName: string;
  /** Partition key configuration */
  partitionKey: Attribute;
  /** Sort key configuration (optional) */
  sortKey?: Attribute;
  /** Billing mode */
  billingMode: BillingMode;
  /** Enable point-in-time recovery */
  pointInTimeRecovery: boolean;
  /** Table encryption configuration */
  encryption: TableEncryption;
  /** Global secondary indexes (optional) */
  globalSecondaryIndexes?: GlobalSecondaryIndexConfig[];
}

/**
 * Configuration for DynamoDB Global Secondary Index.
 */
export interface GlobalSecondaryIndexConfig {
  /** Index name */
  indexName: string;
  /** Partition key for the index */
  partitionKey: Attribute;
  /** Sort key for the index (optional) */
  sortKey?: Attribute;
  /** Projection type */
  projectionType: 'ALL' | 'KEYS_ONLY' | 'INCLUDE';
  /** Non-key attributes to include (for INCLUDE projection) */
  nonKeyAttributes?: string[];
}

/**
 * Monitoring and alerting configuration.
 */
export interface MonitoringConfig {
  /** Enable CloudWatch alarms */
  enableAlarms: boolean;
  /** SNS topic ARN for alarm notifications */
  alarmTopicArn?: string;
  /** Custom metric filters */
  metricFilters?: MetricFilterConfig[];
}

/**
 * CloudWatch metric filter configuration.
 */
export interface MetricFilterConfig {
  /** Filter name */
  filterName: string;
  /** Log group name */
  logGroupName: string;
  /** Filter pattern */
  filterPattern: string;
  /** Metric namespace */
  metricNamespace: string;
  /** Metric name */
  metricName: string;
}

/**
 * Security configuration for the stack.
 */
export interface SecurityConfig {
  /** Enable VPC deployment */
  enableVpc: boolean;
  /** VPC configuration (if enabled) */
  vpcConfig?: VpcConfig;
  /** Enable WAF protection */
  enableWaf: boolean;
  /** WAF rules configuration */
  wafRules?: WafRuleConfig[];
}

/**
 * VPC configuration for Lambda functions.
 */
export interface VpcConfig {
  /** VPC ID */
  vpcId: string;
  /** Subnet IDs for Lambda deployment */
  subnetIds: string[];
  /** Security group IDs */
  securityGroupIds: string[];
}

/**
 * WAF rule configuration.
 */
export interface WafRuleConfig {
  /** Rule name */
  name: string;
  /** Rule priority */
  priority: number;
  /** Rule action */
  action: 'ALLOW' | 'BLOCK' | 'COUNT';
  /** Rule statement */
  statement: Record<string, any>;
}