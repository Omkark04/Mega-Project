const storage = require('../services/storage.service');

exports.serializeCompany = async (company) => {
  const o = company.toObject ? company.toObject() : company;
  return {
    _id: o._id,
    name: o.name,
    slug: o.slug,
    industry: o.industry,
    website: o.website,
    size: o.size,
    timezone: o.timezone,
    status: o.status,
    plan: o.plan,
    ownerId: o.ownerId,
    settings: o.settings,
    storage: o.storage,
    logo: o.logo && o.logo.key ? { key: o.logo.key, url: await storage.resolveFileUrl(o.logo.key).catch(() => null) } : null,
    createdAt: o.createdAt,
  };
};
