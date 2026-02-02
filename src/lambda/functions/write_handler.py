"""
Lambda function for handling write operations.
Handles POST, PUT, and DELETE requests for items.
"""

import json
import os
import logging
from typing import Dict, Any, Optional
from datetime import datetime
import uuid

# Import from Lambda layer
from dal.dynamodb_client import DynamoDBClient
from dal.exceptions import ItemNotFoundError, ItemAlreadyExistsError, DatabaseError
from utils.logger import get_logger
from utils.response_builder import ResponseBuilder
from utils.validators import validate_request_body, validate_item_data

# Initialize logger
logger = get_logger(__name__)

# Initialize DynamoDB client
dynamodb_client = DynamoDBClient(
    table_name=os.environ.get('TABLE_NAME'),
    region=os.environ.get('AWS_REGION', 'us-east-1')
)

# Initialize response builder
response_builder = ResponseBuilder()


def handler(event: Dict[str, Any], context: Any) -> Dict[str, Any]:
    """
    Lambda handler for write operations.
    
    Handles:
    - POST /items - Create new item
    - PUT /items/{itemId} - Update existing item
    - DELETE /items/{itemId} - Delete item
    
    Args:
        event: API Gateway event
        context: Lambda context
        
    Returns:
        API Gateway response
    """
    try:
        # Log the incoming request
        logger.info(f"Processing request: {event.get('httpMethod')} {event.get('path')}")
        
        # Extract request information
        http_method = event.get('httpMethod', '')
        path = event.get('path', '')
        path_parameters = event.get('pathParameters') or {}
        body = event.get('body', '')
        
        # Route the request based on path and method
        if path == '/items' and http_method == 'POST':
            return handle_create_item(body, context)
        elif path.startswith('/items/') and http_method == 'PUT':
            item_id = path_parameters.get('itemId')
            if not item_id:
                return response_builder.bad_request(
                    "MISSING_PARAMETER",
                    "Item ID is required",
                    context.aws_request_id
                )
            return handle_update_item(item_id, body, context)
        elif path.startswith('/items/') and http_method == 'DELETE':
            item_id = path_parameters.get('itemId')
            if not item_id:
                return response_builder.bad_request(
                    "MISSING_PARAMETER",
                    "Item ID is required",
                    context.aws_request_id
                )
            return handle_delete_item(item_id, context)
        else:
            return response_builder.not_found(
                "ENDPOINT_NOT_FOUND",
                f"Endpoint {http_method} {path} not found",
                context.aws_request_id
            )
            
    except Exception as e:
        logger.error(f"Unexpected error processing request: {str(e)}", exc_info=True)
        return response_builder.internal_error(
            "INTERNAL_ERROR",
            "An unexpected error occurred",
            context.aws_request_id
        )


def handle_create_item(body: str, context: Any) -> Dict[str, Any]:
    """
    Handle create item requests.
    
    Args:
        body: Request body JSON string
        context: Lambda context
        
    Returns:
        Created item data
    """
    try:
        # Parse and validate request body
        try:
            request_data = json.loads(body) if body else {}
        except json.JSONDecodeError:
            return response_builder.bad_request(
                "INVALID_JSON",
                "Request body must be valid JSON",
                context.aws_request_id
            )
        
        # Validate required fields
        validation_result = validate_item_data(request_data, required_fields=['name'])
        if not validation_result['valid']:
            return response_builder.bad_request(
                "VALIDATION_ERROR",
                "Invalid request data",
                context.aws_request_id,
                validation_result['errors']
            )
        
        # Generate item ID and timestamps
        item_id = f"item-{uuid.uuid4().hex[:8]}"
        current_time = datetime.utcnow().isoformat() + "Z"
        
        # Build item data
        item_data = {
            "id": item_id,
            "name": request_data['name'],
            "description": request_data.get('description', ''),
            "category": request_data.get('category', ''),
            "status": "active",  # Default status for new items
            "metadata": request_data.get('metadata', {}),
            "createdAt": current_time,
            "updatedAt": current_time
        }
        
        # Create item in DynamoDB
        created_item = dynamodb_client.create_item(item_data)
        
        logger.info(f"Created item: {item_id}")
        return response_builder.created(created_item)
        
    except ItemAlreadyExistsError:
        logger.warning(f"Attempted to create duplicate item")
        return response_builder.conflict(
            "ITEM_ALREADY_EXISTS",
            "An item with this identifier already exists",
            context.aws_request_id
        )
    except DatabaseError as e:
        logger.error(f"Database error creating item: {str(e)}")
        return response_builder.internal_error(
            "DATABASE_ERROR",
            "Failed to create item",
            context.aws_request_id
        )
    except Exception as e:
        logger.error(f"Error creating item: {str(e)}", exc_info=True)
        return response_builder.internal_error(
            "INTERNAL_ERROR",
            "An unexpected error occurred",
            context.aws_request_id
        )


