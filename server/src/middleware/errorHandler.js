function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function errorHandler(err, req, res, _next) {
  const status = err.statusCode || (err.name === 'MulterError' ? 400 : 400);
  console.error('[error]', {
    method: req?.method,
    url: req?.originalUrl,
    status,
    code: err?.code,
    message: err?.message,
    stack: err?.stack
  });
  res.status(status).json({ error: err.message || 'Internal server error.' });
}

module.exports = { asyncHandler, errorHandler };
