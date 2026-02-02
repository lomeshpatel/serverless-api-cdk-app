"""
Logging utilities for Lambda functions.

Provides consistent logging configuration across all Lambda functions
with structured logging and appropriate log levels.
"""

import json
import logging
import os
from typing import Any, Dict


def setup_logger(name: str = None, level: str = None) -> logging.Logger:
    """
    Set up a logger with consistent formatting for Lambda functions.
    
    Args:
        name: Logger name. If None, uses the calling module name
        level: Log level (DEBUG, INFO, WARNING, ERROR). If None, uses LOG_LEVEL env var
        
    Returns:
        Configured logger instance
    """
    logger_name = name or __name__
    log_level = level or os.environ.get('LOG_LEVEL', 'INFO').upper()
    
    logger = logging.getLogger(logger_name)
    
    # Avoid duplicate handlers if logger already configured
    if logger.handlers:
        return logger
    
    # Set log level
    logger.setLevel(getattr(logging, log_level, logging.INFO))
    
    # Create console handler with structured formatting
    handler = logging.StreamHandler()
    handler.setLevel(logger.level)
    
    # Use JSON formatter for structured logging in CloudWatch
    formatter = StructuredFormatter()
    handler.setFormatter(formatter)
    
    logger.addHandler(handler)
    
    # Prevent propagation to avoid duplicate logs
    logger.propagate = False
    
    return logger


def get_logger(name: str = None) -> logging.Logger:
    """
    Get a logger instance. Creates one if it doesn't exist.
    
    Args:
        name: Logger name. If None, uses the calling module name
        
    Returns:
        Logger instance
    """
    return setup_logger(name)


class StructuredFormatter(logging.Formatter):
    """
    Custom formatter that outputs structured JSON logs for CloudWatch.
    """
    
    def format(self, record: logging.LogRecord) -> str:
        """
        Format log record as structured JSON.
        
        Args:
            record: Log record to format
            
        Returns:
            JSON formatted log string
        """
        log_entry = {
            'timestamp': self.formatTime(record),
            'level': record.levelname,
            'logger': record.name,
            'message': record.getMessage(),
        }
        
        # Add function name and line number for debugging
        if record.funcName and record.funcName != '<module>':
            log_entry['function'] = record.funcName
            log_entry['line'] = record.lineno
        
        # Add exception info if present
        if record.exc_info:
            log_entry['exception'] = self.formatException(record.exc_info)
        
        # Add extra fields from the log record
        extra_fields = {
            key: value for key, value in record.__dict__.items()
            if key not in {
                'name', 'msg', 'args', 'levelname', 'levelno', 'pathname',
                'filename', 'module', 'lineno', 'funcName', 'created',
                'msecs', 'relativeCreated', 'thread', 'threadName',
                'processName', 'process', 'getMessage', 'exc_info', 'exc_text',
                'stack_info', 'message'
            }
        }
        
        if extra_fields:
            log_entry['extra'] = extra_fields
        
        try:
            return json.dumps(log_entry, default=str, ensure_ascii=False)
        except (TypeError, ValueError):
            # Fallback to simple string format if JSON serialization fails
            return f"{log_entry['timestamp']} {log_entry['level']} {log_entry['message']}"