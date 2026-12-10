// Print the generatedAt stamp and a SHA-256 of the features array
// alone, so two snapshots fetched at different times can be shown
// to carry identical data (generatedAt differs by construction).
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const file = process.argv[2] || 'qfao-snapshot.json';
const doc = JSON.parse(readFileSync(file, 'utf8'));
const featuresHash = createHash('sha256')
  .update(JSON.stringify(doc.features))
  .digest('hex');
console.log(`generatedAt ${doc.generatedAt}`);
console.log(`features ${doc.features.length} sha256 ${featuresHash}`);
