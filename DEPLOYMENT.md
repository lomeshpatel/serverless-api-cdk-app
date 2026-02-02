# Deployment Guide

This guide covers deploying the Serverless API CDK application to different environments.

## Prerequisites

1. **AWS CLI configured** with appropriate credentials for target environment
2. **Node.js** (version 18 or later) and npm installed
3. **AWS CDK CLI** installed globally: `npm install -g aws-cdk`
4. **TypeScript** compiled: `npm run build`

## Environment Configuration

The application supports four deployment environments:

### Local Development
- **Environment**: `local`
- **Purpose**: Local development and testing
- **AWS Account**: Uses placeholder account ID
- **Resources**: Minimal configuration with basic monitoring disabled

### Development
- **Environment**: `dev`
- **Purpose**: Shared development environment
- **AWS Account**: Development AWS account
- **Resources**: Pay-per-request billing, basic monitoring enabled

### Pre-Production
- **Environment**: `preprod`
- **Purpose**: Production-like testing environment
- **AWS Account**: Pre-production AWS account
- **Resources**: Point-in-time recovery enabled, full monitoring, VPC deployment

### Production
- **Environment**: `prod`
- **Purpose**: Live production environment
- **AWS Account**: Production AWS account
- **Resources**: Provisioned billing, full monitoring, VPC deployment, enhanced security

## Configuration Methods

### 1. CDK Context (Recommended)

Set environment-specific values in `cdk.json`:

```json
{
  "context": {
    "dev.accountId": "123456789012",
    "dev.region": "us-east-1",
    "prod.accountId": "987654321098",
    "prod.region": "us-west-2",
    "prod.lambdaMemorySize": 1024
  }
}
```

### 2. Environment Variables

Set configuration via environment variables:

```bash
export CDK_DEV_ACCOUNT_ID=123456789012
export CDK_DEV_REGION=us-east-1
export CDK_PROD_ACCOUNT_ID=987654321098
export CDK_PROD_REGION=us-west-2
```

### 3. Command Line Context

Pass values directly via command line:

```bash
cdk deploy --context environment=dev --context dev.accountId=123456789012
```

## Deployment Commands

### Quick Deployment (Environment-Specific Scripts)

```bash
# Local development
npm run deploy:local

# Development environment
npm run deploy:dev

# Pre-production environment
npm run deploy:preprod

# Production environment
npm run deploy:prod
```

### Manual CDK Commands

```bash
# Build TypeScript
npm run build

# Synthesize CloudFormation template
cdk synth --context environment=dev

# Preview changes
cdk diff --context environment=dev

# Deploy to environment
cdk deploy --context environment=dev

# Destroy environment (use with caution)
cdk destroy --context environment=dev
```

## Pre-Deployment Validation

### 1. Synthesize Template

Always synthesize and review the CloudFormation template before deployment:

```bash
npm run synth:dev
```

Review the generated template in `cdk.out/ServerlessApiStack.template.json`.

### 2. Preview Changes

Use `cdk diff` to see what changes will be made:

```bash
npm run diff:dev
```

### 3. Run Tests

Ensure all tests pass before deployment:

```bash
npm test
```

## Environment-Specific Deployment Steps

### Development Environment

1. **Configure AWS credentials** for development account:
   ```bash
   aws configure --profile dev
   export AWS_PROFILE=dev
   ```

2. **Set required configuration**:
   ```bash
   export CDK_DEV_ACCOUNT_ID=your-dev-account-id
   ```

3. **Deploy**:
   ```bash
   npm run deploy:dev
   ```

### Production Environment

1. **Configure AWS credentials** for production account:
   ```bash
   aws configure --profile prod
   export AWS_PROFILE=prod
   ```

2. **Set required configuration**:
   ```bash
   export CDK_PROD_ACCOUNT_ID=your-prod-account-id
   ```

3. **Review changes carefully**:
   ```bash
   npm run diff:prod
   ```

4. **Deploy with confirmation**:
   ```bash
   npm run deploy:prod
   ```

## Post-Deployment Verification

### 1. Check Stack Status

