"""
HTTP response builder utilities for API Gateway Lambda functions.

Provides consistent response formatting with proper HTTP status codes,
headers, and error handling for API Gateway integration.
"""

import json
from typing import Any, Dict, Optional


class ResponseBuilder:
    """
    Builder class for creating consistent API Gateway Lambda responses.
    
    Handles CORS headers, status codes, and response body formatting
    to ensure consistent API responses across all Lambda functions.
    """
    
    @staticmethod
    def success(data: Any = None, status_code: int = 200, headers: Dict[str, str] = None) -> Dict[str, Any]:
        """
        Create a successful response.
        
        Args:
            data: Response data to include in body
            status_code: HTTP status code (default: 200)
            headers: Additional headers to include
            
        Returns:
            API Gateway Lambda response dictionary
        """
        response_headers = ResponseBuilder._get_default_headers()
        if headers:
            response_headers.update(headers)
        
        body = {}
        if data is not None:
            if isinstance(data, dict):
                body = data
            else:
                body = {'data': data}
        
        return {
            'statusCode': status_code,
            'headers': response_headers,
            'body': json.dumps(body, default=str, ensure_ascii=False)
        }
    
    @staticmethod
    def error(message: str, status_code: int = 400, error_code: str = None, 
              details: Any = None, headers: Dict[str, str] = None) -> Dict[str, Any]:
        """
        Create an error response.
        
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
    def not_found(message: str = "Resource not found", resource_id: str = None) -> Dict[str, Any]:
        """
        Create a not found error response (404 Not Found).
        
        Args:
            message: Not found message
            resource_id: ID of the resource that was not found
            
        Returns:
            API Gateway Lambda response dictionary
        """
        details = {'resource_id': resource_id} if resource_id else None
        
        return ResponseBuilder.error(
            message=message,
            status_code=404,
            error_code='NOT_FOUND',
            details=details
        )
    
    @staticmethod
    def internal_error(message: str = "Internal server error", error_id: str = None) -> Dict[str, Any]:
        """
        Create an internal server error response (500 Internal Server Error).
        
        Args:
            message: Error message (should be generic for security)
            error_id: Unique error ID for tracking
            
        Returns:
            API Gateway Lambda response dictionary
        """
        details = {'error_id': error_id} if error_id else None
        
        return ResponseBuilder.error(
            message=message,
            status_code=500,
            error_code='INTERNAL_ERROR',
            details=details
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