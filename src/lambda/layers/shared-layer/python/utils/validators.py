"""
Input validation utilities for Lambda functions.

Provides common validation functions for API inputs, data types,
and business logic validation.
"""

import re
import uuid
from typing import Any, Dict, List, Optional


def validate_required_fields(data: Dict[str, Any], required_fields: List[str]) -> Optional[str]:
    """
    Validate that all required fields are present and not empty.
    
    Args:
        data: Dictionary to validate
        required_fields: List of required field names
        
    Returns:
        Error message if validation fails, None if successful
    """
    if not isinstance(data, dict):
        return "Input must be a dictionary"
    
    missing_fields = []
    empty_fields = []
    
    for field in required_fields:
        if field not in data:
            missing_fields.append(field)
        elif data[field] is None or (isinstance(data[field], str) and not data[field].strip()):
            empty_fields.append(field)
    
    if missing_fields:
        return f"Missing required fields: {', '.join(missing_fields)}"
    
    if empty_fields:
        return f"Empty required fields: {', '.join(empty_fields)}"
    
    return None


def validate_email(email: str) -> bool:
    """
    Validate email address format.
    
    Args:
        email: Email address to validate
        
    Returns:
        True if valid email format, False otherwise
    """
    if not email or not isinstance(email, str):
        return False
    
    # Basic email regex pattern
    pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
    return bool(re.match(pattern, email.strip()))


def validate_uuid(uuid_string: str) -> bool:
    """
    Validate UUID format.
    
    Args:
        uuid_string: UUID string to validate
        
    Returns:
        True if valid UUID format, False otherwise
    """
    if not uuid_string or not isinstance(uuid_string, str):
        return False
    
    try:
        uuid.UUID(uuid_string.strip())
        return True
    except (ValueError, AttributeError):
        return False


def validate_string_length(value: str, min_length: int = None, max_length: int = None) -> Optional[str]:
    """
    Validate string length constraints.
    
    Args:
        value: String to validate
        min_length: Minimum allowed length (optional)
        max_length: Maximum allowed length (optional)
        
    Returns:
        Error message if validation fails, None if successful
    """
    if not isinstance(value, str):
        return "Value must be a string"
    
    length = len(value)
    
    if min_length is not None and length < min_length:
        return f"String must be at least {min_length} characters long"
    
    if max_length is not None and length > max_length:
        return f"String must be no more than {max_length} characters long"
    
    return None


def validate_numeric_range(value: Any, min_value: float = None, max_value: float = None) -> Optional[str]:
    """
    Validate numeric value is within specified range.
    
    Args:
        value: Numeric value to validate
        min_value: Minimum allowed value (optional)
        max_value: Maximum allowed value (optional)
        
    Returns:
        Error message if validation fails, None if successful
    """
    try:
        numeric_value = float(value)
    except (ValueError, TypeError):
        return "Value must be numeric"
    
    if min_value is not None and numeric_value < min_value:
        return f"Value must be at least {min_value}"
    
    if max_value is not None and numeric_value > max_value:
        return f"Value must be no more than {max_value}"
    
    return None


def validate_choice(value: Any, choices: List[Any]) -> Optional[str]:
    """
    Validate that value is one of the allowed choices.
    
    Args:
        value: Value to validate
        choices: List of allowed values
        
    Returns:
        Error message if validation fails, None if successful
    """
    if value not in choices:
        return f"Value must be one of: {', '.join(str(c) for c in choices)}"
    
    return None