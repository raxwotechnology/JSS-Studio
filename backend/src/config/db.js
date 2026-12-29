import crypto from 'crypto';
import mongoose from 'mongoose';

// By default Mongoose re-creates every collection and index (170+ operations) each time the server
// starts. On Vercel that is every cold start, enough on its own to hit the Atlas free tier limit
// of 100 operations per second. There, do it only when the index definitions have changed.
const ensureIndexesOnce = async () => {
    const models = Object.values(mongoose.models);
    const definitions = models
        .map((m) => [m.collection.name, m.schema.indexes()])
        .sort(([a], [b]) => a.localeCompare(b));
    const hash = crypto.createHash('sha1').update(JSON.stringify(definitions)).digest('hex');

    const meta = mongoose.connection.db.collection('schemameta');
    const saved = await meta.findOne({ _id: 'indexes' });
    if (saved?.hash === hash) return;

    const failed = [];
    for (const model of models) {
        try {
            await model.createIndexes();
        } catch (error) {
            failed.push(model.modelName);
            console.error(`✗ Index error (${model.modelName}): ${error.message}`);
        }
    }
    await meta.updateOne({ _id: 'indexes' }, { $set: { hash, failed, updatedAt: new Date() } }, { upsert: true });
};

let cached = globalThis.__mongooseCache;
if (!cached) {
    cached = globalThis.__mongooseCache = { conn: null, promise: null };
}

const connectDB = async () => {
    if (cached.conn) {
        return cached.conn;
    }

    if (!cached.promise) {
        const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/jss_studio';
        cached.promise = mongoose.connect(mongoUri, {
            // The dashboard fires ~50 queries at once. Reuse a few connections rather than
            // opening (and TLS-handshaking) one per query on every serverless cold start.
            maxPoolSize: 10,
            ...(process.env.VERCEL ? { autoIndex: false, autoCreate: false } : {}),
        }).then(async (conn) => {
            if (process.env.VERCEL) await ensureIndexesOnce();
            console.log(`✓ MongoDB Connected: ${conn.connection.host}`);
            return conn;
        });
    }

    try {
        cached.conn = await cached.promise;
        return cached.conn;
    } catch (error) {
        cached.promise = null;
        console.error(`✗ MongoDB Connection Error: ${error.message}`);
        if (!process.env.VERCEL) {
            process.exit(1);
        }
        throw error;
    }
};

export default connectDB;
