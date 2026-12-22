// Validates request body against a Zod schema
export const validate = (schema) => (req, res, next) => {
    try {
        const parsed = schema.parse(req.body);
        req.body = parsed; // replace with parsed (and sanitized) data
        next();
    } catch (error) {
        const issues = error.issues || error.errors || [];
        const messages = issues.map(e => `${e.path.join('.')}: ${e.message}`).join(', ')
            || 'Validation failed';
        res.status(400).json({
            success: false,
            message: messages,
            errors: issues.map(e => ({
                path: e.path.join('.'),
                message: e.message,
                code: e.code
            }))
        });
    }
};