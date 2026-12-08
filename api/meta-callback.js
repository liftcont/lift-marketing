const { META_APP_ID, getBaseUrl, supabaseAdmin } = require('./_meta-helpers');

module.exports = async function handler(req, res) {
  const baseUrl = getBaseUrl(req);
  const redirectWithError = (msg) => {
    res.writeHead(302, { Location: `${baseUrl}/?meta_error=${encodeURIComponent(msg)}` });
    res.end();
  };

  try {
    if (req.query?.error) {
      return redirectWithError(req.query.error_description || req.query.error);
    }

    const code = req.query?.code;
    if (!code) {
      return redirectWithError('Código de autorização da Meta não recebido.');
    }

    const appSecret = process.env.META_APP_SECRET;
    if (!appSecret) {
      return redirectWithError('META_APP_SECRET não configurada na Vercel.');
    }

    const redirectUri = `${baseUrl}/api/meta-callback`;

    // 1. Exchange code for short-lived token
    const tokenUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
    tokenUrl.searchParams.set('client_id', META_APP_ID);
    tokenUrl.searchParams.set('client_secret', appSecret);
    tokenUrl.searchParams.set('redirect_uri', redirectUri);
    tokenUrl.searchParams.set('code', code);

    const tokenRes = await fetch(tokenUrl);
    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok || !tokenJson.access_token) {
      return redirectWithError(tokenJson?.error?.message || 'Falha ao obter token da Meta.');
    }

    // 2. Exchange for long-lived token
    const longUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
    longUrl.searchParams.set('grant_type', 'fb_exchange_token');
    longUrl.searchParams.set('client_id', META_APP_ID);
    longUrl.searchParams.set('client_secret', appSecret);
    longUrl.searchParams.set('fb_exchange_token', tokenJson.access_token);

    const longRes = await fetch(longUrl);
    const longJson = await longRes.json();
    const longToken = longJson.access_token || tokenJson.access_token;
    const expiresIn = Number(longJson.expires_in) || 5184000; // ~60 days
    const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();

    // 3. Find Facebook Pages with linked Instagram Business/Creator accounts
    const pagesUrl = new URL('https://graph.facebook.com/v21.0/me/accounts');
    pagesUrl.searchParams.set('fields', 'id,name,access_token,instagram_business_account{id,username,name}');
    pagesUrl.searchParams.set('access_token', longToken);

    const pagesRes = await fetch(pagesUrl);
    const pagesJson = await pagesRes.json();
    if (!pagesRes.ok) {
      return redirectWithError(pagesJson?.error?.message || 'Erro ao buscar páginas da Meta.');
    }

    const pages = Array.isArray(pagesJson.data) ? pagesJson.data : [];
    const igAccounts = pages.filter((p) => p.instagram_business_account?.id);

    if (!igAccounts.length) {
      return redirectWithError('Nenhuma conta profissional do Instagram vinculada a uma Página do Facebook foi encontrada.');
    }

    const rows = igAccounts.map((page) => {
      const ig = page.instagram_business_account;
      return {
        ig_user_id: ig.id,
        page_id: page.id,
        account_name: ig.username ? `@${ig.username}` : (ig.name || page.name || ig.id),
        access_token: page.access_token || longToken,
        token_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      };
    });

    await supabaseAdmin('meta_connections?on_conflict=ig_user_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify(rows),
    });

    res.writeHead(302, { Location: `${baseUrl}/?meta_connected=1` });
    res.end();
  } catch (err) {
    console.error('meta-callback error:', err);
    return redirectWithError(err.message || 'Erro interno ao conectar Meta.');
  }
};
