const { META_APP_ID, getBaseUrl } = require('./_meta-helpers');

module.exports = async function handler(req, res) {
  const baseUrl = getBaseUrl(req);
  const redirectUri = `${baseUrl}/api/meta-callback`;
  const scopes = [
    'instagram_basic',
    'instagram_manage_insights',
    'pages_show_list',
    'pages_read_engagement',
  ].join(',');

  const authUrl = new URL('https://www.facebook.com/v21.0/dialog/oauth');
  authUrl.searchParams.set('client_id', META_APP_ID);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', scopes);
  authUrl.searchParams.set('response_type', 'code');

  res.writeHead(302, { Location: authUrl.toString() });
  res.end();
};
