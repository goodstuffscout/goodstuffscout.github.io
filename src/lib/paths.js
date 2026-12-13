import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..');

export const paths = {
  config: path.join(ROOT, 'data', 'config.json'),
  catalogue: path.join(ROOT, 'data', 'catalogue.json'),
  observations: path.join(ROOT, 'data', 'observations.json'),
  dataset: path.join(ROOT, 'data', 'dataset.json'),
  output: path.join(ROOT, 'output'),
};
