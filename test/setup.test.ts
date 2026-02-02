import { describe, it, expect } from 'vitest';
import { EnvironmentConfig, ServerlessApiStackProps } from '../lib/types';

describe('CDK Project Setup', () => {
  it('should have proper TypeScript interfaces defined', () => {
    // Test that our core interfaces are properly structured
    const mockEnvConfig: EnvironmentConfig = {
      environment: 'test',
      accountId: '123456789012',
      region: 'us-east-1',
      resourcePrefix: 'test-api',
      tags: {
        Environment: 'test',
        Project: 'serverless-api'
      }
    };

    expect(mockEnvConfig.environment).toBe('test');
    expect(mockEnvConfig.accountId).toBe('123456789012');
    expect(mockEnvConfig.region).toBe('us-east-1');
    expect(mockEnvConfig.resourcePrefix).toBe('test-api');
    expect(mockEnvConfig.tags).toEqual({
      Environment: 'test',
      Project: 'serverless-api'
    });
  });

  it('should validate ServerlessApiStackProps interface', () => {
    const mockStackProps: Partial<ServerlessApiStackProps> = {
      apiDefinitionPath: './src/openapi/api.yaml',
      lambdaCodePath: './src/lambda/functions',
      layerCodePath: './src/lambda/layers',
      environmentConfig: {
        environment: 'dev',
        accountId: '123456789012',
        region: 'us-west-2',
        resourcePrefix: 'dev-api',
        tags: { Environment: 'dev' }
      }
    };

    expect(mockStackProps.apiDefinitionPath).toBe('./src/openapi/api.yaml');
    expect(mockStackProps.lambdaCodePath).toBe('./src/lambda/functions');
    expect(mockStackProps.layerCodePath).toBe('./src/lambda/layers');
    expect(mockStackProps.environmentConfig?.environment).toBe('dev');
  });
});