const Product = require('../models/productModel');
const { errorHttp } = require('../middlewares/errorHandler');

function buildProductIdQuery(id) {
  const orQuery = [{ id }];
  if (/^[0-9a-fA-F]{24}$/.test(id)) {
    orQuery.push({ _id: id });
  }
  return { $or: orQuery };
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

exports.getAll = async (req, res) => {
  const { category, brand, stockStatus, minPrice, maxPrice, minRating, search, isFeatured, sort } = req.query;
  const filter = {};

  if (category && category !== 'Semua Kategori') {
    filter.category = category;
  }

  if (brand) {
    const brands = Array.isArray(brand) ? brand : brand.split(',').map((b) => b.trim()).filter(Boolean);
    if (brands.length > 0) filter.brand = { $in: brands };
  }

  if (stockStatus) {
    filter.stockStatus = stockStatus;
  }

  if (minPrice !== undefined && minPrice !== '' && !isNaN(Number(minPrice))) {
    filter.itemPrice = { ...filter.itemPrice, $gte: Number(minPrice) };
  }
  if (maxPrice !== undefined && maxPrice !== '' && !isNaN(Number(maxPrice))) {
    filter.itemPrice = { ...filter.itemPrice, $lte: Number(maxPrice) };
  }

  if (minRating !== undefined && minRating !== '' && !isNaN(Number(minRating))) {
    filter.rating = { $gte: Number(minRating) };
  }

  if (isFeatured !== undefined && isFeatured !== '') {
    filter.isFeatured = isFeatured === 'true';
  }

  if (search && String(search).trim()) {
    const safeSearch = escapeRegex(String(search).trim());
    const regex = new RegExp(safeSearch, 'i');
    filter.$or = [
      { productTitle: regex },
      { productDescription: regex },
      { brand: regex },
      { category: regex },
      { sku: regex },
      { tags: { $in: [regex] } },
    ];
  }

  let sortOption = { isFeatured: -1, createdAt: -1 };
  if (sort === 'price-asc') sortOption = { itemPrice: 1 };
  if (sort === 'price-desc') sortOption = { itemPrice: -1 };
  if (sort === 'rating') sortOption = { rating: -1 };
  if (sort === 'name') sortOption = { productTitle: 1 };

  const products = await Product.find(filter).sort(sortOption);
  res.json(products);
};

exports.getById = async (req, res) => {
  const { id } = req.params;
  const product = await Product.findOne(buildProductIdQuery(id));

  if (!product) throw errorHttp(404, 'Produk tidak ditemukan');
  res.json(product);
};

exports.create = async (req, res) => {
  const data = { ...req.body };
  delete data._id;

  if (!data.id && data.sku) {
    data.id = data.sku;
  }
  if (data.originalPrice === '' || data.originalPrice === null) {
    delete data.originalPrice;
  }
  if (req.user && req.user.id) {
    data.sellerId = req.user.id;
  }

  const product = await Product.create(data);
  res.status(201).json(product);
};

exports.update = async (req, res) => {
  const { id } = req.params;
  const updateData = { ...req.body };
  delete updateData._id;
  delete updateData.sellerId;

  const updateOps = { $set: updateData };
  if (updateData.originalPrice === null || updateData.originalPrice === '') {
    delete updateData.originalPrice;
    updateOps.$unset = { originalPrice: 1 };
  }

  const product = await Product.findOneAndUpdate(
    buildProductIdQuery(id),
    updateOps,
    { returnDocument: 'after', runValidators: true }
  );

  if (!product) throw errorHttp(404, 'Produk tidak ditemukan');
  res.json(product);
};

exports.remove = async (req, res) => {
  const { id } = req.params;
  const product = await Product.findOneAndDelete(buildProductIdQuery(id));

  if (!product) throw errorHttp(404, 'Produk tidak ditemukan');
  res.json({ message: 'Produk berhasil dihapus', id: product.id || product._id });
};
