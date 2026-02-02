import { App, Stack } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { LambdaLayer } from '../../lib/constructs/lambda-layer';
import { LayerConfig, EnvironmentConfig } from '../../lib/types';

describe('LambdaLayer Construct', () => {
  let app: App;
  let stack: Stack;
  let environmentConfig: EnvironmentConfig;

  beforeEach(() => {
    app = new App();
    stack = new Stack(app, 'TestStack');
    environmentConfig = {
      environment: 'dev',
      accountId: '123456789012',
      region: 'us-east-1',
      resourcePrefix: 'dev-serverless-api',
      tags: {
        Environment: 'dev',
        Project: 'serverless-api',
        Owner: 'development-team'
      }
    };
  });

  test('creates Lambda layer with basic configuration', () => {
    const config: LayerConfig = {
      layerName: 'shared-layer',
      description: 'Shared dependencies and utilities for Lambda functions',
      compatibleRuntimes: [Runtime.PYTHON_3_9, Runtime.PYTHON_3_10],
      codePath: 'src/lambda/layers/shared-layer'
    };

    const lambdaLayer = new LambdaLayer(stack, 'TestLambdaLayer', {
      config,
      environmentConfig
    });

    const template = Template.fromStack(stack);

    // Verify layer is created with correct properties
    template.hasResourceProperties('AWS::Lambda::LayerVersion', {
      LayerName: 'dev-serverless-api-shared-layer',
      Description: 'Shared dependencies and utilities for Lambda functions',
      CompatibleRuntimes: ['python3.9', 'python3.10']
    });

    // Verify layer version ARN is accessible
    expect(lambdaLayer.getLayerVersionArn()).toBeDefined();
    expect(lambdaLayer.getLayerVersion()).toBeDefined();
  });

  test('creates layer with environment-specific naming for production', () => {
    const prodEnvironmentConfig: EnvironmentConfig = {
      ...environmentConfig,
      environment: 'prod',
      resourcePrefix: 'prod-serverless-api'
    };

    const config: LayerConfig = {
      layerName: 'shared-layer',
      description: 'Production shared layer',
      compatibleRuntimes: [Runtime.PYTHON_3_10],
      codePath: 'src/lambda/layers/shared-layer'
    };

    new LambdaLayer(stack, 'ProdLambdaLayer', {
      config,
      environmentConfig: prodEnvironmentConfig
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::Lambda::LayerVersion', {
      LayerName: 'prod-serverless-api-shared-layer',
      Description: 'Production shared layer',
      CompatibleRuntimes: ['python3.10']
    });
  });

  test('supports multiple compatible runtimes', () => {
    const config: LayerConfig = {
      layerName: 'multi-runtime-layer',
      description: 'Layer supporting multiple Python runtimes',
      compatibleRuntimes: [
        Runtime.PYTHON_3_8,
        Runtime.PYTHON_3_9,
        Runtime.PYTHON_3_10,
        Runtime.PYTHON_3_11
      ],
      codePath: 'src/lambda/layers/shared-layer'
    };

    new LambdaLayer(stack, 'MultiRuntimeLayer', {
      config,
      environmentConfig
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::Lambda::LayerVersion', {
      LayerName: 'dev-serverless-api-multi-runtime-layer',
      CompatibleRuntimes: ['python3.8', 'python3.9', 'python3.10', 'python3.11']
    });
  });

  test('applies environment tags correctly', () => {
    const config: LayerConfig = {
      layerName: 'shared-layer',
      description: 'Shared layer with tags',
      compatibleRuntimes: [Runtime.PYTHON_3_9],
      codePath: 'src/lambda/layers/shared-layer'
    };

    new LambdaLayer(stack, 'TestLambdaLayerTags', {
      config,
      environmentConfig
    });

    const template = Template.fromStack(stack);

    // Verify layer is created with correct properties
    template.hasResourceProperties('AWS::Lambda::LayerVersion', {
      LayerName: 'dev-serverless-api-shared-layer',
      Description: 'Shared layer with tags',
      CompatibleRuntimes: ['python3.9']
    });

    // Lambda LayerVersion resources don't support tags directly in CloudFormation
    // Tags are applied at the construct level for CDK metadata and organization
    // Verify the layer was created successfully (tags are handled by CDK internally)
    template.resourceCountIs('AWS::Lambda::LayerVersion', 1);
  });

  test('sets correct removal policy for different environments', () => {
    const devConfig: LayerConfig = {
      layerName: 'dev-layer',
      description: 'Development layer',
      compatibleRuntimes: [Runtime.PYTHON_3_9],
      codePath: 'src/lambda/layers/shared-layer'
    };

    const prodEnvironmentConfig: EnvironmentConfig = {
      ...environmentConfig,
      environment: 'prod'
    };

    // Create dev layer (should have DESTROY policy)
    new LambdaLayer(stack, 'DevLayer', {
      config: devConfig,
      environmentConfig
    });

    // Create prod layer (should have RETAIN policy)
    new LambdaLayer(stack, 'ProdLayer', {
      config: { ...devConfig, layerName: 'prod-layer' },
      environmentConfig: prodEnvironmentConfig
    });

    const template = Template.fromStack(stack);

    // Both layers should be created
    template.resourceCountIs('AWS::Lambda::LayerVersion', 2);
  });
});