const adminService = require('../services/adminService');

async function subscribe(req, res) {
  const result = await adminService.subscribeNewsletter(req.body?.email);
  res.status(201).json(result);
}

async function contact(req, res) {
  const result = await adminService.submitContactMessage(req.body || {});
  res.status(201).json(result);
}

module.exports = { subscribe, contact };
