import { forwardRef, useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, X, Check } from 'lucide-react';

const Select = forwardRef(({
    label,
    error,
    required = false,
    options = [],
    placeholder = 'Select...',
    searchPlaceholder = 'Search...',
    searchable = true,
    clearable = false,
    className = '',
    selectClassName = 'text-sm py-2',
    value,
    defaultValue,
    onChange,
    onBlur,
    name,
    disabled = false,
    id,
    ...restProps
}, ref) => {
    const isControlled = value !== undefined;
    const [internalValue, setInternalValue] = useState(defaultValue ?? '');
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [menuStyle, setMenuStyle] = useState({});

    const containerRef = useRef(null);
    const triggerRef = useRef(null);
    const menuRef = useRef(null);
    const searchInputRef = useRef(null);
    const hiddenSelectRef = useRef(null);

    const setMergedRef = useCallback(
        (node) => {
            hiddenSelectRef.current = node;
            if (typeof ref === 'function') ref(node);
            else if (ref) ref.current = node;
        },
        [ref]
    );

    // Keep uncontrolled display synced with react-hook-form reset()/setValue()
    useEffect(() => {
        if (isControlled || !hiddenSelectRef.current) return;
        const sync = () => {
            const domVal = hiddenSelectRef.current?.value ?? '';
            setInternalValue((prev) => (prev === domVal ? prev : domVal));
        };
        sync();
        const form = hiddenSelectRef.current.closest('form');
        if (!form) return;
        const onReset = () => setTimeout(sync, 0);
        form.addEventListener('reset', onReset);
        return () => form.removeEventListener('reset', onReset);
    }, [isControlled, options]);

    // Sync uncontrolled value when dropdown opens or DOM value changed
    useEffect(() => {
        if (!isControlled && hiddenSelectRef.current) {
            const domVal = hiddenSelectRef.current.value ?? '';
            setInternalValue((prev) => (prev === domVal ? prev : domVal));
        }
    });

    const currentValue = isControlled ? (value ?? '') : internalValue;

    const selectedOption = useMemo(
        () => options.find((opt) => String(opt.value) === String(currentValue)),
        [options, currentValue]
    );

    const filteredOptions = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return options;
        return options.filter((opt) => String(opt.label ?? '').toLowerCase().includes(q));
    }, [options, query]);

    const updatePosition = useCallback(() => {
        const el = triggerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const viewportH = window.innerHeight;
        const estimatedH = Math.min(300, Math.max(150, (options.length + 1) * 40 + 64));
        const spaceBelow = viewportH - rect.bottom - 8;
        const spaceAbove = rect.top - 8;
        const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;

        setMenuStyle({
            position: 'fixed',
            left: Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 180) - 8)),
            width: Math.max(rect.width, 160),
            ...(openUp
                ? { bottom: viewportH - rect.top + 4, maxHeight: Math.min(estimatedH, spaceAbove) }
                : { top: rect.bottom + 4, maxHeight: Math.min(estimatedH, Math.max(140, spaceBelow)) }),
            zIndex: 9999,
        });
    }, [options.length]);

    useEffect(() => {
        if (!open) return;
        updatePosition();
        setQuery('');
        const t = setTimeout(() => searchInputRef.current?.focus(), 0);

        const handleOutside = (e) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(e.target) &&
                (!menuRef.current || !menuRef.current.contains(e.target))
            ) {
                setOpen(false);
                onBlur?.({ target: hiddenSelectRef.current || { name, value: currentValue }, type: 'blur' });
            }
        };
        const handleKey = (e) => {
            if (e.key === 'Escape') {
                setOpen(false);
                triggerRef.current?.focus();
            }
        };
        const handleReposition = () => updatePosition();

        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('keydown', handleKey);
        window.addEventListener('scroll', handleReposition, true);
        window.addEventListener('resize', handleReposition);
        return () => {
            clearTimeout(t);
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('keydown', handleKey);
            window.removeEventListener('scroll', handleReposition, true);
            window.removeEventListener('resize', handleReposition);
        };
    }, [open, updatePosition, onBlur, name, currentValue]);

    const emitChange = (nextVal) => {
        const strVal = nextVal === null || nextVal === undefined ? '' : String(nextVal);
        if (!isControlled) {
            setInternalValue(strVal);
        }
        const el = hiddenSelectRef.current;
        if (el) {
            const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
            if (setter) setter.call(el, strVal);
            else el.value = strVal;
            onChange?.({ target: el, currentTarget: el, type: 'change' });
        } else {
            const target = { name, value: strVal };
            onChange?.({ target, currentTarget: target, type: 'change' });
        }
        setOpen(false);
    };

    const showPlaceholderOption = placeholder !== null && placeholder !== false && placeholder !== '';

    return (
        <div className={`relative ${/\bw-/.test(className) ? '' : 'w-full'} ${className}`} ref={containerRef}>
            {label && (
                <label className="block text-sm font-medium text-gray-700 mb-1">
                    {label}
                    {required && <span className="text-red-500 ml-0.5">*</span>}
                </label>
            )}

            {/* Hidden native select preserves react-hook-form ref/validation/form submission */}
            <select
                ref={setMergedRef}
                id={id}
                name={name}
                value={isControlled ? (value ?? '') : undefined}
                defaultValue={!isControlled ? (defaultValue ?? '') : undefined}
                onChange={onChange}
                onBlur={onBlur}
                disabled={disabled}
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
                {...restProps}
            >
                <option value="">{showPlaceholderOption ? placeholder : ''}</option>
                {options.map((opt) => (
                    <option key={String(opt.value)} value={opt.value}>
                        {opt.label}
                    </option>
                ))}
            </select>

            {/* Visible searchable dropdown trigger */}
            <div className="relative">
                <button
                    ref={triggerRef}
                    type="button"
                    disabled={disabled}
                    onClick={() => !disabled && setOpen((v) => !v)}
                    className={`w-full flex items-center justify-between gap-2 pl-3 pr-2.5 text-left border rounded-lg bg-white transition focus:outline-none focus:ring-2 cursor-pointer disabled:bg-gray-100 disabled:text-gray-500 disabled:cursor-not-allowed ${selectClassName} ${
                        error
                            ? 'border-red-500 focus:ring-red-200'
                            : open
                            ? 'border-primary-500 ring-2 ring-primary-200'
                            : 'border-gray-300 hover:border-gray-400 focus:border-primary-500 focus:ring-primary-200'
                    }`}
                >
                    <span className={`truncate ${selectedOption ? 'text-gray-900' : 'text-gray-500'}`}>
                        {selectedOption ? selectedOption.label : placeholder}
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                        {clearable && selectedOption && !disabled && (
                            <span
                                role="button"
                                tabIndex={-1}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    emitChange('');
                                }}
                                className="p-0.5 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-700"
                                title="Clear"
                            >
                                <X size={13} />
                            </span>
                        )}
                        <ChevronDown
                            size={15}
                            className={`text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`}
                        />
                    </span>
                </button>
            </div>

            {open &&
                createPortal(
                    <div
                        ref={menuRef}
                        style={menuStyle}
                        className="flex flex-col bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden"
                    >
                        {searchable && (
                            <div className="p-2 border-b border-gray-100 bg-gray-50/80 shrink-0">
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
                        )}

                        <div className="overflow-y-auto py-1 flex-1">
                            {showPlaceholderOption && !query.trim() && (
                                <button
                                    type="button"
                                    onClick={() => emitChange('')}
                                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm text-left transition cursor-pointer ${
                                        currentValue === ''
                                            ? 'bg-primary-50 text-primary-700 font-semibold'
                                            : 'text-gray-500 hover:bg-gray-50'
                                    }`}
                                >
                                    <span className="truncate">{placeholder}</span>
                                    {currentValue === '' && <Check size={14} className="text-primary-600 shrink-0" />}
                                </button>
                            )}

                            {filteredOptions.length === 0 ? (
                                <p className="px-3 py-3 text-sm text-center text-gray-500">No matches found</p>
                            ) : (
                                filteredOptions.map((opt) => {
                                    const isSelected = String(opt.value) === String(currentValue);
                                    return (
                                        <button
                                            key={String(opt.value)}
                                            type="button"
                                            onClick={() => emitChange(opt.value)}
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
                    </div>,
                    document.body
                )}

            {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
        </div>
    );
});

Select.displayName = 'Select';
export default Select;
