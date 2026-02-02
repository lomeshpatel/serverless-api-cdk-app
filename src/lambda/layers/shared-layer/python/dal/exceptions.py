"""
Custom exceptions for the Data Access Layer.
"""


class DALException(Exception):
    """Base exception for all DAL operations."""
    
    def __init__(self, message: str, error_code: str = None):
        super().__init__(message)
        self.message = message
        self.error_code = error_code


class ItemNotFoundError(DALException):
    """Raised when a requested item is not found in DynamoDB."""
    
    def __init__(self, pk: str, sk: str = None):
        if sk:
            message = f"Item not found: PK={pk}, SK={sk}"
        else:
            message = f"Item not found: PK={pk}"
        super().__init__(message, "ITEM_NOT_FOUND")
        self.pk = pk
        self.sk = sk


class ValidationError(DALException):
    """Raised when input validation fails."""
    
    def __init__(self, message: str, field: str = None):
        super().__init__(message, "VALIDATION_ERROR")
        self.field = field


class DynamoDBError(DALException):
    """Raised when DynamoDB operations fail."""
    
    def __init__(self, message: str, original_error: Exception = None):
        super().__init__(message, "DYNAMODB_ERROR")
        self.original_error = original_error


class ItemAlreadyExistsError(DALException):
    """Raised when attempting to create an item that already exists."""
    
    def __init__(self, message: str):
        super().__init__(message, "ITEM_ALREADY_EXISTS")


class DatabaseError(DALException):
    """Raised when a database operation fails."""
    
    def __init__(self, message: str, original_error: Exception = None):
        super().__init__(message, "DATABASE_ERROR")
        self.original_error = original_error