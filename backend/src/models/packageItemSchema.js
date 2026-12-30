import mongoose from 'mongoose';

// What was inside a package when it was sold. Quantities are for ONE package.
const packageItemSchema = new mongoose.Schema(
    {
        productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        productCode: String,
        productName: String,
        unitOfMeasure: String,
        quantity: { type: Number, required: true, min: 0.001 },
    },
    { _id: false }
);

export default packageItemSchema;
