import { Construct } from 'constructs';
import { Stack } from 'aws-cdk-lib';
import { 
  SpecRestApi, 
  ApiDefinition, 
  Cors, 
  CorsOptions,
  ThrottleSettings,
  MethodLoggingLevel,
  AccessLogFormat,
  LogGroupLogDestination,
  RequestValidator
} from 'aws-cdk-lib/aws-apigateway';
import { Function as LambdaFunction } from 'aws-cdk-lib/aws-lambda';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { Role, ServicePrincipal, PolicyStatement, Effect } from 'aws-cdk-lib/aws-iam';
import { RemovalPolicy, Duration, Size } from 'aws-cdk-lib';
import { ApiGatewayConfig } from '../types';

/**
 * Props for the API Gateway construct.
 */
export interface ApiGatewayConstructProps {
  /** Configuration for the API Gateway */
  config: ApiGatewayConfig;
  /** Lambda function for read operations */
  readLambdaFunction: LambdaFunction;
  /** Lambda function for write operations */
  writeLambdaFunction: LambdaFunction;
  /** Environment name for resource naming */
  environment: string;
  /** Resource prefix for naming */
  resourcePrefix: string;
}

/**
 * API Gateway construct that creates a REST API using OpenAPI specification.
 * 
 * This construct:
 * - Creates a SpecRestApi from OpenAPI specification
 * - Configures CORS for cross-origin requests
 * - Sets up throttling and monitoring
 * - Integrates with Lambda functions for request processing
 * - Implements comprehensive logging and error handling
 */
export class ApiGatewayConstruct extends Construct {
  /** The API Gateway REST API */
  public readonly restApi: SpecRestApi;
  
  /** CloudWatch log group for API Gateway access logs */
  public readonly accessLogGroup: LogGroup;
  
  /** IAM role for API Gateway to invoke Lambda functions */
  public readonly apiGatewayRole: Role;

  constructor(scope: Construct, id: string, props: ApiGatewayConstructProps) {
    super(scope, id);

    // Create CloudWatch log group for API Gateway access logs
    this.accessLogGroup = new LogGroup(this, 'AccessLogGroup', {
      logGroupName: `/aws/apigateway/${props.resourcePrefix}-api-access-logs`,
      retention: this.getLogRetention(props.environment),
      removalPolicy: props.environment === 'prod' ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY
    });

    // Create IAM role for API Gateway to invoke Lambda functions
    this.apiGatewayRole = new Role(this, 'ApiGatewayRole', {
      roleName: `${props.resourcePrefix}-api-gateway-role`,
      assumedBy: new ServicePrincipal('apigateway.amazonaws.com'),
      description: 'IAM role for API Gateway to invoke Lambda functions'
    });

    // Grant API Gateway permission to invoke Lambda functions
    this.apiGatewayRole.addToPolicy(new PolicyStatement({
      effect: Effect.ALLOW,
      actions: ['lambda:InvokeFunction'],
      resources: [
        props.readLambdaFunction.functionArn,
        props.writeLambdaFunction.functionArn
      ]
    }));

    // Grant API Gateway permission to write to CloudWatch logs
    this.apiGatewayRole.addToPolicy(new PolicyStatement({
      effect: Effect.ALLOW,
      actions: [
        'logs:CreateLogGroup',
        'logs:CreateLogStream',
        'logs:DescribeLogGroups',
        'logs:DescribeLogStreams',
        'logs:PutLogEvents',
        'logs:GetLogEvents',
        'logs:FilterLogEvents'
      ],
      resources: [this.accessLogGroup.logGroupArn]
    }));

    // Create the REST API using OpenAPI specification
    this.restApi = new SpecRestApi(this, 'RestApi', {
      restApiName: `${props.resourcePrefix}-api`,
      description: `Serverless API for ${props.environment} environment`,
      
      // Load OpenAPI specification with Lambda integration URIs substituted
      apiDefinition: this.createApiDefinitionWithIntegrations(
        props.config.openApiSpecPath,
        props.readLambdaFunction,
        props.writeLambdaFunction
      ),

      // Configure deployment stage
      deployOptions: {
        stageName: props.config.stageName,
        description: `API deployment for ${props.environment} environment`,

        // Configure logging
        loggingLevel: this.getLoggingLevel(props.environment),
        dataTraceEnabled: props.environment !== 'prod', // Disable in prod for security
        metricsEnabled: true,

        // Configure access logging
        accessLogDestination: new LogGroupLogDestination(this.accessLogGroup),
        accessLogFormat: AccessLogFormat.custom(
          JSON.stringify({
            requestId: '$context.requestId',
            ip: '$context.identity.sourceIp',
            caller: '$context.identity.caller',
            user: '$context.identity.user',
            requestTime: '$context.requestTime',
            httpMethod: '$context.httpMethod',
            resourcePath: '$context.resourcePath',
            status: '$context.status',
            protocol: '$context.protocol',
            responseLength: '$context.responseLength',
            responseLatency: '$context.responseTime',
            error: '$context.error.message',
            integrationError: '$context.integration.error',
            integrationStatus: '$context.integration.status',
            integrationLatency: '$context.integration.latency',
            integrationRequestId: '$context.integration.requestId',
            userAgent: '$context.identity.userAgent'
          })
        )
      },

      // Configure CORS if enabled (will be handled via OpenAPI spec)
      // Note: CORS is configured in the OpenAPI specification

      // Configure request validation
      policy: undefined, // Will be set via OpenAPI spec
      
      // Fail on warnings for stricter validation
      failOnWarnings: props.environment === 'prod',

      // Configure binary media types
      binaryMediaTypes: ['image/*', 'application/octet-stream'],

      // Configure minimum compression size
      minCompressionSize: Size.kibibytes(1)
    });

    // Grant Lambda functions permission to be invoked by API Gateway
    props.readLambdaFunction.grantInvoke(this.apiGatewayRole);
    props.writeLambdaFunction.grantInvoke(this.apiGatewayRole);

    // Add resource-based permissions for Lambda functions
    props.readLambdaFunction.addPermission('ApiGatewayInvokePermission', {
      principal: new ServicePrincipal('apigateway.amazonaws.com'),
      sourceArn: this.restApi.arnForExecuteApi()
    });

    props.writeLambdaFunction.addPermission('ApiGatewayInvokePermission', {
      principal: new ServicePrincipal('apigateway.amazonaws.com'),
      sourceArn: this.restApi.arnForExecuteApi()
    });

    // Set up Lambda integrations for the API methods
    this.setupLambdaIntegrations(props.readLambdaFunction, props.writeLambdaFunction);

    // Add tags to the API Gateway
    this.restApi.node.addMetadata('Environment', props.environment);
    this.restApi.node.addMetadata('Component', 'ApiGateway');

    // Configure throttling on the deployment stage if specified
    if (props.config.throttlingConfig) {
      const stage = this.restApi.deploymentStage;
      // Use escape hatch to add throttling settings
      const cfnStage = stage.node.defaultChild as any;
      if (cfnStage) {
        cfnStage.addPropertyOverride('ThrottleSettings', {
          RateLimit: props.config.throttlingConfig.rateLimit,
          BurstLimit: props.config.throttlingConfig.burstLimit
        });
      }
    }
  }

