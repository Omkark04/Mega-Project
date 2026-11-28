// Tenant-scoped query helper. companyId always comes from the authenticated user,
// never from the request body or params.
exports.scoped = (Model, req) => {
  const companyId = req.companyId;
  return {
    find: (f = {}, ...a) => Model.find({ ...f, companyId }, ...a),
    findOne: (f = {}, ...a) => Model.findOne({ ...f, companyId }, ...a),
    findById: (id, ...a) => Model.findOne({ _id: id, companyId }, ...a),
    countDocuments: (f = {}) => Model.countDocuments({ ...f, companyId }),
    create: (d) => Model.create({ ...d, companyId }),
    findOneAndUpdate: (f, u, o = { new: true }) => Model.findOneAndUpdate({ ...f, companyId }, u, o),
    updateMany: (f, u) => Model.updateMany({ ...f, companyId }, u),
    deleteOne: (f) => Model.deleteOne({ ...f, companyId }),
    aggregate: (pipeline = []) => Model.aggregate([{ $match: { companyId } }, ...pipeline]),
  };
};
