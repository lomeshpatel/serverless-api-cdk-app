"""
HTTP response builder utilities for API Gateway Lambda functions.

Provides consistent response formatting with proper HTTP status codes,
headers, and error handling for API Gateway integration.
"""

import json
from typing import Any, Dict, Optional, List


class ResponseBuilder:
    """
    Builder class for creating consistent API Gateway Lambda responses.
    
    Handles CORS headers, status codes, and response body formatting
    to ensure consistent API responses across all Lambda functions.
    """
    
    def __init__(self):
        """Initialize response builder with default headers."""
        self.default_headers = {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token,X-Requested-With',
            'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'
        }
    
    def success(self, data: Any = None, status_code: int = 200) -> Dict[str, Any]:
        """
        Create a successful response.
        
        Args:
            data: Response data to include in body
            status_code: HTTP status code (default: 200)
            
        Returns:
            API Gateway Lambda response dictionary
        """
        return {
            'statusCode': status_code,
            'headers': self.default_headers,
            'body': json.dumps(data, default=str, ensure_ascii=False) if data is not None else ''
        }
    
    def created(self, data: Any = None) -> Dict[str, Any]:
        """
        Create a 201 Created response.
        
        Args:
            data: Response data
            
        Returns:
            API Gateway response dictionary
        """
        return {
            'statusCode': 201,
            'headers': self.default_headers,
            'body': json.dumps(data, default=str, ensure_ascii=False) if data is not None else ''
        }

    def no_content(self) -> Dict[str, Any]:
        """
        Create a 204 No Content response.
        
        Returns:
            API Gateway response dictionary
        """
        return {
            'statusCode': 204,
            'headers': self.default_headers,
            'body': ''
        }
    
    def bad_request(self, error_code: str, message: str, request_id: str, details: List[Dict[str, str]] = None) -> Dict[str, Any]:
        """
        Create a 400 Bad Request response.
        
        Args:
            error_code: Application-specific error code
            message: Human-readable error message
            request_id: Request identifier for tracking
            details: Additional error details
            
        Returns:
            API Gateway response dictionary
        """
        error_response = {
            'error': {
                'code': error_code,
                'message': message,
                'requestId': request_id
            }
        }
        
        if details:
            error_response['error']['details'] = details
        
        return {
            'statusCode': 400,
            'headers': self.default_headers,
            'body': json.dumps(error_response, default=str, ensure_ascii=False)
        }

    def not_found(self, error_code: str, message: str, request_id: str) -> Dict[str, Any]:
        """
        Create a 404 Not Found response.
        
        Args:
            error_code: Application-specific error code
            message: Human-readable error message
            request_id: Request identifier for tracking
            
        Returns:
            API Gateway response dictionary
        """
        error_response = {
            'error': {
                'code': error_code,
                'message': message,
                'requestId': request_id
            }
        }
        
        return {
            'statusCode': 404,
            'headers': self.default_headers,
            'body': json.dumps(error_response, default=str, ensure_ascii=False)
        }

    def conflict(self, error_code: str, message: str, request_id: str) -> Dict[str, Any]:
        """
        Create a 409 Conflict response.
        
        Args:
            error_code: Application-specific error code
            message: Human-readable error message
            request_id: Request identifier for tracking
            
        Returns:
            API Gateway response dictionary
        """
        error_response = {
            'error': {
                'code': error_code,
                'message': message,
                'requestId': request_id
            }
        }
        
        return {
            'statusCode': 409,
            'headers': self.default_headers,
            'body': json.dumps(error_response, default=str, ensure_ascii=False)
        }
    
    def internal_error(self, error_code: str, message: str, request_id: str) -> Dict[str, Any]:
        """
        Create a 500 Internal Server Error response.
        
        Args:
            error_code: Application-specific error code
            message: Human-readable error message
            request_id: Request identifier for tracking
            
        Returns:
            API Gateway response dictionary
        """
        error_response = {
            'error': {
                'code': error_code,
                'message': message,
                'requestId': request_id
            }
        }
        
        return {
            'statusCode': 500,
            'headers': self.default_headers,
            'body': json.dumps(error_response, default=str, ensure_ascii=False)
        }

    # Legacy methods for backward compatibility
    @staticmethod
    def error(message: str, status_code: int = 400, error_code: str = None, 
              details: Any = None, headers: Dict[str, str] = None) -> Dict[str, Any]:
        """
        Create an error response (legacy method).
        
        Args:
            message: Error message
            status_code: HTTP status code (default: 400)
            error_code: Application-specific error code
            details: Additional error details
            headers: Additional headers to include
            
        Returns:
            API Gateway Lambda response dictionary
        """
        response_headers = ResponseBuilder._get_default_headers()
        if headers:
            response_headers.update(headers)
        
        error_body = {
            'error': {
                'message': message,
                'code': error_code or 'GENERIC_ERROR'
            }
        }
        
        if details is not None:
            error_body['error']['details'] = details
        
        return {
            'statusCode': status_code,
            'headers': response_headers,
            'body': json.dumps(error_body, default=str, ensure_ascii=False)
        }
    
    @staticmethod
    def validation_error(message: str, field: str = None, details: Any = None) -> Dict[str, Any]:
        """
        Create a validation error response (400 Bad Request).
        
        Args:
            message: Validation error message
            field: Field that failed validation
            details: Additional validation details
            
        Returns:
            API Gateway Lambda response dictionary
        """
        error_details = details or {}
        if field:
            error_details['field'] = field
        
        return ResponseBuilder.error(
            message=message,
            status_code=400,
            error_code='VALIDATION_ERROR',
            details=error_details if error_details else None
        )
    
    @staticmethod
    def _get_default_headers() -> Dict[str, str]:
        """
        Get default headers including CORS headers.
        
        Returns:
            Dictionary of default headers
        """
        return {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
            'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'
        }