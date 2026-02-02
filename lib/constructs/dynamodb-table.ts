import { Construct } from 'constructs';
import { RemovalPolicy, Tags } from 'aws-cdk-lib';
import { Table, BillingMode, AttributeType, ProjectionType } from 'aws-cdk-lib/aws-dynamodb';
import { DynamoDBConfig, EnvironmentConfig } from '../types';

/**
 * Props for the DynamoDB table construct.
 */
export interface DynamoDBTableProps {
  /** DynamoDB configuration */
  config: DynamoDBConfig;
  /** Environment configuration for tagging and naming */
  environmentConfig: EnvironmentConfig;
}

/**
 * DynamoDB table construct using L2 constructs.
 * Creates a DynamoDB table with environment-specific configuration,
 * including partition/sort keys, billing mode, encryption, and point-in-time recovery.
 * 
 * This construct is designed to be easily converted to an L3 construct in the future
 * by maintaining clear separation of concerns and standardized configuration interfaces.
 */
export class DynamoDBTable extends Construct {
  /** The DynamoDB table instance */
  public readonly table: Table;

  constructor(scope: Construct, id: string, props: DynamoDBTableProps) {
    super(scope, id);

    const { config, environmentConfig } = props;

    // Create the DynamoDB table with L2 construct
    this.table = new Table(this, 'Table', {
      tableName: config.tableName,
      partitionKey: config.partitionKey,
      sortKey: config.sortKey,
      billingMode: config.billingMode,
      pointInTimeRecoverySpecification: {
        pointInTimeRecoveryEnabled: config.pointInTimeRecovery
      },
      encryption: config.encryption,
      
      // Set removal policy based on environment
      removalPolicy: this.getRemovalPolicy(environmentConfig.environment),
      
      // Enable deletion protection for production environments
      deletionProtection: this.shouldEnableDeletionProtection(environmentConfig.environment)
    });

    // Add Global Secondary Indexes if configured
    if (config.globalSecondaryIndexes) {
      config.globalSecondaryIndexes.forEach((gsiConfig, index) => {
        this.table.addGlobalSecondaryIndex({
          indexName: gsiConfig.indexName,
          partitionKey: gsiConfig.partitionKey,
          sortKey: gsiConfig.sortKey,
          projectionType: this.convertProjectionType(gsiConfig.projectionType),
          nonKeyAttributes: gsiConfig.nonKeyAttributes
        });
      });
    }

    // Apply environment-specific tags
    this.applyTags(environmentConfig);
  }

  /**
   * Get the table name for external reference.
   */
  public getTableName(): string {
    return this.table.tableName;
  }

  /**
   * Get the table ARN for IAM policies.
   */
  public getTableArn(): string {
    return this.table.tableArn;
  }

  /**
   * Grant read permissions to a principal.
   * 
   * @param grantee The principal to grant read access to
   */
  public grantReadData(grantee: any) {
    return this.table.grantReadData(grantee);
  }

  /**
   * Grant write permissions to a principal.
   * 
   * @param grantee The principal to grant write access to
   */
  public grantWriteData(grantee: any) {
    return this.table.grantWriteData(grantee);
  }

  /**
   * Grant read and write permissions to a principal.
   * 
   * @param grantee The principal to grant read/write access to
   */
  public grantReadWriteData(grantee: any) {
    return this.table.grantReadWriteData(grantee);
  }

  /**
   * Determine removal policy based on environment.
   * Production environments should retain data, while development environments can destroy.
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

  /**
   * Determine if deletion protection should be enabled based on environment.
   * Only enable for production environments to prevent accidental deletion.
   */
  private shouldEnableDeletionProtection(environment: string): boolean {
    return environment === 'prod';
  }

  /**
   * Convert projection type string to CDK enum.
   */
  private convertProjectionType(projectionType: string): ProjectionType {
    switch (projectionType) {
      case 'ALL':
        return ProjectionType.ALL;
      case 'KEYS_ONLY':
        return ProjectionType.KEYS_ONLY;
      case 'INCLUDE':
        return ProjectionType.INCLUDE;
      default:
        return ProjectionType.ALL;
    }
  }

  /**
   * Apply environment-specific tags to the table.
   */
  private applyTags(environmentConfig: EnvironmentConfig): void {
    // Apply all tags from environment configuration
    Object.entries(environmentConfig.tags).forEach(([key, value]) => {
      Tags.of(this.table).add(key, value);
    });

    // Add additional resource-specific tags
    Tags.of(this.table).add('ResourceType', 'DynamoDB');
    Tags.of(this.table).add('Component', 'DataStorage');
  }
}