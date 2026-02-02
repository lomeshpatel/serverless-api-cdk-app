import { App, Stack } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { BillingMode, TableEncryption, AttributeType } from 'aws-cdk-lib/aws-dynamodb';
import { DynamoDBTable } from '../../lib/constructs/dynamodb-table';
import { DynamoDBConfig, EnvironmentConfig } from '../../lib/types';

describe('DynamoDBTable Construct', () => {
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

  test('creates DynamoDB table with basic configuration', () => {
    const config: DynamoDBConfig = {
      tableName: 'dev-serverless-api-data-table',
      partitionKey: {
        name: 'PK',
        type: AttributeType.STRING
      },
      sortKey: {
        name: 'SK',
        type: AttributeType.STRING
      },
      billingMode: BillingMode.PAY_PER_REQUEST,
      pointInTimeRecovery: false,
      encryption: TableEncryption.DEFAULT
    };

    const dynamoDBTable = new DynamoDBTable(stack, 'TestDynamoDBTable', {
      config,
      environmentConfig
    });

    const template = Template.fromStack(stack);

    // Verify table is created with correct properties
    template.hasResourceProperties('AWS::DynamoDB::Table', {
      TableName: 'dev-serverless-api-data-table',
      BillingMode: 'PAY_PER_REQUEST',
      AttributeDefinitions: [
        {
          AttributeName: 'PK',
          AttributeType: 'S'
        },
        {
          AttributeName: 'SK',
          AttributeType: 'S'
        }
      ],
      KeySchema: [
        {
          AttributeName: 'PK',
          KeyType: 'HASH'
        },
        {
          AttributeName: 'SK',
          KeyType: 'RANGE'
        }
      ],
      PointInTimeRecoverySpecification: {
        PointInTimeRecoveryEnabled: false
      }
    });

    // Verify table name and ARN are accessible (CDK uses tokens at synthesis time)
    expect(dynamoDBTable.getTableName()).toBeDefined();
    expect(dynamoDBTable.getTableArn()).toBeDefined();
  });

  test('creates table with point-in-time recovery enabled for production', () => {
    const prodEnvironmentConfig: EnvironmentConfig = {
      ...environmentConfig,
      environment: 'prod',
      resourcePrefix: 'prod-serverless-api'
    };

    const config: DynamoDBConfig = {
      tableName: 'prod-serverless-api-data-table',
      partitionKey: {
        name: 'PK',
        type: AttributeType.STRING
      },
      billingMode: BillingMode.PROVISIONED,
      pointInTimeRecovery: true,
      encryption: TableEncryption.AWS_MANAGED
    };

    new DynamoDBTable(stack, 'ProdDynamoDBTable', {
      config,
      environmentConfig: prodEnvironmentConfig
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::DynamoDB::Table', {
      TableName: 'prod-serverless-api-data-table',
      PointInTimeRecoverySpecification: {
        PointInTimeRecoveryEnabled: true
      },
      SSESpecification: {
        SSEEnabled: true
      },
      DeletionProtectionEnabled: true
    });
  });

  test('creates table with Global Secondary Index', () => {
    const config: DynamoDBConfig = {
      tableName: 'dev-serverless-api-data-table',
      partitionKey: {
        name: 'PK',
        type: AttributeType.STRING
      },
      sortKey: {
        name: 'SK',
        type: AttributeType.STRING
      },
      billingMode: BillingMode.PAY_PER_REQUEST,
      pointInTimeRecovery: false,
      encryption: TableEncryption.DEFAULT,
      globalSecondaryIndexes: [
        {
          indexName: 'GSI1',
          partitionKey: {
            name: 'GSI1PK',
            type: AttributeType.STRING
          },
          sortKey: {
            name: 'GSI1SK',
            type: AttributeType.STRING
          },
          projectionType: 'ALL'
        }
      ]
    };

    new DynamoDBTable(stack, 'TestDynamoDBTableWithGSI', {
      config,
      environmentConfig
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::DynamoDB::Table', {
      GlobalSecondaryIndexes: [
        {
          IndexName: 'GSI1',
          KeySchema: [
            {
              AttributeName: 'GSI1PK',
              KeyType: 'HASH'
            },
            {
              AttributeName: 'GSI1SK',
              KeyType: 'RANGE'
            }
          ],
          Projection: {
            ProjectionType: 'ALL'
          }
        }
      ]
    });
  });

  test('applies environment tags correctly', () => {
    const config: DynamoDBConfig = {
      tableName: 'dev-serverless-api-data-table',
      partitionKey: {
        name: 'PK',
        type: AttributeType.STRING
      },
      billingMode: BillingMode.PAY_PER_REQUEST,
      pointInTimeRecovery: false,
      encryption: TableEncryption.DEFAULT
    };

    new DynamoDBTable(stack, 'TestDynamoDBTableTags', {
      config,
      environmentConfig
    });

    const template = Template.fromStack(stack);

    // Verify tags are applied - check individual tags exist
    template.hasResourceProperties('AWS::DynamoDB::Table', {
      TableName: 'dev-serverless-api-data-table'
    });

    // Verify specific tags exist in the template
    const resources = template.findResources('AWS::DynamoDB::Table');
    const tableResource = Object.values(resources)[0] as any;
    const tags = tableResource.Properties.Tags;
    
    expect(tags).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ Key: 'Environment', Value: 'dev' }),
        expect.objectContaining({ Key: 'Project', Value: 'serverless-api' }),
        expect.objectContaining({ Key: 'Owner', Value: 'development-team' }),
        expect.objectContaining({ Key: 'ResourceType', Value: 'DynamoDB' }),
        expect.objectContaining({ Key: 'Component', Value: 'DataStorage' })
      ])
    );
  });
});