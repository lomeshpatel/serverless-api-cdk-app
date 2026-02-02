"""
Lambda function for handling read operations.
Handles GET requests for items and health checks.
"""

import json
import os
import logging
from typing import Dict, Any, Optional, List
from datetime import datetime

# Import from Lambda layer
from dal.dynamodb_client import DynamoDBClient
from dal.exceptions import ItemNotFoundError, DatabaseError
from utils.logger import get_logger
from utils.response_builder import ResponseBuilder
from utils.validators import validate_query_parameters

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
    Lambda handler for read operations.
    
    Handles:
    - GET /items - List items with pagination and filtering
    - GET /items/{itemId} - Get specific item by ID
    - GET /health - Health check endpoint
    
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
        query_parameters = event.get('queryStringParameters') or {}
        
        # Route the request based on path and method
        if path == '/health' and http_method == 'GET':
            return handle_health_check(event, context)
        elif path == '/items' and http_method == 'GET':
            return handle_list_items(query_parameters, context)
        elif path.startswith('/items/') and http_method == 'GET':
            item_id = path_parameters.get('itemId')
            if not item_id:
                return response_builder.bad_request(
                    "MISSING_PARAMETER",
                    "Item ID is required",
                    context.aws_request_id
                )
            return handle_get_item(item_id, context)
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


def handle_health_check(event: Dict[str, Any], context: Any) -> Dict[str, Any]:
    """
    Handle health check requests.
    
    Returns:
        Health status response
    """
    try:
        # Test DynamoDB connectivity
        dynamodb_client.health_check()
        
        health_data = {
            "status": "healthy",
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "version": "1.0.0",
            "environment": os.environ.get('ENVIRONMENT', 'unknown'),
            "service": "serverless-api-read"
        }
        
        logger.info("Health check successful")
        return response_builder.success(health_data)
        
    except Exception as e:
        logger.error(f"Health check failed: {str(e)}")
        return response_builder.internal_error(
            "HEALTH_CHECK_FAILED",
            "Service is unhealthy",
            context.aws_request_id
        )


def handle_list_items(query_parameters: Dict[str, str], context: Any) -> Dict[str, Any]:
    """
    Handle list items requests with pagination and filtering.
    
    Args:
        query_parameters: Query string parameters
        context: Lambda context
        
    Returns:
        List of items with pagination info
    """
    try:
        # Validate and extract query parameters
        validation_result = validate_query_parameters(query_parameters, {
            'limit': {'type': 'int', 'min': 1, 'max': 100, 'default': 20},
            'offset': {'type': 'int', 'min': 0, 'default': 0},
            'filter': {'type': 'str', 'max_length': 256, 'required': False}
        })
        
        if not validation_result['valid']:
            return response_builder.bad_request(
                "VALIDATION_ERROR",
                "Invalid query parameters",
                context.aws_request_id,
                validation_result['errors']
            )
        
        params = validation_result['data']
        
        # Query items from DynamoDB
        result = dynamodb_client.list_items(
            limit=params['limit'],
            offset=params['offset'],
            filter_expression=params.get('filter')
        )
        
        # Build response with pagination info
        response_data = {
            "items": result['items'],
            "pagination": {
                "limit": params['limit'],
                "offset": params['offset'],
                "total": result['total_count'],
                "hasMore": result['has_more']
            }
        }
        
        logger.info(f"Retrieved {len(result['items'])} items")
        return response_builder.success(response_data)
        
    except DatabaseError as e:
        logger.error(f"Database error listing items: {str(e)}")
        return response_builder.internal_error(
            "DATABASE_ERROR",
            "Failed to retrieve items",
            context.aws_request_id
        )
    except Exception as e:
        logger.error(f"Error listing items: {str(e)}", exc_info=True)
        return response_builder.internal_error(
            "INTERNAL_ERROR",
            "An unexpected error occurred",
            context.aws_request_id
        )


def handle_get_item(item_id: str, context: Any) -> Dict[str, Any]:
    """
    Handle get specific item requests.
    
    Args:
        item_id: Item identifier
        context: Lambda context
        
    Returns:
        Item data or not found error
    """
    try:
        # Validate item ID
        if not item_id or len(item_id) > 128:
            return response_builder.bad_request(
                "INVALID_ITEM_ID",
                "Item ID must be between 1 and 128 characters",
                context.aws_request_id
            )
        
        # Get item from DynamoDB
        item = dynamodb_client.get_item(item_id)
        
        logger.info(f"Retrieved item: {item_id}")
        return response_builder.success(item)
        
    except ItemNotFoundError:
        logger.info(f"Item not found: {item_id}")
        return response_builder.not_found(
            "ITEM_NOT_FOUND",
            f"Item with ID '{item_id}' not found",
            context.aws_request_id
        )
    except DatabaseError as e:
        logger.error(f"Database error getting item {item_id}: {str(e)}")
        return response_builder.internal_error(
            "DATABASE_ERROR",
            "Failed to retrieve item",
            context.aws_request_id
        )
    except Exception as e:
        logger.error(f"Error getting item {item_id}: {str(e)}", exc_info=True)
        return response_builder.internal_error(
            "INTERNAL_ERROR",
            "An unexpected error occurred",
            context.aws_request_id
        )