import Customer from '../models/Customer.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Matches text anywhere, ignoring case */
export const textMatch = (search) => ({ $regex: escapeRegex(String(search).trim()), $options: 'i' });

/** The digits to look for when the search is a phone number, however it is typed. Otherwise ''. */
const phoneDigits = (search) => {
    const text = String(search).trim();
    if (!/^[+\d\s().-]+$/.test(text)) return '';
    const digits = text.replace(/\D/g, '').replace(/^(?:0094|94(?=\d{9}$)|0)/, '');
    return digits.length >= 3 ? digits : '';
};

/** Finds 0771234567 in numbers saved as +94771234567, 077 123 4567 and so on */
export const phoneMatch = (search) => {
    const digits = phoneDigits(search);
    return digits ? { $regex: digits.split('').join('\\D*') } : textMatch(search);
};

/** Conditions for records that keep only the customer's id: matches the customer's phone or mobile */
export const customerPhoneConditions = async (search) => {
    if (!phoneDigits(search)) return [];
    const match = phoneMatch(search);
    const ids = await Customer.find({
        $or: [{ 'primaryContact.phone': match }, { 'primaryContact.mobile': match }],
    }).distinct('_id');
    return [{ customerId: { $in: ids } }];
};
