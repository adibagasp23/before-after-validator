import { buatInvoice } from '../modules/invoice.js';
import { hitungOngkir } from '../modules/ongkir.js';

app.post('/api/invoice', async (req, res) => {
  const total = buatInvoice(req.body.total, req.body.persen, req.body.kodePromo);
  res.json({ total });
});

app.post('/api/ongkir', async (req, res) => {
  const ongkir = hitungOngkir(req.body.berat, req.body.express);
  res.json({ ongkir });
});
