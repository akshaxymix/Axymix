const errorHandler = (err, req, res, next) => {
  console.error('Error:', err);

  // Default error
  let error = {
    message: err.message || 'Internal Server Error',
    status: err.status || 500
  };

  // JWT Errors
  if (err.name === 'JsonWebTokenError') {
    error = {
      message: 'Invalid token',
      status: 401
    };
  } else if (err.name === 'TokenExpiredError') {
    error = {
      message: 'Token expired',
      status: 401
    };
  }

  // Database Errors
  if (err.code === '23505') { // Unique constraint violation
    error = {
      message: 'Resource already exists',
      status: 409
    };
  } else if (err.code === '23503') { // Foreign key constraint violation
    error = {
      message: 'Referenced resource does not exist',
      status: 400
    };
  } else if (err.code === '23502') { // Not null constraint violation
    error = {
      message: 'Required field is missing',
      status: 400
    };
  }

  // Validation Errors
  if (err.name === 'ValidationError') {
    error = {
      message: 'Validation failed',
      status: 400,
      details: err.details
    };
  }

  // Development vs Production
  const response = {
    error: error.message,
    status: error.status
  };

  if (process.env.NODE_ENV === 'development') {
    response.stack = err.stack;
    response.details = error.details;
  }

  res.status(error.status).json(response);
};

module.exports = { errorHandler };
