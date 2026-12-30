import { useCallback, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { customersApi } from './customersApi';
import { customerHasPhone, isCompletePhone, PHONE_ERROR, phoneKey } from '../../utils/phone';

const samePhone = (customers, phone) => customers.filter((c) => customerHasPhone(c, phone));

/**
 * Finds a customer by phone number first, or by name. Show it with <CustomerPicker picker={...} />.
 *
 * allowNew: a new number may be used, and resolve() saves it as a new customer
 * status:   'active' (default), or '' to include inactive customers
 * onChange: runs when the user changes the customer, to reset anything that depends on it
 */
export function useCustomerPicker({ allowNew = false, status = 'active', enabled = true, onChange } = {}) {
    const queryClient = useQueryClient();
    const [selected, setSelected] = useState(null);
    const [phone, setPhoneValue] = useState('');
    const [name, setNameValue] = useState('');
    const [resolving, setResolving] = useState(false);
    const busy = useRef(false);

    const { data: listRes, isSuccess: listLoaded } = useQuery({
        queryKey: ['customers', status || 'all'],
        queryFn: () => customersApi.list({ status: status || undefined, limit: 500 }),
        enabled,
    });
    const customers = useMemo(() => listRes?.data || [], [listRes]);
    const complete = isCompletePhone(phone);

    const searchServer = (number) =>
        customersApi.list({ status: status || undefined, search: phoneKey(number), limit: 20 });

    // The list holds only the latest customers, so ask the server about a number that is not in it
    const localMatches = useMemo(
        () => (complete && !selected ? samePhone(customers, phone) : []),
        [complete, selected, customers, phone]
    );
    const { data: serverRes, isFetching: checking } = useQuery({
        queryKey: ['customers', 'by-phone', status, phoneKey(phone)],
        queryFn: () => searchServer(phone),
        enabled: enabled && listLoaded && complete && !selected && localMatches.length === 0,
    });
    const matches = localMatches.length || !complete || selected
        ? localMatches
        : samePhone(serverRes?.data || [], phone);

    const inList = selected && customers.find((c) => c._id === selected._id);
    const { data: fullRes } = useQuery({
        queryKey: ['customers', 'by-id', selected?._id],
        queryFn: () => customersApi.getById(selected._id),
        enabled: enabled && listLoaded && !!selected && !inList,
    });

    const customer = selected
        ? inList || fullRes?.data || selected
        : matches.length === 1 ? matches[0] : null;

    const suggestions = useMemo(() => {
        if (customer) return { phone: [], name: [] };
        const key = phoneKey(phone);
        const text = name.trim().toLowerCase();
        return {
            phone: matches.length > 1 ? matches : key.length < 3 ? [] : customers.filter((c) =>
                [c.primaryContact?.phone, c.primaryContact?.mobile].some((p) => phoneKey(p).includes(key))
            ).slice(0, 6),
            name: !text ? [] : customers.filter((c) =>
                c.displayName?.toLowerCase().includes(text) || c.customerCode?.toLowerCase().includes(text)
            ).slice(0, 6),
        };
    }, [customer, phone, name, matches, customers]);

    /** Fill in a customer without running onChange, such as when opening a saved order */
    const load = useCallback((c) => {
        setSelected(c);
        setNameValue('');
        // Keep a number typed for a customer who has none saved
        setPhoneValue((typed) => c.primaryContact?.phone || c.primaryContact?.mobile || typed);
    }, []);
    const select = (c) => { load(c); onChange?.(); };
    const clear = () => {
        setSelected(null);
        setPhoneValue('');
        setNameValue('');
        onChange?.();
    };
    const setPhone = (value) => {
        setPhoneValue(value);
        // A different number means a different customer
        if (selected && !selected.primaryContact?.phone && !selected.primaryContact?.mobile) return;
        setSelected(null);
        onChange?.();
    };

    /** The customer's id for saving. Saves a new customer first when allowNew is set. Throws a message to show. */
    const resolve = async ({ paymentTerms = { type: 'cod' } } = {}) => {
        if (customer) return customer._id;
        if (!complete) throw new Error(phone ? PHONE_ERROR : 'Enter the customer phone number');

        // A double click must not save the same new customer twice
        if (busy.current) throw new Error('Already saving, please wait');
        busy.current = true;
        setResolving(true);
        try {
            const found = matches.length ? matches : samePhone((await searchServer(phone)).data || [], phone);
            if (found.length > 1) {
                throw new Error('More than one customer has this number. Please choose one from the list.');
            }
            if (found.length === 1) return found[0]._id;
            if (!allowNew) throw new Error('No customer has this phone number');

            const displayName = name.trim() || `Customer (${phone})`;
            const created = await customersApi.create({
                displayName,
                primaryContact: { name: displayName, phone },
                customerType: 'individual',
                paymentTerms,
                creditLimit: 1000000,
                status: 'active',
            });
            queryClient.invalidateQueries({ queryKey: ['customers'] });
            return created.data._id;
        } finally {
            busy.current = false;
            setResolving(false);
        }
    };

    return {
        customer, phone, name, suggestions, allowNew, resolving,
        checking: checking && complete,
        duplicate: matches.length > 1,
        customerId: customer?._id || '',
        ready: !!customer || (allowNew && complete && matches.length === 0),
        setPhone, setName: setNameValue, select, load, clear, resolve,
    };
}
