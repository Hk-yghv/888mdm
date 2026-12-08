import mongoose from 'mongoose';

export const settingsConnection = mongoose.createConnection();
export const appConnection = mongoose.createConnection();
export const dailyEntryConnection = mongoose.createConnection();
