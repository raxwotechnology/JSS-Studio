import { TrendingUp, TrendingDown } from 'lucide-react';
import Card from './Card';

export default function KpiCard({
    label, value, icon: Icon, iconColor = 'text-blue-600', iconBg = 'bg-blue-100/70',
    valueColor = '', trend = null, subtext = null, onClick = null, accentColor = 'bg-blue-500',
    cardClass = 'bg-blue-50 text-blue-700 border-blue-200',
}) {
    const hasTrend = trend !== null && trend !== undefined;
    const trendUp = hasTrend && trend >= 0;

    return (
        <div
            className={`border rounded-lg p-3.5 min-w-0 transition ${cardClass} ${onClick ? 'cursor-pointer hover:shadow-sm active:scale-[0.99]' : ''}`}
            onClick={onClick}
        >
            <div className="flex items-start justify-between gap-2.5 min-w-0">
                <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate">{label}</p>
                    <p className={`text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate ${valueColor}`} title={String(value)}>
                        {value}
                    </p>
                    {(hasTrend || subtext) && (
                        <div className="mt-0.5 flex items-center gap-2 min-w-0">
                            {hasTrend && (
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold flex items-center gap-0.5 ${trendUp ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                    {trendUp ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                                    {Math.abs(trend)}%
                                </span>
                            )}
                            {subtext && <p className="text-xs opacity-75 truncate">{subtext}</p>}
                        </div>
                    )}
                </div>
                {Icon && (
                    <div className={`${iconBg} ${iconColor} w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0`}>
                        <Icon size={18} />
                    </div>
                )}
            </div>
        </div>
    );
}