const { asyncHandler } = require('../middleware/errorHandler');
const { getOrCreateSessionId } = require('../utils/session');
const paystackService = require('../services/paystackService');

exports.getConfig = asyncHandler(async (_req, res) => {
  res.json(paystackService.getPaystackConfig());
});

exports.initializePaystack = asyncHandler(async (req, res) => {
  const sessionId = getOrCreateSessionId(req, res);
  const result = await paystackService.initializeTransaction(sessionId, req.body || {});
  res.status(201).json(result);
});

exports.verifyPaystack = asyncHandler(async (req, res) => {
  const sessionId = getOrCreateSessionId(req, res);
  const reference = req.query.reference || req.body?.reference;
  const result = await paystackService.verifyTransaction(reference, sessionId);
  res.json(result);
});

exports.paystackWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers['x-paystack-signature'];
  const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
  const result = await paystackService.handleWebhook(rawBody, signature);
  res.json(result);
});