def handle_update_item(item_id: str, body: str, context: Any) -> Dict[str, Any]:
    """
    Handle update item requests.
    
    Args:
        item_id: Item identifier
        body: Request body JSON string
        context: Lambda context
        
    Returns:
        Updated item data
    """
    try:
        # Validate item ID
        if not item_id or len(item_id) > 128:
            return response_builder.bad_request(
                "INVALID_ITEM_ID",
                "Item ID must be between 1 and 128 characters",
                context.aws_request_id
            )
        
        # Parse and validate request body
        try:
            request_data = json.loads(body) if body else {}
        except json.JSONDecodeError:
            return response_builder.bad_request(
                "INVALID_JSON",
                "Request body must be valid JSON",
                context.aws_request_id
            )
        
        # Validate update data (no required fields for updates)
        validation_result = validate_item_data(request_data, required_fields=[])
        if not validation_result['valid']:
            return response_builder.bad_request(
                "VALIDATION_ERROR",
                "Invalid request data",
                context.aws_request_id,
                validation_result['errors']
            )
        
        # Add updated timestamp
        update_data = {
            **request_data,
            "updatedAt": datetime.utcnow().isoformat() + "Z"
        }
        
        # Update item in DynamoDB
        updated_item = dynamodb_client.update_item(item_id, update_data)
        
        logger.info(f"Updated item: {item_id}")
        return response_builder.success(updated_item)
        
    except ItemNotFoundError:
        logger.info(f"Item not found for update: {item_id}")
        return response_builder.not_found(
            "ITEM_NOT_FOUND",
            f"Item with ID '{item_id}' not found",
            context.aws_request_id
        )
    except DatabaseError as e:
        logger.error(f"Database error updating item {item_id}: {str(e)}")
        return response_builder.internal_error(
            "DATABASE_ERROR",
            "Failed to update item",
            context.aws_request_id
        )
    except Exception as e:
        logger.error(f"Error updating item {item_id}: {str(e)}", exc_info=True)
        return response_builder.internal_error(
            "INTERNAL_ERROR",
            "An unexpected error occurred",
            context.aws_request_id
        )


def handle_delete_item(item_id: str, context: Any) -> Dict[str, Any]:
    """
    Handle delete item requests.
    
    Args:
        item_id: Item identifier
        context: Lambda context
        
    Returns:
        No content response
    """
    try:
        # Validate item ID
        if not item_id or len(item_id) > 128:
            return response_builder.bad_request(
                "INVALID_ITEM_ID",
                "Item ID must be between 1 and 128 characters",
                context.aws_request_id
            )
        
        # Delete item from DynamoDB
        dynamodb_client.delete_item(item_id)
        
        logger.info(f"Deleted item: {item_id}")
        return response_builder.no_content()
        
    except ItemNotFoundError:
        logger.info(f"Item not found for deletion: {item_id}")
        return response_builder.not_found(
            "ITEM_NOT_FOUND",
            f"Item with ID '{item_id}' not found",
            context.aws_request_id
        )
    except DatabaseError as e:
        logger.error(f"Database error deleting item {item_id}: {str(e)}")
        return response_builder.internal_error(
            "DATABASE_ERROR",
            "Failed to delete item",
            context.aws_request_id
        )
    except Exception as e:
        logger.error(f"Error deleting item {item_id}: {str(e)}", exc_info=True)
        return response_builder.internal_error(
            "INTERNAL_ERROR",
            "An unexpected error occurred",
            context.aws_request_id
        )