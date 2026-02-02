import { Construct } from 'constructs';
import { Stack, Duration, Tags } from 'aws-cdk-lib';
import { Function as LambdaFunction, Code } from 'aws-cdk-lib/aws-lambda';
import { Alarm, Metric, ComparisonOperator, TreatMissingData } from 'aws-cdk-lib/aws-cloudwatch';
import { SnsAction } from 'aws-cdk-lib/aws-cloudwatch-actions';
import { Topic } from 'aws-cdk-lib/aws-sns';

// Import our custom constructs
import { ApiGatewayConstruct } from './constructs/api-gateway';
import { DynamoDBTable } from './constructs/dynamodb-table';
import { LambdaLayer } from './constructs/lambda-layer';

// Import configuration types and factories
import { 
  ServerlessApiStackProps
} from './types';
import { createConfigurationFactory, Environment, ConfigurationFactory } from './config';

/**
 * Main CDK stack for the serverless API application.
 * 
 * This stack orchestrates all AWS resources including:
 * - API Gateway with OpenAPI specification
 * - Lambda functions for read and write operations
 * - Lambda layer with shared dependencies
 * - DynamoDB table for data persistence
 * - IAM permissions between resources
 * - CloudWatch monitoring and alarms
 * 
 * The stack is designed with L2 constructs to enable future conversion to L3 constructs
 * while maintaining clear separation of concerns and environment-specific configuration.
 */
export class ServerlessApiStack extends Stack {
  /** API Gateway construct */
  public readonly apiGateway: ApiGatewayConstruct;
  
  /** DynamoDB table construct */
  public readonly dynamoDBTable: DynamoDBTable;
  
  /** Lambda layer construct */
  public readonly lambdaLayer: LambdaLayer;
  
  /** Read Lambda function */
  public readonly readLambdaFunction: LambdaFunction;
  
  /** Write Lambda function */
  public readonly writeLambdaFunction: LambdaFunction;
  
  /** SNS topic for alarm notifications */
  public readonly alarmTopic: Topic;

  constructor(scope: Construct, id: string, props: ServerlessApiStackProps) {
    super(scope, id, props);

    // Create configuration factory for this stack
    const configFactory = createConfigurationFactory(this.node.root as any, props.environmentConfig.environment as Environment);
    
    // Apply environment-specific tags to the entire stack
    this.applyStackTags(props.environmentConfig);

    // Create SNS topic for alarm notifications
    this.alarmTopic = this.createAlarmTopic(props);

    // Create DynamoDB table
    this.dynamoDBTable = this.createDynamoDBTable(configFactory, props);

    // Create Lambda layer with shared dependencies
    this.lambdaLayer = this.createLambdaLayer(configFactory, props);

    // Create Lambda functions
    this.readLambdaFunction = this.createReadLambdaFunction(configFactory, props);
    this.writeLambdaFunction = this.createWriteLambdaFunction(configFactory, props);

    // Configure IAM permissions between resources
    this.configureIAMPermissions();

    // Create API Gateway with Lambda integrations
    this.apiGateway = this.createApiGateway(configFactory, props);

    // Set up CloudWatch monitoring and alarms
    this.setupCloudWatchMonitoring(props);
  }

  /**
   * Create DynamoDB table with environment-specific configuration.
   */
  private createDynamoDBTable(configFactory: ConfigurationFactory, props: ServerlessApiStackProps): DynamoDBTable {
    const dynamoDBConfig = configFactory.createDynamoDBConfig();

    return new DynamoDBTable(this, 'DynamoDBTable', {
      config: dynamoDBConfig,
      environmentConfig: props.environmentConfig
    });
  }

  /**
   * Create Lambda layer with shared dependencies.
   */
  private createLambdaLayer(configFactory: ConfigurationFactory, props: ServerlessApiStackProps): LambdaLayer {
    const layerConfig = configFactory.createLayerConfig();

    return new LambdaLayer(this, 'LambdaLayer', {
      config: layerConfig,
      environmentConfig: props.environmentConfig
    });
  }

