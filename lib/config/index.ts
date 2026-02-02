/**
 * Configuration management module for the serverless API CDK application.
 * 
 * This module provides environment-specific configuration management with support for:
 * - Multiple deployment environments (local, dev, preprod, prod)
 * - CDK context integration
 * - Environment variable overrides
 * - Configuration validation with detailed error messages
 * - Type-safe configuration objects for all CDK constructs
 * 
 * @example
 * ```typescript
 * import { detectEnvironment, createConfigurationFactory } from './config';
 * 
 * const app = new App();
 * const environment = detectEnvironment(app);
 * const configFactory = createConfigurationFactory(app, environment);
 * 
 * const envConfig = configFactory.getEnvironmentConfig();
 * const apiConfig = configFactory.createApiGatewayConfig();
 * ```
 */

// Core configuration types and classes
export {
  Environment,
  EnvironmentConfigManager,
  ConfigurationValidationError,
  createEnvironmentConfigManager,
  detectEnvironment
} from './environment-config';

// Configuration factory
export {
  ConfigurationFactory,
  createConfigurationFactory
} from './configuration-factory';

// Re-export types from the main types module for convenience
export type {
  EnvironmentConfig,
  ApiGatewayConfig,
  LambdaFunctionConfig,
  LayerConfig,
  DynamoDBConfig,
  MonitoringConfig,
  SecurityConfig,
  ThrottlingConfig,
  AuthConfig,
  VpcConfig,
  WafRuleConfig,
  MetricFilterConfig
} from '../types';