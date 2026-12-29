/**
 * Reduces a phone number to comparable digits, so 077 123 4567, 94771234567
 * and +94 77-123-4567 all count as the same number.
 */
export const phoneKey = (phone) =>
    String(phone || '').replace(/\D/g, '').replace(/^(?:0094|94(?=\d{9}$)|0)/, '');

export const PHONE_ERROR = 'Phone number must be 10 digits, like 0771234567';

/**
 * Cleans what is typed or pasted into a phone box: digits only, 10 at most.
 * A pasted +94771234567 becomes 0771234567.
 */
export const toPhoneInput = (value) =>
    String(value || '').replace(/\D/g, '').replace(/^(?:0094|94)(?=\d{9}$)/, '0').slice(0, 10);

export const isCompletePhone = (phone) => /^0\d{9}$/.test(toPhoneInput(phone));

export const customerHasPhone = (customer, phone) => {
    const key = phoneKey(phone);
    const { phone: main, mobile } = customer.primaryContact || {};
    return !!key && (phoneKey(main) === key || phoneKey(mobile) === key);
};
