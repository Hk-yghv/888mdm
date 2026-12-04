import assert from 'node:assert/strict';
import test from 'node:test';
import { nextSequenceValue, releaseSequenceValue } from './sequence.js';

function createMemoryConnection() {
  const documents = new Map();
  return {
    collection() {
      return {
        async updateOne({ _id }, update) {
          const document = documents.get(_id) || { _id };
          if (update.$max) {
            document.value = Math.max(document.value || 0, update.$max.value);
          }
          if (update.$addToSet) {
            const values = document.reusableValues || [];
            if (!values.includes(update.$addToSet.reusableValues)) {
              values.push(update.$addToSet.reusableValues);
            }
            document.reusableValues = values;
          }
          documents.set(_id, document);
        },
        async findOneAndUpdate(filter, update, options) {
          const document = documents.get(filter._id);
          if (!document) return null;
          if (filter['reusableValues.0'] && !document.reusableValues?.length) return null;
          const previous = structuredClone(document);
          if (update.$pop) {
            document.reusableValues.shift();
          } else if (update.$inc) {
            document.value = (document.value || 0) + update.$inc.value;
          }
          documents.set(filter._id, document);
          return options.returnDocument === 'before' ? previous : structuredClone(document);
        },
      };
    },
  };
}

test('reuses released sequence values before allocating a new value', async () => {
  const connection = createMemoryConnection();
  assert.equal(await nextSequenceValue('contractNumber:subbrand', 42, connection), 43);
  await releaseSequenceValue('contractNumber:subbrand', 43, connection);

  assert.equal(await nextSequenceValue('contractNumber:subbrand', 42, connection), 43);
  assert.equal(await nextSequenceValue('contractNumber:subbrand', 43, connection), 44);
});

test('allocates a released sequence value to only one concurrent request', async () => {
  const connection = createMemoryConnection();
  await nextSequenceValue('contractNumber:subbrand', 42, connection);
  await releaseSequenceValue('contractNumber:subbrand', 43, connection);

  const allocated = await Promise.all([
    nextSequenceValue('contractNumber:subbrand', 42, connection),
    nextSequenceValue('contractNumber:subbrand', 42, connection),
  ]);
  assert.deepEqual(allocated.sort((left, right) => left - right), [43, 44]);
});

test('rejects invalid released sequence values', async () => {
  await assert.rejects(
    releaseSequenceValue('contractNumber:subbrand', 0, createMemoryConnection()),
    /Cannot release invalid sequence value/,
  );
});
