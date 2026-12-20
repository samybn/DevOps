import express from 'express';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(express.json());

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});


app.get(['/', '/health'], (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'soutenances-backend',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});


app.use((req, res) => {
  res.status(404).json({ error: 'Not Found' });
});

// err middleware
app.use((err, req, res, next) => {
  console.error('backend Erreur:', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

app.listen(PORT, () => {
  console.log(`backend sur http://localhost:${PORT}`);
});