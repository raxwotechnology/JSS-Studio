import { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Search, X, Check } from 'lucide-react';

export default function SearchableSelect({
    label,
    required = false,
    error,
    options = [],
    value = '',
    onChange,
    placeholder = 'Select...',
    searchPlaceholder = 'Search...',
    clearable = true,
    disabled = false,
    className = '',
}) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const containerRef = useRef(null);
    const searchInputRef = useRef(null);

    const selected = useMemo(
        () => options.find((opt) => String(opt.value) === String(value)),
        [options, value]
    );

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return options;
        return options.filter((opt) => String(opt.label || '').toLowerCase().includes(q));
    }, [options, query]);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        const handleKey = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKey);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKey);
        };
    }, []);

    useEffect(() => {
        if (open) {
            setQuery('');
            setTimeout(() => searchInputRef.current?.focus(), 0);
        }
    }, [open]);

    const handleSelect = (val) => {
        onChange?.(val);
        setOpen(false);
    };

    return (
        <div className={`w-full ${className}`} ref={containerRef}>
            {label && (
                <label className="block text-sm font-medium text-gray-700 mb-1">
                    {label}
                    {required && <span className="text-red-500 ml-0.5">*</span>}
                </label>
            )}

            <div className="relative">
                <button
                    type="button"
                    disabled={disabled}
                    onClick={() => !disabled && setOpen((v) => !v)}
                    className={`w-full flex items-center justify-between gap-2 pl-3 pr-2.5 py-2 text-sm text-left border rounded-lg bg-white transition focus:outline-none focus:ring-2 cursor-pointer disabled:bg-gray-100 disabled:cursor-not-allowed ${
                        error
                            ? 'border-red-500 focus:ring-red-200'
                            : open
                            ? 'border-primary-500 ring-2 ring-primary-200'
                            : 'border-gray-300 hover:border-gray-400 focus:border-primary-500 focus:ring-primary-200'
                    }`}
                >
                    <span className={`truncate ${selected ? 'text-gray-900 font-medium' : 'text-gray-500'}`}>
                        {selected ? selected.label : placeholder}
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                        {clearable && selected && !disabled && (
                            <span
                                role="button"
                                tabIndex={-1}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onChange?.('');
                                }}
                                className="p-0.5 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-700"
                                title="Clear"
                            >
                                <X size={14} />
                            </span>
                        )}
                        <ChevronDown
                            size={16}
                            className={`text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`}
                        />
                    </span>
                </button>

                {open && (
                    <div className="absolute z-40 w-full mt-1.5 bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden">
                        <div className="p-2 border-b border-gray-100 bg-gray-50/70">
                            <div className="relative">
                                <Search
                                    size={14}
                                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400"
                                />
                                <input
                                    ref={searchInputRef}
                                    type="text"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    placeholder={searchPlaceholder}
                                    className="w-full pl-8 pr-7 py-1.5 text-sm bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                />
                                {query && (
                                    <button
                                        type="button"
                                        onClick={() => setQuery('')}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                    >
                                        <X size={13} />
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="max-h-52 overflow-y-auto py-1">
                            {filtered.length === 0 ? (
                                <p className="px-3 py-3 text-sm text-center text-gray-500">No matches found</p>
                            ) : (
                                filtered.map((opt) => {
                                    const isSelected = String(opt.value) === String(value);
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => handleSelect(opt.value)}
                                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm text-left transition cursor-pointer ${
                                                isSelected
                                                    ? 'bg-primary-50 text-primary-700 font-semibold'
                                                    : 'text-gray-700 hover:bg-gray-50'
                                            }`}
                                        >
                                            <span className="truncate">{opt.label}</span>
                                            {isSelected && <Check size={14} className="text-primary-600 shrink-0" />}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>
                )}
            </div>

            {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
        </div>
    );
}
