// At most this many stories are "featured" at once; featuring a new one
// automatically un-features the oldest.
export const FEATURED_LIMIT = 5

const ms = (v) => {
  if (!v) return 0
  if (typeof v.toMillis === 'function') return v.toMillis()
  const t = new Date(v).getTime()
  return Number.isFinite(t) ? t : 0
}

// Keep only the newest FEATURED_LIMIT featured (published) articles; returns ids un-featured.
export async function enforceFeaturedLimit(db) {
  if (!db) return []
  const snap = await db.collection('news_articles').where('featured', '==', true).get()
  const live = snap.docs.filter((d) => {
    const x = d.data()
    return x.approvalStatus === 'approved' && x.active !== false
  })
  if (live.length <= FEATURED_LIMIT) return []
  const sorted = live.sort((a, b) => {
    const A = a.data(), B = b.data()
    return (ms(B.featuredAt) || ms(B.publishedAt) || ms(B.createdAt)) - (ms(A.featuredAt) || ms(A.publishedAt) || ms(A.createdAt))
  })
  const extra = sorted.slice(FEATURED_LIMIT)
  const batch = db.batch()
  extra.forEach((d) => batch.update(d.ref, { featured: false, unfeaturedAt: new Date().toISOString(), unfeaturedReason: 'featured-limit' }))
  await batch.commit()
  return extra.map((d) => d.id)
}
