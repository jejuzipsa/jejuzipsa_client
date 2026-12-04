export default function handler(req,res){res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.status(503).json({error:'AUTH_STORAGE_NOT_CONFIGURED'});}
