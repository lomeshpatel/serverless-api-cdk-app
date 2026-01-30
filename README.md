# Serverless API CDK App

A serverless API built with AWS CDK using TypeScript, featuring API Gateway, Lambda functions, and DynamoDB.

## Project Structure

```
├── lib/                    # CDK constructs and stacks
│   └── types.ts           # Core TypeScript interfaces
├── src/
│   ├── lambda/
│   │   ├── functions/     # Lambda function implementations
│   │   └── layers/        # Lambda layer code and dependencies
│   └── openapi/           # OpenAPI specifications
├── test/                  # Unit and property-based tests
├── cdk.json              # CDK configuration
├── tsconfig.json         # TypeScript configuration
├── vitest.config.ts      # Vitest test configuration
└── package.json          # Project dependencies and scripts
```

## Getting Started

### Prerequisites

- Node.js (v18 or later)
- AWS CLI configured with appropriate credentials
- AWS CDK CLI installed globally: `npm install -g aws-cdk`

### Installation

```bash
npm install
```

### Available Scripts

- `npm run build` - Compile TypeScript
- `npm run watch` - Watch mode compilation
- `npm test` - Run tests once
- `npm run test:watch` - Run tests in watch mode
- `npm run test:ui` - Run tests with UI
- `npm run test:coverage` - Run tests with coverage report
- `npm run cdk` - Run CDK commands
- `npm run deploy` - Deploy the stack
- `npm run diff` - Show deployment diff
- `npm run synth` - Synthesize CloudFormation template
- `npm run destroy` - Destroy the stack

### Development

1. Build the project: `npm run build`
2. Run tests: `npm test`
3. Synthesize CloudFormation: `npm run synth`
4. Deploy to AWS: `npm run deploy`

## Architecture

The application follows a serverless architecture pattern:

- **API Gateway**: REST API with OpenAPI specification
- **Lambda Functions**: Python-based functions for business logic
- **Lambda Layer**: Shared dependencies and Data Access Layer
- **DynamoDB**: NoSQL database for data persistence

## Environment Support

The application supports deployment to multiple environments:

- `local` - Local development with DynamoDB Local
- `dev` - Development environment
- `preprod` - Pre-production environment
- `prod` - Production environment

Each environment uses environment-specific configurations for resource naming, capacity, and security settings.

## Testing

The project uses Vitest for both unit tests and property-based tests:

- **Unit Tests**: Test specific examples and edge cases
- **Property-Based Tests**: Validate universal properties across randomized inputs

Run tests with: `npm test`

## Contributing

1. Follow the existing code structure and patterns
2. Add tests for new functionality
3. Update documentation as needed
4. Ensure all tests pass before submitting changes