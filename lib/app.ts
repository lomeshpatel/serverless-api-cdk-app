#!/usr/bin/env node

/**
 * CDK App entry point for the Serverless API application.
 * 
 * This file creates the CDK app and instantiates the ServerlessApiStack
 * with environment-specific configuration. It supports deployment to
 * multiple environments (local, dev, preprod, prod) with different
 * AWS accounts and configurations.
 * 
 * Environment can be specified via:
 * - CDK context: --context environment=dev
 * - Environment variable: CDK_ENVIRONMENT=dev
 * - Defaults to 'local' if not specified
 * 
 * Usage examples:
 * - Local development: cdk deploy
 * - Development: cdk deploy --context environment=dev
 * - Production: cdk deploy --context environment=prod
 */

import { App, Environment } from 'aws-cdk-lib';
import { ServerlessApiStack } from './serverless-api-stack';
import { detectEnvironment, createEnvironmentConfigManager } from './config';
import { ServerlessApiStackProps } from './types';
import * as path from 'path';

/**
 * Main CDK application entry point.
 * Creates and configures the serverless API stack for the specified environment.
 */
function createApp(): App {
  const app = new App();

  // Detect target environment from context or environment variables
  const targetEnvironment = detectEnvironment(app);
  
  // Create environment configuration manager
  const configManager = createEnvironmentConfigManager(app, targetEnvironment);
  
  // Load and validate environment configuration
  const environmentConfig = configManager.loadConfiguration();

  // Define file paths relative to the project root
  const projectRoot = path.resolve(__dirname, '..');
  const apiDefinitionPath = path.join(projectRoot, 'src', 'openapi', 'api-spec.yaml');
  const lambdaCodePath = path.join(projectRoot, 'src', 'lambda', 'functions');
  const layerCodePath = path.join(projectRoot, 'src', 'lambda', 'layers', 'shared-layer');

  // Create CDK environment configuration for AWS account and region
  const cdkEnvironment: Environment = {
    account: environmentConfig.accountId,
    region: environmentConfig.region
  };

  // Create stack props with environment-specific configuration
  const stackProps: ServerlessApiStackProps = {
    env: cdkEnvironment,
    environmentConfig,
    apiDefinitionPath,
    lambdaCodePath,
    layerCodePath,
    description: `Serverless API Stack for ${targetEnvironment} environment`,
    stackName: `${environmentConfig.resourcePrefix}-stack`,
    tags: environmentConfig.tags
  };

  // Create the main serverless API stack
  const stack = new ServerlessApiStack(app, 'ServerlessApiStack', stackProps);

  // Add additional stack-level tags for better resource management
  stack.tags.setTag('StackType', 'ServerlessApi');
  stack.tags.setTag('CDKVersion', '2.x');
  stack.tags.setTag('DeploymentTarget', targetEnvironment);

  // Output important information for debugging and deployment
  console.log(`🚀 Creating Serverless API Stack for environment: ${targetEnvironment}`);
  console.log(`📍 Target AWS Account: ${environmentConfig.accountId}`);
  console.log(`🌍 Target AWS Region: ${environmentConfig.region}`);
  console.log(`🏷️  Resource Prefix: ${environmentConfig.resourcePrefix}`);
  console.log(`📋 Stack Name: ${stackProps.stackName}`);

  return app;
}

// Create and run the CDK application
const app = createApp();

// Export the app for testing purposes
export { app };