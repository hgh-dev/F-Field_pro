import { openExternalLabelSettings } from '../record-labels.js';

export function openUserMapLabelSettings(item, { selectField, save, feature }) {
    openExternalLabelSettings({
        name: item.name,
        layers: [{ feature: { properties: { ...(feature?.properties || {}), label: item.label } } }],
        selectField,
        save
    });
}
