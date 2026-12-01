const platformService = require('../services/platformService');
const { isAdminRequest } = require('../middleware/auth');

// Vendors / Retail Partners
async function listVendors(req, res) {
  const includeAll = req.query.all === '1' && isAdminRequest(req);
  const vendors = await platformService.listVendors(includeAll);
  res.json({ vendors });
}

async function createVendor(req, res) {
  const vendor = await platformService.createVendor(req.body || {});
  res.status(201).json({ vendor });
}

async function updateVendor(req, res) {
  const vendor = await platformService.updateVendor(Number(req.params.id), req.body || {});
  if (!vendor) return res.status(404).json({ error: 'Vendor not found.' });
  res.json({ vendor });
}

// Virtual Vouchers
async function listVouchers(_req, res) {
  const vouchers = await platformService.listVouchers();
  res.json({ vouchers });
}

async function getVoucher(req, res) {
  const voucher = await platformService.getVoucherByCode(req.params.code);
  if (!voucher) return res.status(404).json({ error: 'Voucher code not found.' });
  res.json({ voucher });
}

async function createVoucher(req, res) {
  const voucher = await platformService.createVoucher(req.body || {});
  res.status(201).json({ voucher });
}

async function redeemVoucher(req, res) {
  const { code, store } = req.body || {};
  if (!code) return res.status(400).json({ error: 'Voucher code is required.' });
  const voucher = await platformService.redeemVoucher(code, store);
  res.json({ voucher });
}

// Corporate Gifting
async function listCorporate(_req, res) {
  const requests = await platformService.listCorporateRequests();
  res.json({ requests });
}

async function createCorporate(req, res) {
  const request = await platformService.createCorporateRequest(req.body || {});
  res.status(201).json({ request });
}

async function updateCorporate(req, res) {
  const result = await platformService.updateCorporateStatus(Number(req.params.id), String(req.body?.status || ''));
  res.json(result);
}

module.exports = {
  listVendors,
  createVendor,
  updateVendor,
  listVouchers,
  getVoucher,
  createVoucher,
  redeemVoucher,
  listCorporate,
  createCorporate,
  updateCorporate
};