  /**
   * Get the API Gateway URL for the deployed stage.
   */
  public getApiUrl(): string {
    return this.restApi.url;
  }

  /**
   * Get the API Gateway REST API ID.
   */
  public getApiId(): string {
    return this.restApi.restApiId;
  }

  /**
   * Get the deployment stage name.
   */
  public getStageName(): string {
    return this.restApi.deploymentStage.stageName;
  }

  /**
   * Set up Lambda integrations for API Gateway methods.
   * This method ensures that the API Gateway methods are properly integrated with Lambda functions.
   */
  private setupLambdaIntegrations(
    readLambdaFunction: LambdaFunction,
    writeLambdaFunction: LambdaFunction
  ): void {
    // The integrations are defined in the OpenAPI specification
    // This method ensures the Lambda functions have the correct permissions
    // and validates that the integration is properly configured

    // Validate that the functions are properly configured
    if (!readLambdaFunction.functionArn || !writeLambdaFunction.functionArn) {
      throw new Error('Lambda functions must have valid ARNs for API Gateway integration');
    }

    // Additional integration validation or setup can be added here if needed
    // The actual integrations are handled via the OpenAPI specification
  }

  /**
   * Create CORS options for the API Gateway.
   */
  private createCorsOptions(): CorsOptions {
    return {
      allowOrigins: Cors.ALL_ORIGINS, // In production, restrict to specific origins
      allowMethods: Cors.ALL_METHODS,
      allowHeaders: [
        'Content-Type',
        'X-Amz-Date',
        'Authorization',
        'X-Api-Key',
        'X-Amz-Security-Token',
        'X-Amz-User-Agent',
        'X-Requested-With'
      ],
      allowCredentials: false,
      maxAge: Duration.hours(24)
    };
  }

  /**
   * Get environment-specific logging level.
   */
  private getLoggingLevel(environment: string): MethodLoggingLevel {
    switch (environment) {
      case 'local':
      case 'dev':
        return MethodLoggingLevel.INFO;
      case 'preprod':
        return MethodLoggingLevel.ERROR;
      case 'prod':
        return MethodLoggingLevel.ERROR;
      default:
        return MethodLoggingLevel.INFO;
    }
  }

  /**
   * Get environment-specific log retention period.
   */
  private getLogRetention(environment: string): RetentionDays {
    switch (environment) {
      case 'local':
        return RetentionDays.ONE_WEEK;
      case 'dev':
        return RetentionDays.ONE_MONTH;
      case 'preprod':
        return RetentionDays.THREE_MONTHS;
      case 'prod':
        return RetentionDays.ONE_YEAR;
      default:
        return RetentionDays.ONE_MONTH;
    }
  }

  /**
   * Create API definition with Lambda integration URIs substituted.
   */
  private createApiDefinitionWithIntegrations(
    openApiSpecPath: string,
    readLambdaFunction: LambdaFunction,
    writeLambdaFunction: LambdaFunction
  ): ApiDefinition {
    const fs = require('fs');
    const yaml = require('js-yaml');

    // Read the OpenAPI specification file
    const openApiContent = fs.readFileSync(openApiSpecPath, 'utf8');
    
    // Get the region from the stack
    const stack = Stack.of(this);
    const region = stack.region;
    
    // Create integration URIs for Lambda functions
    const readLambdaIntegrationUri = `arn:aws:apigateway:${region}:lambda:path/2015-03-31/functions/${readLambdaFunction.functionArn}/invocations`;
    const writeLambdaIntegrationUri = `arn:aws:apigateway:${region}:lambda:path/2015-03-31/functions/${writeLambdaFunction.functionArn}/invocations`;

    // Substitute the integration URIs in the OpenAPI content
    const substitutedContent = openApiContent
      .replace(/\${ReadLambdaIntegrationUri}/g, readLambdaIntegrationUri)
      .replace(/\${WriteLambdaIntegrationUri}/g, writeLambdaIntegrationUri);

    // Parse the YAML content and return as inline API definition
    const apiSpec = yaml.load(substitutedContent);
    return ApiDefinition.fromInline(apiSpec);
  }
}