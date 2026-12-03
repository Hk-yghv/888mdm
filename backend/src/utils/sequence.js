import { settingsConnection } from '../db/connections.js';

export async function nextSequenceValue(sequenceId, minimum = 0, connection = settingsConnection) {
  const sequences = connection.collection('sequences');
  await sequences.updateOne(
    { _id: sequenceId },
    { $max: { value: minimum } },
    { upsert: true },
  );
  const result = await sequences.findOneAndUpdate(
    { _id: sequenceId },
    { $inc: { value: 1 } },
    { returnDocument: 'after' },
  );
  const document = result?.value && typeof result.value === 'object' ? result.value : result;
  if (!Number.isSafeInteger(document?.value) || document.value < 1) {
    throw new Error(`Could not allocate sequence ${sequenceId}`);
  }
  return document.value;
}
