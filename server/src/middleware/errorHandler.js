function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function errorHandler(err, _req, res, _next) {
  console.error(err);
  const status = err.statusCode || (err.name === 'MulterError' ? 400 : 400);
  res.status(status).json({ error: err.message || 'Internal server error.' });
}

module.exports = { asyncHandler, errorHandler };
