import {
    LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
    CartesianGrid, Legend,
} from 'recharts';

// Kept separate from DashboardPage so the KPI cards do not wait for the chart library
export default function RevenueExpensesChart({ data, formatValue }) {
    return (
        <ResponsiveContainer width="100%" height={260}>
            <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v) => formatValue(v)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue"
                    stroke="#0F2744"
                    strokeWidth={2.5}
                    dot={{ fill: '#0F2744', r: 4 }}
                />
                <Line
                    type="monotone"
                    dataKey="expenses"
                    name="Expenses"
                    stroke="#EA6A12"
                    strokeWidth={2.5}
                    dot={{ fill: '#EA6A12', r: 4 }}
                />
            </LineChart>
        </ResponsiveContainer>
    );
}
