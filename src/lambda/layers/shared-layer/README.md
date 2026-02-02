# Shared Lambda Layer

This Lambda layer contains shared code and dependencies used across all Lambda functions in the serverless API application.

## Structure

```
shared-layer/
├── python/
│   ├── dal/                    # Data Access Layer
│   │   ├── __init__.py
│   │   ├── dynamodb_client.py  # DynamoDB operations
│   │   └── exceptions.py       # Custom exceptions
│   └── utils/                  # Common utilities
│       ├── __init__.py
│       ├── logger.py           # Structured logging
│       ├── response_builder.py # API Gateway responses
│       └── validators.py       # Input validation
├── requirements.txt            # Python dependencies
└── README.md                   # This file
```

## Data Access Layer (DAL)

The DAL provides a consistent interface for DynamoDB operations:

### DynamoDBClient

Main class for database operations:

```python
from dal import DynamoDBClient

# Initialize client (uses TABLE_NAME environment variable)
client = DynamoDBClient()

# Or specify table name explicitly
client = DynamoDBClient(table_name="my-table")

# CRUD operations
item = client.get_item(pk="USER#123", sk="PROFILE")
client.put_item({"PK": "USER#123", "SK": "PROFILE", "name": "John"})
items = client.query_items(pk="USER#123", sk_prefix="ORDER#")
client.delete_item(pk="USER#123", sk="PROFILE")
client.update_item(pk="USER#123", sk="PROFILE", updates={"name": "Jane"})
```

### Exception Handling

Custom exceptions for better error handling:

```python
from dal import DALException, ItemNotFoundError, ValidationError

try:
    item = client.get_item(pk="USER#123")
except ItemNotFoundError as e:
    # Handle item not found
    pass
except ValidationError as e:
    # Handle validation errors
    pass
except DALException as e:
    # Handle other DAL errors
    pass
```

## Utilities

### Logger

Structured logging for CloudWatch:

```python
from utils import setup_logger, get_logger

# Set up logger (usually in Lambda handler)
logger = setup_logger(__name__)

# Or get existing logger
logger = get_logger(__name__)

# Log with structured format
logger.info("Processing request", extra={"user_id": "123", "action": "create"})
```

### Response Builder

Consistent API Gateway responses:

```python
from utils import ResponseBuilder

# Success response
return ResponseBuilder.success({"id": "123", "name": "John"})

# Error responses
return ResponseBuilder.error("Invalid input", status_code=400)
return ResponseBuilder.validation_error("Name is required", field="name")
return ResponseBuilder.not_found("User not found", resource_id="123")
return ResponseBuilder.internal_error("Something went wrong")
```

### Validators

Input validation utilities:

```python
from utils import validate_required_fields, validate_email, validate_uuid

# Validate required fields
error = validate_required_fields(data, ["name", "email"])
if error:
    return ResponseBuilder.validation_error(error)

# Validate email format
if not validate_email(email):
    return ResponseBuilder.validation_error("Invalid email format")

# Validate UUID format
if not validate_uuid(user_id):
    return ResponseBuilder.validation_error("Invalid user ID format")
```

## Environment Variables

The layer expects these environment variables:

- `TABLE_NAME`: DynamoDB table name (required for DAL)
- `LOG_LEVEL`: Logging level (DEBUG, INFO, WARNING, ERROR) - defaults to INFO
- `AWS_REGION`: AWS region - defaults to us-east-1

## Usage in Lambda Functions

To use this layer in Lambda functions:

1. Add the layer to your Lambda function configuration
2. Import the modules you need:

```python
import json
from dal import DynamoDBClient
from utils import setup_logger, ResponseBuilder

# Set up logging
logger = setup_logger(__name__)

# Initialize DAL
db_client = DynamoDBClient()

def lambda_handler(event, context):
    try:
        logger.info("Processing request", extra={"event": event})
        
        # Your business logic here
        result = db_client.get_item(pk="USER#123")
        
        return ResponseBuilder.success(result)
        
    except Exception as e:
        logger.error("Request failed", extra={"error": str(e)})
        return ResponseBuilder.internal_error("Request processing failed")
```

## Dependencies

The layer includes these Python packages:
- `boto3`: AWS SDK for Python
- `botocore`: Core functionality for boto3
- `python-dateutil`: Date/time utilities

## Building and Deployment

This layer is deployed as part of the CDK stack. The CDK construct will:
1. Package the Python code and dependencies
2. Create the Lambda layer
3. Make it available to Lambda functions in the stack