```bash
aws cloudformation describe-stacks --stack-name prod-serverless-api-stack
```

### 2. Test API Endpoints

```bash
# Get API Gateway URL from stack outputs
API_URL=$(aws cloudformation describe-stacks \
  --stack-name prod-serverless-api-stack \
  --query 'Stacks[0].Outputs[?OutputKey==`ApiGatewayUrl`].OutputValue' \
  --output text)

# Test GET endpoint
curl $API_URL/items

# Test POST endpoint
curl -X POST $API_URL/items \
  -H "Content-Type: application/json" \
  -d '{"id": "test", "data": "example"}'
```

### 3. Monitor CloudWatch Logs

```bash
# View Lambda function logs
aws logs describe-log-groups --log-group-name-prefix /aws/lambda/prod-serverless-api

# Tail logs in real-time
aws logs tail /aws/lambda/prod-serverless-api-read --follow
```

## Troubleshooting

### Common Issues

1. **Account ID not configured**:
   ```
   Error: Account ID is required and cannot be empty
   ```
   **Solution**: Set account ID via context, environment variable, or command line.

2. **Invalid AWS credentials**:
   ```
   Error: Unable to resolve AWS account ID
   ```
   **Solution**: Configure AWS CLI with valid credentials for target account.

3. **Resource naming conflicts**:
   ```
   Error: Resource already exists
   ```
   **Solution**: Check resource prefix configuration and ensure uniqueness.

4. **Lambda deployment package too large**:
   ```
   Error: Unzipped size must be smaller than 262144000 bytes
   ```
   **Solution**: Review Lambda layer dependencies and optimize package size.

### Debugging Steps

1. **Enable CDK debug logging**:
   ```bash
   cdk deploy --context environment=dev --debug
   ```

2. **Check CloudFormation events**:
   ```bash
   aws cloudformation describe-stack-events --stack-name dev-serverless-api-stack
   ```

3. **Validate configuration**:
   ```bash
   node -e "
   const { detectEnvironment, createEnvironmentConfigManager } = require('./lib/config');
   const { App } = require('aws-cdk-lib');
   const app = new App();
   const env = detectEnvironment(app);
   const config = createEnvironmentConfigManager(app, env);
   console.log(JSON.stringify(config.loadConfiguration(), null, 2));
   "
   ```

## Security Considerations

### Development Environment
- Use separate AWS account from production
- Enable CloudTrail for audit logging
- Restrict IAM permissions to development team

### Production Environment
- Use dedicated AWS account with strict access controls
- Enable all security features (VPC, encryption, monitoring)
- Implement proper backup and disaster recovery procedures
- Regular security audits and compliance checks

## Cost Optimization

### Development Environment
- Use pay-per-request billing for DynamoDB
- Lower Lambda memory allocation
- Disable unnecessary monitoring features

### Production Environment
- Consider provisioned billing for DynamoDB if usage is predictable
- Right-size Lambda memory based on performance testing
- Set up cost alerts and budgets

## Rollback Procedures

### Automatic Rollback
CDK deployments can be rolled back using CloudFormation:

```bash
aws cloudformation cancel-update-stack --stack-name prod-serverless-api-stack
```

### Manual Rollback
1. **Identify previous working version**:
   ```bash
   aws cloudformation describe-stack-events --stack-name prod-serverless-api-stack
   ```

2. **Deploy previous version**:
   ```bash
   git checkout previous-working-commit
   npm run build
   npm run deploy:prod
   ```

### Emergency Procedures
For critical issues, consider:
1. **Route traffic away** using API Gateway stages
2. **Disable Lambda functions** temporarily
3. **Scale down DynamoDB** if needed
4. **Contact AWS Support** for assistance

## Monitoring and Alerting

After deployment, monitor the following:

- **CloudWatch Alarms**: Function errors, duration, API Gateway 5XX errors
- **CloudWatch Logs**: Application logs and error messages
- **AWS X-Ray**: Distributed tracing (if enabled)
- **DynamoDB Metrics**: Read/write capacity, throttling
- **Cost and Billing**: Daily cost monitoring

Set up SNS notifications for critical alarms in production environments.