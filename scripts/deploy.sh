#!/bin/bash

# Deployment script for Serverless API CDK application
# Usage: ./scripts/deploy.sh <environment> [options]
# Example: ./scripts/deploy.sh dev --diff-first

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

# Function to show usage
show_usage() {
    echo "Usage: $0 <environment> [options]"
    echo ""
    echo "Environments:"
    echo "  local     - Local development environment"
    echo "  dev       - Development environment"
    echo "  preprod   - Pre-production environment"
    echo "  prod      - Production environment"
    echo ""
    echo "Options:"
    echo "  --diff-first    Show differences before deploying"
    echo "  --synth-only    Only synthesize, don't deploy"
    echo "  --no-build      Skip TypeScript compilation"
    echo "  --help          Show this help message"
    echo ""
    echo "Examples:"
    echo "  $0 dev                    # Deploy to development"
    echo "  $0 prod --diff-first      # Show diff then deploy to production"
    echo "  $0 preprod --synth-only   # Only synthesize for pre-production"
}

# Parse command line arguments
ENVIRONMENT=""
DIFF_FIRST=false
SYNTH_ONLY=false
NO_BUILD=false

while [[ $# -gt 0 ]]; do
    case $1 in
        local|dev|preprod|prod)
            ENVIRONMENT="$1"
            shift
            ;;
        --diff-first)
            DIFF_FIRST=true
            shift
            ;;
        --synth-only)
            SYNTH_ONLY=true
            shift
            ;;
        --no-build)
            NO_BUILD=true
            shift
            ;;
        --help)
            show_usage
            exit 0
            ;;
        *)
            print_error "Unknown option: $1"
            show_usage
            exit 1
            ;;
    esac
done

# Validate environment parameter
if [[ -z "$ENVIRONMENT" ]]; then
    print_error "Environment parameter is required"
    show_usage
    exit 1
fi

if [[ ! "$ENVIRONMENT" =~ ^(local|dev|preprod|prod)$ ]]; then
    print_error "Invalid environment: $ENVIRONMENT"
    show_usage
    exit 1
fi

# Check if we're in the project root
if [[ ! -f "package.json" ]] || [[ ! -f "cdk.json" ]]; then
    print_error "This script must be run from the project root directory"
    exit 1
fi

# Check if required tools are installed
command -v node >/dev/null 2>&1 || { print_error "Node.js is required but not installed"; exit 1; }
command -v npm >/dev/null 2>&1 || { print_error "npm is required but not installed"; exit 1; }
command -v cdk >/dev/null 2>&1 || { print_error "AWS CDK CLI is required but not installed. Run: npm install -g aws-cdk"; exit 1; }

print_info "Starting deployment to $ENVIRONMENT environment"

# Build TypeScript if not skipped
if [[ "$NO_BUILD" != true ]]; then
    print_info "Building TypeScript..."
    npm run build
    print_success "TypeScript build completed"
fi

# Run tests
print_info "Running tests..."
npm test
print_success "All tests passed"

# Set CDK context for environment
CDK_CONTEXT="--context environment=$ENVIRONMENT"

# Show diff if requested
if [[ "$DIFF_FIRST" == true ]]; then
    print_info "Showing differences for $ENVIRONMENT environment..."
    cdk diff $CDK_CONTEXT
    
    # Ask for confirmation
    echo ""
    read -p "Do you want to proceed with deployment? (y/N): " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_warning "Deployment cancelled by user"
        exit 0
    fi
fi

# Synthesize CloudFormation template
print_info "Synthesizing CloudFormation template..."
cdk synth $CDK_CONTEXT
print_success "Template synthesized successfully"

# Exit if synth-only mode
if [[ "$SYNTH_ONLY" == true ]]; then
    print_success "Synthesis completed. Template available in cdk.out/"
    exit 0
fi

# Special handling for production environment
if [[ "$ENVIRONMENT" == "prod" ]]; then
    print_warning "You are about to deploy to PRODUCTION environment!"
    print_warning "This will affect live systems and real users."
    echo ""
    read -p "Are you absolutely sure you want to continue? Type 'DEPLOY' to confirm: " -r
    echo ""
    if [[ "$REPLY" != "DEPLOY" ]]; then
        print_warning "Production deployment cancelled"
        exit 0
    fi
fi

# Deploy the stack
print_info "Deploying to $ENVIRONMENT environment..."
cdk deploy $CDK_CONTEXT --require-approval never

print_success "Deployment to $ENVIRONMENT completed successfully!"

# Show stack outputs
print_info "Stack outputs:"
aws cloudformation describe-stacks \
    --stack-name "${ENVIRONMENT}-serverless-api-stack" \
    --query 'Stacks[0].Outputs[*].[OutputKey,OutputValue]' \
    --output table 2>/dev/null || print_warning "Could not retrieve stack outputs (AWS CLI may not be configured)"

print_success "Deployment script completed!"