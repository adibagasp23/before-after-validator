import { buatInvoice } from './modules/invoice.js';

app.post('/api/invoice', async (req, res) => {
  const total = buatInvoice(req.body.total, req.body.persen);
  res.json({ total });
});
