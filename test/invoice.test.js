'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

test('invoice applies the HSN GST slab used by order pricing', function () {
  var items = [{
    id: 1,
    name: 'Rice',
    hsn: '1006',
    price: 100,
    qty: 2
  }];
  var ledgerFigures = pricing.computeTotals(items, '');
  var invoiceFigures = invoice.computeInvoiceFigures({ items: items });

  assert.equal(ledgerFigures.tax, 10);
  assert.equal(ledgerFigures.total, 210);
  assert.equal(invoiceFigures.rows[0].gstPercent, 5);
  assert.equal(invoiceFigures.tax, 10);
  assert.equal(invoiceFigures.cgst, 5);
  assert.equal(invoiceFigures.sgst, 5);
  assert.equal(invoiceFigures.total, 210);
});

test('invoice matches order coupon discount and GST calculations', function () {
  var items = [{
    id: 2,
    name: 'Coffee',
    hsn: '0902',
    price: 2000,
    qty: 1
  }];
  var ledgerFigures = pricing.computeTotals(items, 'SAVE10');
  var invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });

  assert.equal(ledgerFigures.discount, 150);
  assert.equal(ledgerFigures.tax, 333);
  assert.equal(ledgerFigures.total, 2183);
  assert.equal(invoiceFigures.discount, 150);
  assert.equal(invoiceFigures.tax, 333);
  assert.equal(invoiceFigures.cgst, 166.5);
  assert.equal(invoiceFigures.sgst, 166.5);
  assert.equal(invoiceFigures.total, 2183);
});

test('GST reconciliation matches stored order totals when invoice figures agree', function () {
  var items = [{
    id: 3,
    name: 'Rice',
    hsn: '1006',
    price: 100,
    qty: 2
  }];
  var ledgerFigures = pricing.computeTotals(items, '');
  var order = {
    id: 41,
    date: '2026-11-29',
    customer: 'In-memory customer',
    status: 'completed',
    items: items,
    coupon: '',
    subtotal: ledgerFigures.subtotal,
    discount: ledgerFigures.discount,
    tax: ledgerFigures.tax,
    total: ledgerFigures.total
  };
  var db = {
    orders: [order, {
      id: 42,
      status: 'cancelled',
      items: [],
      total: 0,
      tax: 0
    }]
  };
  var result = reports.getGstReconciliation(db);

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.equal(result.rows[0].ledgerTax, 10);
  assert.equal(result.rows[0].invoiceTax, 10);
  assert.equal(result.rows[0].ledgerTotal, 210);
  assert.equal(result.rows[0].invoiceTotal, 210);
  assert.equal(result.rows[0].matched, true);
});

test('rendered invoice shows the billed total without a reconciliation warning', function () {
  var items = [{
    id: 4,
    name: 'Rice',
    hsn: '1006',
    price: 100,
    qty: 2
  }];
  var ledgerFigures = pricing.computeTotals(items, '');
  var html = invoice.render({
    id: 43,
    date: '2026-11-29',
    customer: 'In-memory customer',
    items: items,
    subtotal: ledgerFigures.subtotal,
    discount: ledgerFigures.discount,
    tax: ledgerFigures.tax,
    total: ledgerFigures.total
  });

  assert.match(html, /Invoice Total<\/td><td class="r">₹210\.00/);
  assert.match(html, /CGST<\/td><td class="r">₹5\.00/);
  assert.match(html, /SGST<\/td><td class="r">₹5\.00/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});
