# Environment Configuration System

This module provides comprehensive environment-specific configuration management for the serverless API CDK application.

## Features

- **Multi-environment support**: local, dev, preprod, prod
- **Configuration sources**: Default values, CDK context, environment variables
- **Validation**: Comprehensive validation with detailed error messages
- **Type safety**: Full TypeScript support with type-safe configuration objects
- **Extensibility**: Easy to add new configuration parameters

## Quick Start

```typescript
import { App } from 'aws-cdk-lib';
import { detectEnvironment, createConfigurationFactory } from './config';

const app = new App();
const environment = detectEnvironment(app);
const configFactory = createConfigurationFactory(app, environment);

// Get basic environment configuration
const envConfig = configFactory.getEnvironmentConfig();
console.log(`Deploying to ${envConfig.environment} environment`);

// Get construct-specific configurations
const apiConfig = configFactory.createApiGatewayConfig();
const lambdaConfig = configFactory.createReadLambdaConfig();
const dynamoConfig = configFactory.createDynamoDBConfig();
```

## Configuration Sources (Priority Order)

1. **Environment Variables** (highest priority)
2. **CDK Context** (medium priority)
3. **Default Values** (lowest priority)

### Environment Variables

Set environment variables using the pattern: `CDK_{ENVIRONMENT}_{SETTING}`

```bash
# Example for dev environment
export CDK_DEV_ACCOUNT_ID="123456789012"
export CDK_DEV_REGION="us-west-2"
export CDK_DEV_RESOURCE_PREFIX="my-dev-api"
export CDK_DEV_LAMBDA_MEMORY_SIZE="512"
export CDK_DEV_ENABLE_VPC="true"
```

### CDK Context

Set context values using the pattern: `{environment}.{setting}`

```bash
# Via command line
cdk deploy --context dev.accountId=123456789012 --context dev.region=us-west-2

# Via cdk.json
{
  "context": {
    "dev.accountId": "123456789012",
    "dev.region": "us-west-2",
    "dev.resourcePrefix": "my-dev-api"
  }
}
```

### Environment Detection

The system automatically detects the target environment:

1. CDK context: `--context environment=prod`
2. Environment variable: `CDK_ENVIRONMENT=prod`
3. Default: `local`

## Configuration Parameters

### Core Settings

| Parameter | Description | Required | Default |
|-----------|-------------|----------|---------|
| `accountId` | AWS Account ID | Yes (except local) | `000000000000` (local only) |
| `region` | AWS Region | Yes | `us-east-1` |
| `resourcePrefix` | Resource naming prefix | Yes | `{env}-serverless-api` |
| `tags` | Resource tags | Yes | Environment-specific defaults |

### API Gateway Settings

| Parameter | Description | Default |
|-----------|-------------|---------|
| `apiStageName` | API Gateway stage | `{environment}` |
| Rate limits | Requests per second | Environment-specific |
| Burst limits | Concurrent requests | Environment-specific |

### Lambda Settings

| Parameter | Description | Default |
|-----------|-------------|---------|
| `lambdaMemorySize` | Memory allocation (MB) | Environment-specific |
| `lambdaTimeoutSeconds` | Function timeout | Environment-specific |
| Reserved concurrency | Concurrent executions | Environment-specific |

### DynamoDB Settings

| Parameter | Description | Default |
|-----------|-------------|---------|
| `dynamoDbBillingMode` | Billing mode | Environment-specific |
| `dynamoDbPointInTimeRecovery` | Enable PITR | Environment-specific |
| Encryption | Table encryption | Environment-specific |

### Feature Flags

| Parameter | Description | Default |
|-----------|-------------|---------|
| `enableMonitoring` | CloudWatch alarms | Environment-specific |
| `enableVpc` | VPC deployment | Environment-specific |
| `enableWaf` | WAF protection | preprod/prod only |

## Environment Defaults

### Local Environment
- **Purpose**: Developer workstation testing
- **Account**: `000000000000` (placeholder)
- **Features**: Minimal resources, no monitoring, debug logging
- **Lambda**: 128MB memory, 30s timeout
- **DynamoDB**: Pay-per-request, no PITR, default encryption

### Dev Environment
- **Purpose**: Shared development environment
- **Features**: Basic monitoring, info logging
- **Lambda**: 256MB memory, 60s timeout, 10 concurrent executions
- **DynamoDB**: Pay-per-request, no PITR, default encryption

### PreProd Environment
- **Purpose**: Production-like testing
- **Features**: Full monitoring, VPC, WAF protection
- **Lambda**: 512MB memory, 120s timeout, 50 concurrent executions
- **DynamoDB**: Pay-per-request, PITR enabled, AWS-managed encryption

### Prod Environment
- **Purpose**: Production workloads
- **Features**: Full monitoring, VPC, WAF protection
- **Lambda**: 1024MB memory, 300s timeout, 100 concurrent executions
- **DynamoDB**: Provisioned billing, PITR enabled, AWS-managed encryption

## Validation Rules

The system validates all configuration parameters:

- **Account ID**: Must be 12-digit number (except local)
- **Region**: Must match AWS region format (e.g., `us-east-1`)
- **Resource Prefix**: Lowercase letters, numbers, hyphens only
- **Lambda Memory**: Must be valid AWS Lambda memory size
- **Lambda Timeout**: 1-900 seconds
- **Required Tags**: Environment and Project tags are mandatory

## Error Handling

Configuration validation errors provide detailed context:

```typescript
try {
  const config = configManager.loadConfiguration();
} catch (error) {
  if (error instanceof ConfigurationValidationError) {
    console.error(`Validation failed for ${error.field}: ${error.message}`);
    console.error(`Environment: ${error.environment}`);
    console.error(`Invalid value: ${error.value}`);
  }
}
```

## Extending Configuration

To add new configuration parameters:

1. **Add to EnvironmentSettings interface** in `environment-config.ts`
2. **Update DEFAULT_ENVIRONMENT_SETTINGS** with default values
3. **Add loading logic** in `loadFromContext()` and `loadFromEnvironmentVariables()`
4. **Add validation** in `validateConfiguration()`
5. **Update ConfigurationFactory** to use the new parameter

## Best Practices

1. **Use environment variables for secrets** (account IDs, sensitive settings)
2. **Use CDK context for non-sensitive overrides** (regions, feature flags)
3. **Validate early** - configuration is validated at CDK app startup
4. **Follow naming conventions** - use consistent parameter naming
5. **Document changes** - update this README when adding new parameters

## Troubleshooting

### Common Issues

1. **Missing Account ID**: Set `CDK_{ENV}_ACCOUNT_ID` environment variable
2. **Invalid Region**: Use proper AWS region format (e.g., `us-east-1`)
3. **Resource Naming**: Use lowercase letters, numbers, and hyphens only
4. **Lambda Memory**: Use valid AWS Lambda memory sizes (128, 256, 512, etc.)

### Debug Configuration

Enable debug logging to see configuration loading:

```typescript
const manager = new EnvironmentConfigManager(app, environment);
const config = manager.loadConfiguration();
console.log('Loaded configuration:', JSON.stringify(config, null, 2));
```