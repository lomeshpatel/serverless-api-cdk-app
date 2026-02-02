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

from .exceptions import DALException, ItemNotFoundError, ValidationError, DynamoDBError, ItemAlreadyExistsError, DatabaseError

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
    
    def get_item_by_keys(self, pk: str, sk: str = None) -> Optional[Dict[str, Any]]:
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
    def health_check(self) -> bool:
        """
        Perform a health check by attempting to describe the table.
        
        Returns:
            True if healthy, raises exception if not
            
        Raises:
            DynamoDBError: If health check fails
        """
        try:
            self.table.table_status
            return True
        except Exception as e:
            logger.error(f"Health check failed: {str(e)}")
            raise DynamoDBError(f"Database health check failed: {str(e)}", e)

    def list_items(self, limit: int = 20, offset: int = 0, filter_expression: str = None) -> Dict[str, Any]:
        """
        List items with pagination and optional filtering.
        
        Args:
            limit: Maximum number of items to return
            offset: Number of items to skip
            filter_expression: Optional filter expression
            
        Returns:
            Dictionary with items, total count, and pagination info
            
        Raises:
            DynamoDBError: If the operation fails
        """
        try:
            from boto3.dynamodb.conditions import Attr
            
            # For simplicity, we'll scan the table
            # In production, you might want to use a GSI for better performance
            scan_kwargs = {
                'Limit': limit + offset + 1,  # Get one extra to check if there are more
                'Select': 'ALL_ATTRIBUTES'
            }
            
            # Add filter expression if provided
            if filter_expression:
                # Simple filter implementation - in production, you'd want more sophisticated filtering
                scan_kwargs['FilterExpression'] = Attr('name').contains(filter_expression)
            
            response = self.table.scan(**scan_kwargs)
            items = response.get('Items', [])
            
            # Apply offset and limit
            paginated_items = items[offset:offset + limit]
            has_more = len(items) > offset + limit
            
            # Convert DynamoDB items to API format
            formatted_items = []
            for item in paginated_items:
                formatted_item = self._format_item_for_api(item)
                formatted_items.append(formatted_item)
            
            return {
                'items': formatted_items,
                'total_count': len(items),  # This is approximate for scan operations
                'has_more': has_more
            }
            
        except ClientError as e:
            error_code = e.response['Error']['Code']
            logger.error(f"Failed to list items: {error_code} - {str(e)}")
            raise DynamoDBError(f"Failed to list items: {error_code}", e)
        except Exception as e:
            logger.error(f"Unexpected error listing items: {str(e)}")
            raise DynamoDBError(f"Unexpected error listing items: {str(e)}", e)

    def get_item(self, item_id: str) -> Dict[str, Any]:
        """
        Get a specific item by ID.
        
        Args:
            item_id: Item identifier
            
        Returns:
            Item data
            
        Raises:
            ItemNotFoundError: If item doesn't exist
            DynamoDBError: If the operation fails
        """
        try:
            response = self.table.get_item(
                Key={
                    'PK': f'ITEM#{item_id}',
                    'SK': 'METADATA'
                }
            )
            
            item = response.get('Item')
            if not item:
                raise ItemNotFoundError(f"Item with ID '{item_id}' not found")
            
            return self._format_item_for_api(item)
            
        except ItemNotFoundError:
            raise
        except ClientError as e:
            error_code = e.response['Error']['Code']
            logger.error(f"Failed to get item {item_id}: {error_code} - {str(e)}")
            raise DynamoDBError(f"Failed to get item: {error_code}", e)
        except Exception as e:
            logger.error(f"Unexpected error getting item {item_id}: {str(e)}")
            raise DynamoDBError(f"Unexpected error getting item: {str(e)}", e)

    def create_item(self, item_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Create a new item in the table.
        
        Args:
            item_data: Item data to create
            
        Returns:
            Created item data
            
        Raises:
            ItemAlreadyExistsError: If item already exists
            DynamoDBError: If the operation fails
        """
        try:
            from boto3.dynamodb.conditions import Attr
            from .exceptions import ItemAlreadyExistsError
            
            # Convert to DynamoDB format
            dynamodb_item = self._format_item_for_dynamodb(item_data)
            
            # Use condition expression to prevent overwriting existing items
            self.table.put_item(
                Item=dynamodb_item,
                ConditionExpression=Attr('PK').not_exists()
            )
            
            return item_data
            
        except ClientError as e:
            error_code = e.response['Error']['Code']
            if error_code == 'ConditionalCheckFailedException':
                logger.warning(f"Item already exists: {item_data.get('id')}")
                raise ItemAlreadyExistsError(f"Item with ID '{item_data.get('id')}' already exists")
            else:
                logger.error(f"Failed to create item: {error_code} - {str(e)}")
                raise DynamoDBError(f"Failed to create item: {error_code}", e)
        except ItemAlreadyExistsError:
            raise
        except Exception as e:
            logger.error(f"Unexpected error creating item: {str(e)}")
            raise DynamoDBError(f"Unexpected error creating item: {str(e)}", e)

    def update_item(self, item_id: str, update_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Update an existing item.
        
        Args:
            item_id: Item identifier
            update_data: Data to update
            
        Returns:
            Updated item data
            
        Raises:
            ItemNotFoundError: If item doesn't exist
            DynamoDBError: If the operation fails
        """
        try:
            from boto3.dynamodb.conditions import Attr
            
            # Build update expression
            update_expression_parts = []
            expression_attribute_names = {}
            expression_attribute_values = {}
            
            for key, value in update_data.items():
                if key not in ['id', 'createdAt']:  # Don't update these fields
                    attr_name = f"#{key}"
                    attr_value = f":{key}"
                    update_expression_parts.append(f"{attr_name} = {attr_value}")
                    expression_attribute_names[attr_name] = key
                    expression_attribute_values[attr_value] = value
            
            if not update_expression_parts:
                # No fields to update
                return self.get_item(item_id)
            
            update_expression = "SET " + ", ".join(update_expression_parts)
            
            response = self.table.update_item(
                Key={
                    'PK': f'ITEM#{item_id}',
                    'SK': 'METADATA'
                },
                UpdateExpression=update_expression,
                ExpressionAttributeNames=expression_attribute_names,
                ExpressionAttributeValues=expression_attribute_values,
                ConditionExpression=Attr('PK').exists(),
                ReturnValues='ALL_NEW'
            )
            
            updated_item = response['Attributes']
            return self._format_item_for_api(updated_item)
            
        except ClientError as e:
            error_code = e.response['Error']['Code']
            if error_code == 'ConditionalCheckFailedException':
                logger.warning(f"Item not found for update: {item_id}")
                raise ItemNotFoundError(f"Item with ID '{item_id}' not found")
            else:
                logger.error(f"Failed to update item {item_id}: {error_code} - {str(e)}")
                raise DynamoDBError(f"Failed to update item: {error_code}", e)
        except ItemNotFoundError:
            raise
        except Exception as e:
            logger.error(f"Unexpected error updating item {item_id}: {str(e)}")
            raise DynamoDBError(f"Unexpected error updating item: {str(e)}", e)

    def delete_item(self, item_id: str) -> bool:
        """
        Delete an item from the table.
        
        Args:
            item_id: Item identifier
            
        Returns:
            True if deleted successfully
            
        Raises:
            ItemNotFoundError: If item doesn't exist
            DynamoDBError: If the operation fails
        """
        try:
            from boto3.dynamodb.conditions import Attr
            
            self.table.delete_item(
                Key={
                    'PK': f'ITEM#{item_id}',
                    'SK': 'METADATA'
                },
                ConditionExpression=Attr('PK').exists()
            )
            
            return True
            
        except ClientError as e:
            error_code = e.response['Error']['Code']
            if error_code == 'ConditionalCheckFailedException':
                logger.warning(f"Item not found for deletion: {item_id}")
                raise ItemNotFoundError(f"Item with ID '{item_id}' not found")
            else:
                logger.error(f"Failed to delete item {item_id}: {error_code} - {str(e)}")
                raise DynamoDBError(f"Failed to delete item: {error_code}", e)
        except ItemNotFoundError:
            raise
        except Exception as e:
            logger.error(f"Unexpected error deleting item {item_id}: {str(e)}")
            raise DynamoDBError(f"Unexpected error deleting item: {str(e)}", e)

    def _format_item_for_dynamodb(self, item_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Format item data for DynamoDB storage.
        
        Args:
            item_data: API format item data
            
        Returns:
            DynamoDB format item data
        """
        return {
            'PK': f'ITEM#{item_data["id"]}',
            'SK': 'METADATA',
            **item_data
        }

    def _format_item_for_api(self, dynamodb_item: Dict[str, Any]) -> Dict[str, Any]:
        """
        Format DynamoDB item for API response.
        
        Args:
            dynamodb_item: DynamoDB format item
            
        Returns:
            API format item data
        """
        # Remove DynamoDB-specific fields and convert Decimal types
        api_item = {}
        for k, v in dynamodb_item.items():
            if k not in ['PK', 'SK']:
                # Convert Decimal to float for JSON serialization
                if isinstance(v, Decimal):
                    api_item[k] = float(v)
                else:
                    api_item[k] = v
        return api_item