const SUPABASE_URL = process.env.SUPABASE_URL || 'https://fumnwzxfniqegboctnlf.supabase.co';
const META_APP_ID = process.env.META_APP_ID || '1463829245901589';

function getBaseUrl(req) {
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'lift-marketing.vercel.app')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

function getServiceKey() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error('Variável SUPABASE_SERVICE_ROLE_KEY não configurada na Vercel.');
  }
  return key;
}

async function supabaseAdmin(path, options = {}) {
  const serviceKey = getServiceKey();
  const headers = {
    apikey: serviceKey,
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (serviceKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }

  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Supabase ${res.status}: ${text}`);
  }

  if (res.status === 204) return null;
  const ct = res.headers.get('content-type') || '';
  return ct.includes('application/json') ? res.json() : null;
}

function toLocalDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

module.exports = {
  META_APP_ID,
  getBaseUrl,
  supabaseAdmin,
  toLocalDateTime,
};