  /**
   * Create read Lambda function.
   */
  private createReadLambdaFunction(configFactory: ConfigurationFactory, props: ServerlessApiStackProps): LambdaFunction {
    const functionConfig = configFactory.createReadLambdaConfig();

    // Update environment variables to include actual DynamoDB table name
    const environmentVariables = {
      ...functionConfig.environmentVariables,
      TABLE_NAME: this.dynamoDBTable.getTableName()
    };

    const lambdaFunction = new LambdaFunction(this, 'ReadLambdaFunction', {
      functionName: functionConfig.functionName,
      handler: functionConfig.handler,
      runtime: functionConfig.runtime,
      timeout: functionConfig.timeout,
      memorySize: functionConfig.memorySize,
      environment: environmentVariables,
      code: Code.fromAsset(props.lambdaCodePath),
      layers: [this.lambdaLayer.getLayerVersion()],
      reservedConcurrentExecutions: functionConfig.reservedConcurrency
    });

    // Apply tags
    Tags.of(lambdaFunction).add('Component', 'ReadFunction');
    Tags.of(lambdaFunction).add('FunctionType', 'Read');

    return lambdaFunction;
  }

  /**
   * Create write Lambda function.
   */
  private createWriteLambdaFunction(configFactory: ConfigurationFactory, props: ServerlessApiStackProps): LambdaFunction {
    const functionConfig = configFactory.createWriteLambdaConfig();

    // Update environment variables to include actual DynamoDB table name
    const environmentVariables = {
      ...functionConfig.environmentVariables,
      TABLE_NAME: this.dynamoDBTable.getTableName()
    };

    const lambdaFunction = new LambdaFunction(this, 'WriteLambdaFunction', {
      functionName: functionConfig.functionName,
      handler: functionConfig.handler,
      runtime: functionConfig.runtime,
      timeout: functionConfig.timeout,
      memorySize: functionConfig.memorySize,
      environment: environmentVariables,
      code: Code.fromAsset(props.lambdaCodePath),
      layers: [this.lambdaLayer.getLayerVersion()],
      reservedConcurrentExecutions: functionConfig.reservedConcurrency
    });

    // Apply tags
    Tags.of(lambdaFunction).add('Component', 'WriteFunction');
    Tags.of(lambdaFunction).add('FunctionType', 'Write');

    return lambdaFunction;
  }

  /**
   * Configure IAM permissions between resources.
   */
  private configureIAMPermissions(): void {
    // Grant Lambda functions read/write access to DynamoDB table
    this.dynamoDBTable.grantReadData(this.readLambdaFunction);
    this.dynamoDBTable.grantReadWriteData(this.writeLambdaFunction);

    // Lambda functions already have CloudWatch Logs permissions by default
    // Additional permissions can be added here as needed
  }

  /**
   * Create API Gateway with Lambda integrations.
   */
  private createApiGateway(configFactory: ConfigurationFactory, props: ServerlessApiStackProps): ApiGatewayConstruct {
    const apiGatewayConfig = configFactory.createApiGatewayConfig();

    return new ApiGatewayConstruct(this, 'ApiGateway', {
      config: apiGatewayConfig,
      readLambdaFunction: this.readLambdaFunction,
      writeLambdaFunction: this.writeLambdaFunction,
      environment: props.environmentConfig.environment,
      resourcePrefix: props.environmentConfig.resourcePrefix
    });
  }

  /**
   * Create SNS topic for alarm notifications.
   */
  private createAlarmTopic(props: ServerlessApiStackProps): Topic {
    const topic = new Topic(this, 'AlarmTopic', {
      topicName: `${props.environmentConfig.resourcePrefix}-alarms`,
      displayName: `Alarms for ${props.environmentConfig.environment} environment`
    });

    // Add email subscription for production environments
    if (props.environmentConfig.environment === 'prod') {
      // In a real implementation, this email would come from configuration
      // For now, we'll create the topic without subscriptions
      // Users can add subscriptions manually or through configuration
    }

    Tags.of(topic).add('Component', 'Monitoring');
    return topic;
  }

