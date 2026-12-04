import { settingsConnection } from '../db/connections.js';

export async function nextSequenceValue(sequenceId, minimum = 0, connection = settingsConnection) {
  const sequences = connection.collection('sequences');
  await sequences.updateOne(
    { _id: sequenceId },
    { $max: { value: minimum } },
    { upsert: true },
  );
  const reusableResult = await sequences.findOneAndUpdate(
    { _id: sequenceId, 'reusableValues.0': { $exists: true } },
    { $pop: { reusableValues: -1 } },
    { returnDocument: 'before' },
  );
  const reusableDocument = reusableResult?.value && typeof reusableResult.value === 'object'
    ? reusableResult.value
    : reusableResult;
  const reusableValue = reusableDocument?.reusableValues?.[0];
  if (Number.isSafeInteger(reusableValue) && reusableValue > 0) return reusableValue;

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

export async function releaseSequenceValue(sequenceId, value, connection = settingsConnection) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`Cannot release invalid sequence value for ${sequenceId}`);
  }
  await connection.collection('sequences').updateOne(
    { _id: sequenceId },
    { $addToSet: { reusableValues: value } },
    { upsert: true },
  );
}
