import type { Fountain } from '../types';
import dataset from '../data/fountains-catalunya.json';

// OSM snapshot from scripts/extract-fountains.cjs, bundled into the app code.
export const localCatalunyaFountains: Fountain[] = dataset.map(fountain => ({
    ...fountain,
    type: fountain.type === 'natural' ? 'natural' : 'urban',
    potable: fountain.potable === 'yes' || fountain.potable === 'no' ? fountain.potable : 'unknown',
    status: fountain.status === 'broken' ? 'maintenance' : 'working',
}));
