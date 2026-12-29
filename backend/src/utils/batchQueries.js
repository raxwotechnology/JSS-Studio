import User from '../models/User.js';

// Atlas free clusters allow about 100 operations per second and pause for a second when that is
// exceeded. Pages that need many small totals should send them together, not one by one.
const QUERIES_PER_CALL = 12; // keeps each pipeline well under the free tier's 50-stage limit

/** Describe an aggregation; resolves to its result array. */
export const agg = (model, pipeline) => ({ model, pipeline, read: (rows) => rows });

/** Describe a count; resolves to a number. Values in `filter` must already have the right types. */
export const count = (model, filter) => ({
    model,
    pipeline: [{ $match: filter }, { $count: 'n' }],
    read: (rows) => rows[0]?.n || 0,
});

/**
 * Run many read-only queries in a few database calls. Results are in the same order as `queries`.
 * Each call starts from the signed-in user's own document (always exactly one) and attaches
 * every query's result to it through an independent $lookup.
 */
export const runBatched = async (userId, queries) => {
    const calls = [];
    for (let i = 0; i < queries.length; i += QUERIES_PER_CALL) {
        calls.push(queries.slice(i, i + QUERIES_PER_CALL));
    }

    const results = await Promise.all(calls.map(async (group) => {
        const [doc] = await User.aggregate([
            { $match: { _id: userId } },
            { $project: { _id: 1 } },
            ...group.map((q, i) => ({
                $lookup: { from: q.model.collection.name, pipeline: q.pipeline, as: `q${i}` },
            })),
        ]);
        if (!doc) throw new Error('Batched query failed: user not found');
        return group.map((q, i) => q.read(doc[`q${i}`]));
    }));

    return results.flat();
};
