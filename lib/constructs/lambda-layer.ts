import { Construct } from 'constructs';
import { RemovalPolicy } from 'aws-cdk-lib';
import { LayerVersion, Runtime, Code } from 'aws-cdk-lib/aws-lambda';
import { LayerConfig, EnvironmentConfig } from '../types';

/**
 * Props for the Lambda layer construct.
 */
export interface LambdaLayerProps {
  /** Layer configuration */
  config: LayerConfig;
  /** Environment configuration for tagging and naming */
  environmentConfig: EnvironmentConfig;
}

/**
 * Lambda layer construct using L2 constructs.
 * Creates a Lambda layer with shared dependencies and code,
 * including proper versioning, runtime compatibility, and environment-specific configuration.
 * 
 * This construct is designed to be easily converted to an L3 construct in the future
 * by maintaining clear separation of concerns and standardized configuration interfaces.
 */
export class LambdaLayer extends Construct {
  /** The Lambda layer version instance */
  public readonly layerVersion: LayerVersion;

  constructor(scope: Construct, id: string, props: LambdaLayerProps) {
    super(scope, id);

    const { config, environmentConfig } = props;

    // Create the Lambda layer with L2 construct
    this.layerVersion = new LayerVersion(this, 'LayerVersion', {
      layerVersionName: this.getLayerVersionName(config.layerName, environmentConfig),
      description: config.description,
      compatibleRuntimes: config.compatibleRuntimes,
      code: Code.fromAsset(config.codePath),
      
      // Set removal policy based on environment
      removalPolicy: this.getRemovalPolicy(environmentConfig.environment)
    });
  }

  /**
   * Get the layer version ARN for Lambda function configuration.
   */
  public getLayerVersionArn(): string {
    return this.layerVersion.layerVersionArn;
  }

  /**
   * Get the layer version for Lambda function reference.
   */
  public getLayerVersion(): LayerVersion {
    return this.layerVersion;
  }

  /**
   * Generate environment-specific layer version name.
   * Includes environment prefix for clear identification and isolation.
   */
  private getLayerVersionName(baseName: string, environmentConfig: EnvironmentConfig): string {
    return `${environmentConfig.resourcePrefix}-${baseName}`;
  }

  /**
   * Determine removal policy based on environment.
   * Production environments should retain layers for rollback capability,
   * while development environments can destroy to save costs.
   */
  private getRemovalPolicy(environment: string): RemovalPolicy {
    switch (environment) {
      case 'prod':
      case 'preprod':
        return RemovalPolicy.RETAIN;
      case 'dev':
      case 'local':
      default:
        return RemovalPolicy.DESTROY;
    }
  }
}