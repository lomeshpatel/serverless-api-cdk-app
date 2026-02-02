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


def validate_query_parameters(
    params: Dict[str, str], 
    schema: Dict[str, Dict[str, Any]]
) -> Dict[str, Any]:
    """
    Validate query parameters against a schema.
    
    Args:
        params: Query parameters to validate
        schema: Validation schema with parameter definitions
        
    Returns:
        Validation result with parsed data or errors
    """
    result = {
        'valid': True,
        'data': {},
        'errors': []
    }
    
    for param_name, param_config in schema.items():
        param_value = params.get(param_name)
        
        # Handle required parameters
        if param_config.get('required', True) and param_value is None:
            if 'default' in param_config:
                result['data'][param_name] = param_config['default']
                continue
            else:
                result['valid'] = False
                result['errors'].append({
                    'field': param_name,
                    'message': f'{param_name} is required'
                })
                continue
        
        # Handle optional parameters with defaults
        if param_value is None:
            if 'default' in param_config:
                result['data'][param_name] = param_config['default']
            continue
        
        # Validate parameter type and constraints
        param_type = param_config.get('type', 'str')
        
        try:
            if param_type == 'int':
                parsed_value = int(param_value)
                
                # Check min/max constraints
                if 'min' in param_config and parsed_value < param_config['min']:
                    result['valid'] = False
                    result['errors'].append({
                        'field': param_name,
                        'message': f'{param_name} must be at least {param_config["min"]}'
                    })
                    continue
                
                if 'max' in param_config and parsed_value > param_config['max']:
                    result['valid'] = False
                    result['errors'].append({
                        'field': param_name,
                        'message': f'{param_name} must be at most {param_config["max"]}'
                    })
                    continue
                
                result['data'][param_name] = parsed_value
                
            elif param_type == 'str':
                # Check string length constraints
                if 'max_length' in param_config and len(param_value) > param_config['max_length']:
                    result['valid'] = False
                    result['errors'].append({
                        'field': param_name,
                        'message': f'{param_name} must be at most {param_config["max_length"]} characters'
                    })
                    continue
                
                if 'min_length' in param_config and len(param_value) < param_config['min_length']:
                    result['valid'] = False
                    result['errors'].append({
                        'field': param_name,
                        'message': f'{param_name} must be at least {param_config["min_length"]} characters'
                    })
                    continue
                
                # Check pattern constraints
                if 'pattern' in param_config and not re.match(param_config['pattern'], param_value):
                    result['valid'] = False
                    result['errors'].append({
                        'field': param_name,
                        'message': f'{param_name} format is invalid'
                    })
                    continue
                
                result['data'][param_name] = param_value
                
        except ValueError:
            result['valid'] = False
            result['errors'].append({
                'field': param_name,
                'message': f'{param_name} must be a valid {param_type}'
            })
    
    return result


def validate_request_body(body: Dict[str, Any], required_fields: List[str] = None) -> Dict[str, Any]:
    """
    Validate request body structure and required fields.
    
    Args:
        body: Request body data
        required_fields: List of required field names
        
    Returns:
        Validation result
    """
    result = {
        'valid': True,
        'errors': []
    }
    
    if required_fields:
        for field in required_fields:
            if field not in body or body[field] is None:
                result['valid'] = False
                result['errors'].append({
                    'field': field,
                    'message': f'{field} is required'
                })
            elif isinstance(body[field], str) and not body[field].strip():
                result['valid'] = False
                result['errors'].append({
                    'field': field,
                    'message': f'{field} cannot be empty'
                })
    
    return result


def validate_item_data(data: Dict[str, Any], required_fields: List[str] = None) -> Dict[str, Any]:
    """
    Validate item data according to the API schema.
    
    Args:
        data: Item data to validate
        required_fields: List of required field names
        
    Returns:
        Validation result
    """
    result = {
        'valid': True,
        'errors': []
    }
    
    # Check required fields
    if required_fields:
        for field in required_fields:
            if field not in data or data[field] is None:
                result['valid'] = False
                result['errors'].append({
                    'field': field,
                    'message': f'{field} is required'
                })
            elif isinstance(data[field], str) and not data[field].strip():
                result['valid'] = False
                result['errors'].append({
                    'field': field,
                    'message': f'{field} cannot be empty'
                })
    
    # Validate field constraints
    if 'name' in data and data['name'] is not None:
        if not isinstance(data['name'], str):
            result['valid'] = False
            result['errors'].append({
                'field': 'name',
                'message': 'name must be a string'
            })
        elif len(data['name']) > 256:
            result['valid'] = False
            result['errors'].append({
                'field': 'name',
                'message': 'name must be at most 256 characters'
            })
        elif len(data['name'].strip()) == 0:
            result['valid'] = False
            result['errors'].append({
                'field': 'name',
                'message': 'name cannot be empty'
            })
    
    if 'description' in data and data['description'] is not None:
        if not isinstance(data['description'], str):
            result['valid'] = False
            result['errors'].append({
                'field': 'description',
                'message': 'description must be a string'
            })
        elif len(data['description']) > 1024:
            result['valid'] = False
            result['errors'].append({
                'field': 'description',
                'message': 'description must be at most 1024 characters'
            })
    
    if 'category' in data and data['category'] is not None:
        if not isinstance(data['category'], str):
            result['valid'] = False
            result['errors'].append({
                'field': 'category',
                'message': 'category must be a string'
            })
        elif len(data['category']) > 128:
            result['valid'] = False
            result['errors'].append({
                'field': 'category',
                'message': 'category must be at most 128 characters'
            })
    
    if 'status' in data and data['status'] is not None:
        valid_statuses = ['active', 'inactive', 'pending']
        if data['status'] not in valid_statuses:
            result['valid'] = False
            result['errors'].append({
                'field': 'status',
                'message': f'status must be one of: {", ".join(valid_statuses)}'
            })
    
    if 'metadata' in data and data['metadata'] is not None:
        if not isinstance(data['metadata'], dict):
            result['valid'] = False
            result['errors'].append({
                'field': 'metadata',
                'message': 'metadata must be an object'
            })
        elif len(data['metadata']) > 20:
            result['valid'] = False
            result['errors'].append({
                'field': 'metadata',
                'message': 'metadata can have at most 20 properties'
            })
        else:
            # Validate metadata values are strings
            for key, value in data['metadata'].items():
                if not isinstance(value, str):
                    result['valid'] = False
                    result['errors'].append({
                        'field': f'metadata.{key}',
                        'message': 'metadata values must be strings'
                    })
    
    return result