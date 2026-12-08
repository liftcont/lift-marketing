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

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const connections = await supabaseAdmin('meta_connections?select=ig_user_id,account_name,updated_at&order=updated_at.desc');
      const accounts = Array.isArray(connections) ? connections : [];
      return res.status(200).json({
        connected: accounts.length > 0,
        accounts,
      });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Método não permitido.' });
    }

    const connections = await supabaseAdmin('meta_connections?select=*');
    if (!Array.isArray(connections) || !connections.length) {
      return res.status(400).json({ error: 'Nenhuma conta da Meta conectada ainda.' });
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
