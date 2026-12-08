const { supabaseAdmin, toLocalDateTime } = require('./_meta-helpers');

async function fetchMediaInsights(mediaId, accessToken) {
  const metricGroups = [
    'reach,views,likes,comments,shares,saved,total_interactions',
    'reach,saved,shares,total_interactions',
    'reach',
  ];

  for (const metrics of metricGroups) {
    const url = new URL(`https://graph.facebook.com/v21.0/${mediaId}/insights`);
    url.searchParams.set('metric', metrics);
    url.searchParams.set('access_token', accessToken);
    const res = await fetch(url);
    if (!res.ok) continue;
    const json = await res.json();
    const map = {};
    for (const item of json.data || []) {
      const val = item.values?.[0]?.value;
      if (typeof val === 'number') map[item.name] = val;
    }
    return map;
  }

  return {};
}

function buildTitleFromCaption(caption, mediaType) {
  const firstLine = String(caption || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean);
  if (firstLine) {
    return firstLine.length > 90 ? `${firstLine.slice(0, 87)}…` : firstLine;
  }
  return `Post Instagram (${mediaType || 'Mídia'})`;
}

async function getEnvConnections() {
  const token = process.env.META_ACCESS_TOKEN;
  if (!token) return [];

  if (process.env.META_IG_USER_ID) {
    return [
      {
        ig_user_id: process.env.META_IG_USER_ID,
        account_name: process.env.META_ACCOUNT_NAME || 'Instagram',
        access_token: token,
        updated_at: new Date().toISOString(),
      },
    ];
  }

  const pagesUrl = new URL('https://graph.facebook.com/v21.0/me/accounts');
  pagesUrl.searchParams.set('fields', 'id,name,access_token,instagram_business_account{id,username,name}');
  pagesUrl.searchParams.set('access_token', token);
  const pagesRes = await fetch(pagesUrl);
  if (pagesRes.ok) {
    const pagesJson = await pagesRes.json();
    const igAccounts = (Array.isArray(pagesJson.data) ? pagesJson.data : []).filter(
      (p) => p.instagram_business_account?.id
    );
    if (igAccounts.length > 0) {
      return igAccounts.map((page) => {
        const ig = page.instagram_business_account;
        return {
          ig_user_id: ig.id,
          account_name: ig.username ? `@${ig.username}` : (ig.name || page.name || ig.id),
          access_token: page.access_token || token,
          updated_at: new Date().toISOString(),
        };
      });
    }
  }

  return [];
}

async function getAllConnections() {
  const envConns = await getEnvConnections();
  let dbConns = [];
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const rows = await supabaseAdmin('meta_connections?select=*&order=updated_at.desc');
    if (Array.isArray(rows)) dbConns = rows;
  }

  const byId = new Map();
  for (const c of [...dbConns, ...envConns]) {
    if (c?.ig_user_id) byId.set(c.ig_user_id, c);
  }
  return Array.from(byId.values());
}

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const connections = await getAllConnections();
      return res.status(200).json({
        connected: connections.length > 0,
        accounts: connections.map((a) => ({
          ig_user_id: a.ig_user_id,
          account_name: a.account_name,
          updated_at: a.updated_at,
        })),
      });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Método não permitido.' });
    }

    const connections = await getAllConnections();
    if (!connections.length) {
      return res.status(400).json({
        error: 'Nenhuma conta da Meta configurada. Defina META_ACCESS_TOKEN na Vercel ou conecte uma conta.',
      });
    }

    const existingRows = await supabaseAdmin('posts?select=id,meta_media_id,category,tags,notes&meta_media_id=not.is.null');
    const existingByMediaId = new Map(
      (Array.isArray(existingRows) ? existingRows : []).map((r) => [r.meta_media_id, r])
    );

    const postsToUpsert = [];

    for (const conn of connections) {
      const mediaUrl = new URL(`https://graph.facebook.com/v21.0/${conn.ig_user_id}/media`);
      mediaUrl.searchParams.set(
        'fields',
        'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count'
      );
      mediaUrl.searchParams.set('limit', '25');
      mediaUrl.searchParams.set('access_token', conn.access_token);

      const mediaRes = await fetch(mediaUrl);
      const mediaJson = await mediaRes.json();
      if (!mediaRes.ok) {
        throw new Error(mediaJson?.error?.message || `Erro ao buscar mídias de ${conn.account_name}.`);
      }

      const items = Array.isArray(mediaJson.data) ? mediaJson.data : [];
      for (const item of items) {
        const insights = await fetchMediaInsights(item.id, conn.access_token);
        const existing = existingByMediaId.get(item.id);
        const likes = insights.likes ?? item.like_count ?? 0;
        const comments = insights.comments ?? item.comments_count ?? 0;
        const shares = insights.shares ?? 0;
        const saved = insights.saved ?? 0;
        const reach = insights.reach ?? insights.views ?? 0;
        const engagement = insights.total_interactions ?? (likes + comments + shares + saved);
        const publishedLocal = toLocalDateTime(item.timestamp);

        postsToUpsert.push({
          id: existing?.id || `meta_${item.id}`,
          title: buildTitleFromCaption(item.caption, item.media_type),
          platform: 'instagram',
          status: 'publicado',
          description: item.caption || '',
          scheduled_date: publishedLocal,
          published_date: publishedLocal,
          category: existing?.category || '',
          tags: Array.isArray(existing?.tags) ? existing.tags : [],
          link: item.permalink || '',
          notes: existing?.notes || '',
          metrics: {
            alcance: reach,
            engajamento: engagement,
            cliques: 0,
            curtidas: likes,
            comentarios: comments,
            compartilhamentos: shares,
          },
          meta_media_id: item.id,
          created_at: item.timestamp || new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }
    }

    if (postsToUpsert.length > 0) {
      await supabaseAdmin('posts?on_conflict=id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify(postsToUpsert),
      });
    }

    return res.status(200).json({
      ok: true,
      synced: postsToUpsert.length,
    });
  } catch (err) {
    console.error('meta-sync error:', err);
    return res.status(500).json({ error: err.message || 'Erro ao sincronizar métricas da Meta.' });
  }
};