  /**
   * Set up CloudWatch monitoring and alarms.
   */
  private setupCloudWatchMonitoring(props: ServerlessApiStackProps): void {
    const snsAction = new SnsAction(this.alarmTopic);

    // Lambda function error alarms
    this.createLambdaErrorAlarm('ReadFunctionErrors', this.readLambdaFunction, snsAction);
    this.createLambdaErrorAlarm('WriteFunctionErrors', this.writeLambdaFunction, snsAction);

    // Lambda function duration alarms
    this.createLambdaDurationAlarm('ReadFunctionDuration', this.readLambdaFunction, snsAction);
    this.createLambdaDurationAlarm('WriteFunctionDuration', this.writeLambdaFunction, snsAction);

    // API Gateway error alarms
    this.createApiGatewayErrorAlarm(snsAction);

    // DynamoDB throttling alarms
    this.createDynamoDBThrottlingAlarm(snsAction);
  }

  /**
   * Create Lambda function error alarm.
   */
  private createLambdaErrorAlarm(alarmName: string, lambdaFunction: LambdaFunction, snsAction: SnsAction): void {
    const alarm = new Alarm(this, alarmName, {
      alarmName: `${this.stackName}-${alarmName}`,
      alarmDescription: `Error rate alarm for ${lambdaFunction.functionName}`,
      metric: lambdaFunction.metricErrors({
        period: Duration.minutes(5)
      }),
      threshold: 1,
      evaluationPeriods: 2,
      comparisonOperator: ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      treatMissingData: TreatMissingData.NOT_BREACHING
    });

    alarm.addAlarmAction(snsAction);
  }

  /**
   * Create Lambda function duration alarm.
   */
  private createLambdaDurationAlarm(alarmName: string, lambdaFunction: LambdaFunction, snsAction: SnsAction): void {
    const alarm = new Alarm(this, alarmName, {
      alarmName: `${this.stackName}-${alarmName}`,
      alarmDescription: `Duration alarm for ${lambdaFunction.functionName}`,
      metric: lambdaFunction.metricDuration({
        period: Duration.minutes(5)
      }),
      threshold: 25000, // 25 seconds (5 seconds before timeout)
      evaluationPeriods: 3,
      comparisonOperator: ComparisonOperator.GREATER_THAN_THRESHOLD,
      treatMissingData: TreatMissingData.NOT_BREACHING
    });

    alarm.addAlarmAction(snsAction);
  }

  /**
   * Create API Gateway error alarm.
   */
  private createApiGatewayErrorAlarm(snsAction: SnsAction): void {
    const alarm = new Alarm(this, 'ApiGateway5XXErrors', {
      alarmName: `${this.stackName}-ApiGateway5XXErrors`,
      alarmDescription: 'API Gateway 5XX error rate alarm',
      metric: new Metric({
        namespace: 'AWS/ApiGateway',
        metricName: '5XXError',
        dimensionsMap: {
          ApiName: this.apiGateway.restApi.restApiName
        },
        period: Duration.minutes(5)
      }),
      threshold: 5,
      evaluationPeriods: 2,
      comparisonOperator: ComparisonOperator.GREATER_THAN_THRESHOLD,
      treatMissingData: TreatMissingData.NOT_BREACHING
    });

    alarm.addAlarmAction(snsAction);
  }

  /**
   * Create DynamoDB throttling alarm.
   */
  private createDynamoDBThrottlingAlarm(snsAction: SnsAction): void {
    const alarm = new Alarm(this, 'DynamoDBThrottling', {
      alarmName: `${this.stackName}-DynamoDBThrottling`,
      alarmDescription: 'DynamoDB throttling alarm',
      metric: new Metric({
        namespace: 'AWS/DynamoDB',
        metricName: 'ThrottledRequests',
        dimensionsMap: {
          TableName: this.dynamoDBTable.getTableName()
        },
        period: Duration.minutes(5)
      }),
      threshold: 1,
      evaluationPeriods: 2,
      comparisonOperator: ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      treatMissingData: TreatMissingData.NOT_BREACHING
    });

    alarm.addAlarmAction(snsAction);
  }

  /**
   * Apply environment-specific tags to the entire stack.
   */
  private applyStackTags(environmentConfig: any): void {
    // Apply all tags from environment configuration
    Object.entries(environmentConfig.tags).forEach(([key, value]) => {
      Tags.of(this).add(key, value as string);
    });

    // Add additional stack-specific tags
    Tags.of(this).add('StackType', 'ServerlessApi');
    Tags.of(this).add('CDKVersion', '2.x');
  }
}