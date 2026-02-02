"""
Data Access Layer (DAL) for DynamoDB operations.

This module provides a consistent interface for database operations
across all Lambda functions in the serverless API application.
"""

from .dynamodb_client import DynamoDBClient
from .exceptions import DALException, ItemNotFoundError, ValidationError

__all__ = [
    'DynamoDBClient',
    'DALException',
    'ItemNotFoundError', 
    'ValidationError'
]