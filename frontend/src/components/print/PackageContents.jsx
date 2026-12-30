import { packageParts } from '../../features/products/packages';

/** The products inside a sold package, listed under its name on bills. */
export default function PackageContents({ item }) {
    if (!item.packageItems?.length) return null;
    return (
        <div style={{ fontSize: '11px', color: '#555', lineHeight: 1.4, paddingLeft: '8px' }}>
            {packageParts(item).map((part, idx) => (
                <div key={idx}>- {part.quantity} × {part.name}</div>
            ))}
        </div>
    );
}
