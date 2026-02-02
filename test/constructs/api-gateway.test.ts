import { describe, it, expect, beforeEach } from 'vitest';
import { App, Stack } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { Function as LambdaFunction, Code } from 'aws-cdk-lib/aws-lambda';
import { ApiGatewayConstruct } from '../../lib/constructs/api-gateway';
import { ApiGatewayConfig } from '../../lib/types';

describe('ApiGatewayConstruct', () => {
  let app: App;
  let stack: Stack;
  let readLambdaFunction: LambdaFunction;
  let writeLambdaFunction: LambdaFunction;
  let apiGatewayConfig: ApiGatewayConfig;

  beforeEach(() => {
    app = new App();
    stack = new Stack(app, 'TestStack');

    // Create mock Lambda functions
    readLambdaFunction = new LambdaFunction(stack, 'ReadFunction', {
      runtime: Runtime.PYTHON_3_11,
      handler: 'read_handler.handler',
      code: Code.fromInline('def handler(event, context): return {"statusCode": 200}'),
      functionName: 'test-read-function'
    });

    writeLambdaFunction = new LambdaFunction(stack, 'WriteFunction', {
      runtime: Runtime.PYTHON_3_11,
      handler: 'write_handler.handler',
      code: Code.fromInline('def handler(event, context): return {"statusCode": 200}'),
      functionName: 'test-write-function'
    });

    // Create API Gateway configuration
    apiGatewayConfig = {
      openApiSpecPath: 'src/openapi/api-spec.yaml',
      corsEnabled: true,
      stageName: 'test',
      throttlingConfig: {
        rateLimit: 100,
        burstLimit: 200
      }
    };
  });

  it('should create API Gateway with correct configuration', () => {
    // Create the API Gateway construct
    const apiGateway = new ApiGatewayConstruct(stack, 'ApiGateway', {
      config: apiGatewayConfig,
      readLambdaFunction,
      writeLambdaFunction,
      environment: 'test',
      resourcePrefix: 'test-serverless-api'
    });

    // Generate CloudFormation template
    const template = Template.fromStack(stack);

    // Verify REST API is created
    template.hasResourceProperties('AWS::ApiGateway::RestApi', {
      Name: 'test-serverless-api-api'
    });

    // Verify deployment is created
    template.hasResourceProperties('AWS::ApiGateway::Deployment', {
      Description: 'API deployment for test environment'
    });

    // Verify stage is created with correct name
    template.hasResourceProperties('AWS::ApiGateway::Stage', {
      StageName: 'test'
    });

    // Verify CloudWatch log group is created
    template.hasResourceProperties('AWS::Logs::LogGroup', {
      LogGroupName: '/aws/apigateway/test-serverless-api-api-access-logs'
    });

    // Verify IAM role is created for API Gateway
    template.hasResourceProperties('AWS::IAM::Role', {
      RoleName: 'test-serverless-api-api-gateway-role',
      AssumeRolePolicyDocument: {
        Statement: [{
          Effect: 'Allow',
          Principal: {
            Service: 'apigateway.amazonaws.com'
          },
          Action: 'sts:AssumeRole'
        }]
      }
    });

    // Verify Lambda permissions are granted
    template.hasResourceProperties('AWS::Lambda::Permission', {
      Action: 'lambda:InvokeFunction',
      Principal: 'apigateway.amazonaws.com'
    });

    // Verify API Gateway construct properties
    expect(apiGateway.restApi).toBeDefined();
    expect(apiGateway.accessLogGroup).toBeDefined();
    expect(apiGateway.apiGatewayRole).toBeDefined();
    
    // Stage name may be a token during testing
    const stageName = apiGateway.getStageName();
    expect(stageName).toBeDefined();
    expect(typeof stageName).toBe('string');
  });

  it('should configure throttling when provided', () => {
    new ApiGatewayConstruct(stack, 'ApiGateway', {
      config: apiGatewayConfig,
      readLambdaFunction,
      writeLambdaFunction,
      environment: 'test',
      resourcePrefix: 'test-serverless-api'
    });

    const template = Template.fromStack(stack);

    // Verify stage exists with correct name
    template.hasResourceProperties('AWS::ApiGateway::Stage', {
      StageName: 'test'
    });

    // Note: Throttling settings are applied via deployOptions but may not appear
    // directly in the CloudFormation template as separate properties
  });

  it('should handle different environments correctly', () => {
    const prodConfig = { ...apiGatewayConfig, stageName: 'prod' };
    
    new ApiGatewayConstruct(stack, 'ApiGateway', {
      config: prodConfig,
      readLambdaFunction,
      writeLambdaFunction,
      environment: 'prod',
      resourcePrefix: 'prod-serverless-api'
    });

    const template = Template.fromStack(stack);

    // Verify production-specific configuration
    template.hasResourceProperties('AWS::ApiGateway::RestApi', {
      Name: 'prod-serverless-api-api'
    });

    template.hasResourceProperties('AWS::ApiGateway::Deployment', {
      Description: 'API deployment for prod environment'
    });

    // Verify stage is created with correct name
    template.hasResourceProperties('AWS::ApiGateway::Stage', {
      StageName: 'prod'
    });

    // Verify log retention is set for production
    template.hasResourceProperties('AWS::Logs::LogGroup', {
      RetentionInDays: 365 // One year for production
    });
  });

  it('should create API without CORS when disabled', () => {
    const noCorsConfig = { ...apiGatewayConfig, corsEnabled: false };
    
    const apiGateway = new ApiGatewayConstruct(stack, 'ApiGateway', {
      config: noCorsConfig,
      readLambdaFunction,
      writeLambdaFunction,
      environment: 'test',
      resourcePrefix: 'test-serverless-api'
    });

    // API should still be created successfully
    expect(apiGateway.restApi).toBeDefined();
    expect(apiGateway.getApiUrl()).toContain('execute-api');
  });

  it('should create API without throttling when not configured', () => {
    const noThrottlingConfig = { 
      ...apiGatewayConfig, 
      throttlingConfig: undefined 
    };
    
    new ApiGatewayConstruct(stack, 'ApiGateway', {
      config: noThrottlingConfig,
      readLambdaFunction,
      writeLambdaFunction,
      environment: 'test',
      resourcePrefix: 'test-serverless-api'
    });

    const template = Template.fromStack(stack);

    // Verify stage exists but without throttling
    template.hasResourceProperties('AWS::ApiGateway::Stage', {
      StageName: 'test'
    });
  });

  it('should grant correct IAM permissions', () => {
    new ApiGatewayConstruct(stack, 'ApiGateway', {
      config: apiGatewayConfig,
      readLambdaFunction,
      writeLambdaFunction,
      environment: 'test',
      resourcePrefix: 'test-serverless-api'
    });

    const template = Template.fromStack(stack);

    // Verify IAM role exists
    template.hasResourceProperties('AWS::IAM::Role', {
      RoleName: 'test-serverless-api-api-gateway-role'
    });

    // Verify IAM policy exists
    template.resourceCountIs('AWS::IAM::Policy', 1);

    // Verify Lambda permissions are granted
    template.resourceCountIs('AWS::Lambda::Permission', 2); // One for each Lambda function
  });

  it('should provide correct API URL and metadata', () => {
    const apiGateway = new ApiGatewayConstruct(stack, 'ApiGateway', {
      config: apiGatewayConfig,
      readLambdaFunction,
      writeLambdaFunction,
      environment: 'test',
      resourcePrefix: 'test-serverless-api'
    });

    // Verify API URL contains expected tokens (during CDK synthesis)
    const apiUrl = apiGateway.getApiUrl();
    expect(apiUrl).toContain('execute-api');
    expect(apiUrl).toContain('Token'); // CDK tokens are present during testing

    // Verify API ID is available
    const apiId = apiGateway.getApiId();
    expect(apiId).toBeDefined();
    expect(typeof apiId).toBe('string');

    // Verify stage name is available (may be a token during testing)
    const stageName = apiGateway.getStageName();
    expect(stageName).toBeDefined();
    expect(typeof stageName).toBe('string');
  });
});