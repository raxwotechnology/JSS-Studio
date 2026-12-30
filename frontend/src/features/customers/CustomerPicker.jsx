import { useId, useState } from 'react';
import { X } from 'lucide-react';
import { isCompletePhone, toPhoneInput } from '../../utils/phone';

const inputClass =
    'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:border-primary-500 focus:ring-primary-200';

function Suggestions({ customers, onSelect }) {
    return (
        <div className="absolute top-full left-0 right-0 z-50 mt-1 max-h-64 overflow-y-auto bg-white border rounded-xl shadow-xl">
            {customers.map((c) => (
                <button
                    key={c._id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()} // keep the box focused until the click lands
                    onClick={() => onSelect(c)}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 border-b last:border-0"
                >
                    <p className="font-semibold text-gray-900">{c.primaryContact?.phone || c.primaryContact?.mobile || 'No phone number'}</p>
                    <p className="text-xs text-gray-500">{c.displayName} · {c.customerCode}</p>
                </button>
            ))}
        </div>
    );
}

function Status({ picker }) {
    const { customer, phone, checking, duplicate, allowNew } = picker;
    if (customer) {
        return <p className="text-xs text-green-700">Customer: <strong>{customer.displayName}</strong> {customer.customerCode && `(${customer.customerCode})`}</p>;
    }
    if (!isCompletePhone(phone)) return null;
    if (checking) return <p className="text-xs text-gray-500">Checking this number...</p>;
    if (duplicate) return <p className="text-xs text-amber-700">More than one customer has this number. Choose one from the list.</p>;
    return allowNew
        ? <p className="text-xs text-indigo-700">New number. The customer is saved automatically.</p>
        : <p className="text-xs text-red-600">No customer has this phone number.</p>;
}

/** Phone number first, name optional. picker comes from useCustomerPicker(). */
export default function CustomerPicker({ picker, required = true, autoFocus = false }) {
    const id = useId();
    const [focused, setFocused] = useState('');
    const { customer, phone, name, suggestions } = picker;

    const box = (field) => ({
        autoComplete: 'off',
        className: inputClass,
        onFocus: () => setFocused(field),
        onBlur: () => setFocused(''),
        onKeyDown: (e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault(); // Enter picks a customer, it must not save the form
            if (focused === field && suggestions[field].length) picker.select(suggestions[field][0]);
        },
    });

    return (
        <div className="space-y-1.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative">
                    <label htmlFor={`${id}-phone`} className="block text-sm font-medium text-gray-700 mb-1">
                        Customer Phone Number{required && <span className="text-red-500 ml-0.5">*</span>}
                    </label>
                    <input
                        {...box('phone')}
                        id={`${id}-phone`}
                        type="tel"
                        autoFocus={autoFocus}
                        placeholder="07XXXXXXXX"
                        value={phone}
                        onChange={(e) => { setFocused('phone'); picker.setPhone(toPhoneInput(e.target.value)); }}
                    />
                    {focused === 'phone' && suggestions.phone.length > 0 && (
                        <Suggestions customers={suggestions.phone} onSelect={picker.select} />
                    )}
                </div>
                <div className="relative">
                    <label htmlFor={`${id}-name`} className="block text-sm font-medium text-gray-700 mb-1">Customer Name (Optional)</label>
                    <input
                        {...box('name')}
                        id={`${id}-name`}
                        type="text"
                        placeholder="Type or search a name..."
                        readOnly={!!customer}
                        value={customer ? customer.displayName : name}
                        onChange={(e) => { setFocused('name'); picker.setName(e.target.value); }}
                    />
                    {(customer || name) && (
                        <button
                            type="button"
                            onClick={picker.clear}
                            aria-label="Clear customer"
                            className="absolute right-2.5 bottom-2.5 text-gray-400 hover:text-gray-600"
                        >
                            <X size={15} />
                        </button>
                    )}
                    {focused === 'name' && suggestions.name.length > 0 && (
                        <Suggestions customers={suggestions.name} onSelect={picker.select} />
                    )}
                </div>
            </div>
            <Status picker={picker} />
        </div>
    );
}
