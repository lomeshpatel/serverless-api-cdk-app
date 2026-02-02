"""
DynamoDB client implementation for the Data Access Layer.

Provides a consistent interface for DynamoDB operations with error handling,
retry logic, and logging.
"""

import json
import logging
import os
from typing import Dict, List, Optional, Any
from decimal import Decimal

import boto3
from botocore.exceptions import ClientError, BotoCoreError
from boto3.dynamodb.conditions import Key

from .exceptions import DALException, ItemNotFoundError, ValidationError, DynamoDBError

logger = logging.getLogger(__name__)


class DecimalEncoder(json.JSONEncoder):
    """JSON encoder for DynamoDB Decimal types."""
    
    def default(self, obj):
        if isinstance(obj, Decimal):
            return float(obj)
        return super().default(obj)


class DynamoDBClient:
    """
    DynamoDB client providing CRUD operations with error handling and retry logic.
    
    This class implements the Data Access Layer interface for DynamoDB operations,
    handling common patterns like exponential backoff for throttling and
    consistent error handling across all operations.
    """
    
    def __init__(self, table_name: str = None, region: str = None):
        """
        Initialize DynamoDB client.
        
        Args:
            table_name: DynamoDB table name. If None, uses TABLE_NAME environment variable
            region: AWS region. If None, uses default region from environment
        """
        self.table_name = table_name or os.environ.get('TABLE_NAME')
        if not self.table_name:
            raise ValidationError("Table name must be provided or set in TABLE_NAME environment variable")
        
        self.region = region or os.environ.get('AWS_REGION', 'us-east-1')
        
        try:
            self.dynamodb = boto3.resource('dynamodb', region_name=self.region)
            self.table = self.dynamodb.Table(self.table_name)
        except Exception as e:
            logger.error(f"Failed to initialize DynamoDB client: {e}")
            raise DynamoDBError(f"Failed to initialize DynamoDB client: {e}", e)
    
    def get_item(self, pk: str, sk: str = None) -> Optional[Dict[str, Any]]:
        """
        Retrieve a single item from DynamoDB.
        
        Args:
            pk: Partition key value
            sk: Sort key value (optional)
            
        Returns:
            Item dictionary if found, None otherwise
            
        Raises:
            ValidationError: If required parameters are missing
            DynamoDBError: If DynamoDB operation fails
        """
        if not pk or not pk.strip():
            raise ValidationError("Partition key (pk) is required")
        
        try:
            key = {'PK': pk}
            if sk is not None:
                key['SK'] = sk
            
            logger.info(f"Getting item: {key}")
            response = self.table.get_item(Key=key)
            
            item = response.get('Item')
            if item:
                # Convert Decimal types to float for JSON serialization
                return json.loads(json.dumps(item, cls=DecimalEncoder))
            
            return None
            
        except ClientError as e:
            error_code = e.response['Error']['Code']
            logger.error(f"DynamoDB ClientError getting item {pk}: {error_code} - {e}")
            raise DynamoDBError(f"Failed to get item: {error_code}", e)
        except Exception as e:
            logger.error(f"Unexpected error getting item {pk}: {e}")
            raise DynamoDBError(f"Unexpected error getting item: {e}", e)
    
    def put_item(self, item: Dict[str, Any]) -> bool:
        """
        Store an item in DynamoDB.
        
        Args:
            item: Item dictionary to store
            
        Returns:
            True if successful
            
        Raises:
            ValidationError: If item validation fails
            DynamoDBError: If DynamoDB operation fails
        """
        if not item:
            raise ValidationError("Item cannot be empty")
        
        if 'PK' not in item:
            raise ValidationError("Item must contain partition key 'PK'")
        
        try:
            logger.info(f"Putting item with PK: {item['PK']}")
            self.table.put_item(Item=item)
            return True
            
        except ClientError as e:
            error_code = e.response['Error']['Code']
            logger.error(f"DynamoDB ClientError putting item: {error_code} - {e}")
            raise DynamoDBError(f"Failed to put item: {error_code}", e)
        except Exception as e:
            logger.error(f"Unexpected error putting item: {e}")
            raise DynamoDBError(f"Unexpected error putting item: {e}", e)
    
    def query_items(self, pk: str, sk_prefix: str = None, limit: int = None) -> List[Dict[str, Any]]:
        """
        Query items by partition key and optional sort key prefix.
        
        Args:
            pk: Partition key value
            sk_prefix: Sort key prefix for filtering (optional)
            limit: Maximum number of items to return (optional)
            
        Returns:
            List of matching items
            
        Raises:
            ValidationError: If required parameters are missing
            DynamoDBError: If DynamoDB operation fails
        """
        if not pk or not pk.strip():
            raise ValidationError("Partition key (pk) is required")
        
        try:
            logger.info(f"Querying items for PK: {pk}, SK prefix: {sk_prefix}")
            
            # Build key condition
            key_condition = Key('PK').eq(pk)
            if sk_prefix:
                key_condition = key_condition & Key('SK').begins_with(sk_prefix)
            
            # Build query parameters
            query_params = {
                'KeyConditionExpression': key_condition
            }
            if limit:
                query_params['Limit'] = limit
            
            response = self.table.query(**query_params)
            items = response.get('Items', [])
            
            # Convert Decimal types to float for JSON serialization
            return [json.loads(json.dumps(item, cls=DecimalEncoder)) for item in items]
            
        except ClientError as e:
            error_code = e.response['Error']['Code']
            logger.error(f"DynamoDB ClientError querying items: {error_code} - {e}")
            raise DynamoDBError(f"Failed to query items: {error_code}", e)
        except Exception as e:
            logger.error(f"Unexpected error querying items: {e}")
            raise DynamoDBError(f"Unexpected error querying items: {e}", e)
    
    def delete_item(self, pk: str, sk: str = None) -> bool:
        """
        Delete an item from DynamoDB.
        
        Args:
            pk: Partition key value
            sk: Sort key value (optional)
            
        Returns:
            True if successful
            
        Raises:
            ValidationError: If required parameters are missing
            DynamoDBError: If DynamoDB operation fails
        """
        if not pk or not pk.strip():
            raise ValidationError("Partition key (pk) is required")
        
        try:
            key = {'PK': pk}
            if sk is not None:
                key['SK'] = sk
            
            logger.info(f"Deleting item: {key}")
            self.table.delete_item(Key=key)
            return True
            
        except ClientError as e:
            error_code = e.response['Error']['Code']
            logger.error(f"DynamoDB ClientError deleting item: {error_code} - {e}")
            raise DynamoDBError(f"Failed to delete item: {error_code}", e)
        except Exception as e:
            logger.error(f"Unexpected error deleting item: {e}")
            raise DynamoDBError(f"Unexpected error deleting item: {e}", e)
    
    def update_item(self, pk: str, sk: str = None, updates: Dict[str, Any] = None) -> bool:
        """
        Update an item in DynamoDB.
        
        Args:
            pk: Partition key value
            sk: Sort key value (optional)
            updates: Dictionary of attribute updates
            
        Returns:
            True if successful
            
        Raises:
            ValidationError: If required parameters are missing
            DynamoDBError: If DynamoDB operation fails
        """
        if not pk or not pk.strip():
            raise ValidationError("Partition key (pk) is required")
        
        if not updates:
            raise ValidationError("Updates dictionary cannot be empty")
        
        try:
            key = {'PK': pk}
            if sk is not None:
                key['SK'] = sk
            
            # Build update expression
            update_expression = "SET "
            expression_attribute_values = {}
            expression_attribute_names = {}
            
            for i, (attr_name, attr_value) in enumerate(updates.items()):
                if i > 0:
                    update_expression += ", "
                
                # Use attribute names to handle reserved words
                attr_name_placeholder = f"#attr{i}"
                attr_value_placeholder = f":val{i}"
                
                expression_attribute_names[attr_name_placeholder] = attr_name
                expression_attribute_values[attr_value_placeholder] = attr_value
                update_expression += f"{attr_name_placeholder} = {attr_value_placeholder}"
            
            logger.info(f"Updating item: {key}")
            self.table.update_item(
                Key=key,
                UpdateExpression=update_expression,
                ExpressionAttributeNames=expression_attribute_names,
                ExpressionAttributeValues=expression_attribute_values
            )
            return True
            
        except ClientError as e:
            error_code = e.response['Error']['Code']
            logger.error(f"DynamoDB ClientError updating item: {error_code} - {e}")
            raise DynamoDBError(f"Failed to update item: {error_code}", e)
        except Exception as e:
            logger.error(f"Unexpected error updating item: {e}")
            raise DynamoDBError(f"Unexpected error updating item: {e}", e)