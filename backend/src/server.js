import './config/loadBackendEnv.js';
import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';
import { initializeApp } from 'firebase/app';
import { collection, getDocs, getFirestore } from 'firebase/firestore';
import authRouter from './routes/auth.js';
import securityMonitorRouter from './routes/securityMonitor.js';
import contractsRouter from './routes/contracts.js';
import customerContractDocumentsRouter from './routes/customerContractDocuments.js';
import customerPortalRouter from './routes/customerPortal.js';
import customerPortalTelegramRouter from './routes/customerPortalTelegram.js';
import partnerStaffRouter from './routes/partnerStaff.js';
import dailyEntriesRouter from './routes/dailyEntries.js';
import dailyReportsRouter from './routes/dailyReports.js';
import eventRecordsRouter from './routes/eventRecords.js';
import accountingTransactionsRouter from './routes/accountingTransactions.js';
import accountingItemsRouter from './routes/accountingItems.js';
import { createAccountingBusinessEntriesRouter } from './routes/accountingBusinessEntries.js';
import calendarEventsRouter from './routes/calendarEvents.js';
import locationsRouter from './routes/locations.js';
import printDocumentPresetsRouter from './routes/printDocumentPresets.js';
import calculateSchedulesRouter from './routes/calculateSchedules.js';
import brandsRouter from './routes/brands.js';
import subBrandsRouter from './routes/subBrands.js';
import rolesRouter from './routes/roles.js';
import namesRouter from './routes/names.js';
import productSettingsRouter from './routes/productSettings.js';
import mailConfigsRouter from './routes/mailConfigs.js';
import lostModesRouter from './routes/lostModes.js';
import teamMembersRouter from './routes/teamMembers.js';
import teamDayOffsRouter from './routes/teamDayOffs.js';
import teamOrganizationsRouter from './routes/teamOrganizations.js';
import accountsRouter from './routes/accounts.js';
import targetsRouter from './routes/targets.js';
import documentScanRouter, { requireApplicantScanPermission } from './routes/documentScan.js';
import { requireAccountAuth, requireSubBrandContext } from './middleware/accountAuth.js';
import { appConnection, dailyEntryConnection, settingsConnection } from './db/connections.js';
import { getMongoIdentity } from './db/mongoUri.js';
import { runScheduledTelegramAlerts } from './services/telegramAlerts.js';
import { archiveSentAlertDeliveries } from './services/botAlertArchive.js';
import { startCustomerPortalTelegramBot } from './services/customerPortalTelegramBot.js';
import {
  ensureProtectedAdministrator,
  getAdministratorReconcileInterval,
} from './services/superAdminBootstrap.js';
import { responseCache } from './middleware/responseCache.js';
import { apiScanMonitor } from './middleware/apiScanMonitor.js';
import { getMongoConnectionOptions, getMongooseAutoIndex } from './db/mongoOptions.js';
import { configureMongoDns } from './db/mongoDns.js';
import { startBackgroundJobs } from './services/backgroundJobs.js';
import { createAddressSync } from './services/addressSync.js';
import { getAllowedFrontendOrigins } from './utils/frontendOrigins.js';

const app = express();
const port = Number(process.env.PORT || 5000);
const allowedOrigins = new Set([
  ...getAllowedFrontendOrigins(),
  process.env.CUSTOMER_PORTAL_ORIGIN
    || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5174'),
].filter(Boolean));

app.set('trust proxy', 'loopback');
app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.has(origin));
  },
  credentials: true,
  exposedHeaders: ['Retry-After'],
}));
app.use('/api/product-settings', express.json({ limit: '8mb' }), requireAccountAuth, responseCache, productSettingsRouter);
app.use('/api/mail-configs', express.json({ limit: '1mb' }), requireAccountAuth, requireSubBrandContext, mailConfigsRouter);
app.use('/api/team-organizations', express.json({ limit: '8mb' }), requireAccountAuth, responseCache, teamOrganizationsRouter);
app.use('/api/accounts', express.json({ limit: '8mb' }), requireAccountAuth, responseCache, accountsRouter);
app.use('/api/scan', requireAccountAuth, requireApplicantScanPermission, express.json({ limit: '30mb' }), documentScanRouter);
app.use(express.json({ limit: '15mb' }));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRouter);
app.use('/api/security-monitor', requireAccountAuth, securityMonitorRouter);
app.use('/api/partner-staff', partnerStaffRouter);
app.use('/api/customer-portal/telegram', customerPortalTelegramRouter);
app.use('/api/contracts', requireAccountAuth, requireSubBrandContext, responseCache, contractsRouter);
app.use('/api/customer-contracts', requireAccountAuth, requireSubBrandContext, customerContractDocumentsRouter);
app.use('/api/customer-portal', customerPortalRouter);
app.use('/api/daily-entries', requireAccountAuth, requireSubBrandContext, dailyEntriesRouter);
app.use('/api/daily-reports', requireAccountAuth, requireSubBrandContext, dailyReportsRouter);
app.use('/api/event-records', requireAccountAuth, requireSubBrandContext, eventRecordsRouter);
app.use('/api/accounting/transactions', requireAccountAuth, requireSubBrandContext, accountingTransactionsRouter);
app.use('/api/accounting/items', requireAccountAuth, accountingItemsRouter);
app.use('/api/accounting/business-expense', requireAccountAuth, requireSubBrandContext, createAccountingBusinessEntriesRouter('expense'));
app.use('/api/accounting/business-income', requireAccountAuth, requireSubBrandContext, createAccountingBusinessEntriesRouter('income'));
app.use('/api/calendar-events', requireAccountAuth, calendarEventsRouter);
app.use('/api/locations', requireAccountAuth, responseCache, locationsRouter);
app.use('/api/print-document-presets', requireAccountAuth, responseCache, printDocumentPresetsRouter);
app.use('/api/calculate-schedules', requireAccountAuth, requireSubBrandContext, responseCache, calculateSchedulesRouter);
app.use('/api/brands', requireAccountAuth, responseCache, brandsRouter);
app.use('/api/subbrands', requireAccountAuth, responseCache, subBrandsRouter);
app.use('/api/roles', requireAccountAuth, responseCache, rolesRouter);
app.use('/api/names', requireAccountAuth, responseCache, namesRouter);
app.use('/api/lost-modes', requireAccountAuth, responseCache, lostModesRouter);
app.use('/api/team-members', requireAccountAuth, responseCache, teamMembersRouter);
app.use('/api/team-dayoffs', requireAccountAuth, responseCache, teamDayOffsRouter);
app.use('/api/targets', requireAccountAuth, targetsRouter);
app.use('/api', apiScanMonitor);

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(error.status || 500).json({
    message: error.status ? error.message : 'Internal server error',
  });
});

async function start() {
  const administratorReconcileIntervalMs = getAdministratorReconcileInterval();
  const mongoOptions = getMongoConnectionOptions();
  const mongooseOptions = {
    ...mongoOptions,
    autoIndex: getMongooseAutoIndex(),
  };

  configureMongoDns();

  const settingsMongoUri = process.env.MONGODB_URI;
  const appMongoUri = process.env.MONGODB_APP_URI;
  const addressMongoUri = process.env.MONGODB_ADDRESS_URI;
  const dailyEntryMongoUri = process.env.MONGODB_URI_DAILY_ENTRY;
  if (!settingsMongoUri) {
    throw new Error('MONGODB_URI must be configured in backend/.env');
  }
  if (!appMongoUri) {
    throw new Error('MONGODB_APP_URI must be configured in backend/.env');
  }
  if (!addressMongoUri) {
    throw new Error('MONGODB_ADDRESS_URI must be configured in backend/.env');
  }

  const databaseUris = [
    settingsMongoUri,
    appMongoUri,
    addressMongoUri,
    ...(dailyEntryMongoUri ? [dailyEntryMongoUri] : []),
  ];
  const databaseIdentities = databaseUris.map(getMongoIdentity);
  if (databaseIdentities.some((identity) => !identity)) {
    throw new Error('MongoDB URIs must be valid and include a database name');
  }
  if (new Set(databaseIdentities).size !== databaseIdentities.length) {
    throw new Error('Each configured MongoDB URI must point to a distinct database');
  }
  const appConnections = [
    settingsConnection.openUri(settingsMongoUri, mongooseOptions),
    appConnection.openUri(appMongoUri, mongooseOptions),
    ...(dailyEntryMongoUri
      ? [dailyEntryConnection.openUri(dailyEntryMongoUri, mongooseOptions)]
      : []),
  ];
  await Promise.all(appConnections);
  if (!dailyEntryMongoUri) {
    console.warn('MONGODB_URI_DAILY_ENTRY is not configured; Daily Entry record storage is unavailable');
  }
  await ensureProtectedAdministrator();
  const stopCustomerPortalTelegramBot = await startCustomerPortalTelegramBot();
  const addressConnection = await mongoose.createConnection(addressMongoUri, mongoOptions).asPromise();

  const firebaseApp = initializeApp({
    apiKey: 'AIzaSyB6Cx9FkMDqlLoXbW-WYE6dhTDgIUnodlw',
    authDomain: 'location-pp-e8e60.firebaseapp.com',
    projectId: 'location-pp-e8e60',
    storageBucket: 'location-pp-e8e60.firebasestorage.app',
    messagingSenderId: '1073499546338',
    appId: '1:1073499546338:web:d0f051edfdd96b253574bb',
    measurementId: 'G-3NFWTB6Q3M',
  }, 'address-sync');
  const firestore = getFirestore(firebaseApp);
  const addressSync = createAddressSync({
    addressConnection,
    readLocations: async () => {
      const snapshot = await getDocs(collection(firestore, 'locations'));
      return snapshot.docs.map((document) => ({ id: document.id, data: document.data() }));
    },
  });

  app.locals.addressConnection = addressConnection;
  app.locals.addressSync = addressSync;
  const agenda = await startBackgroundJobs({
    mongoDb: appConnection.db,
    reconcileAdministrator: ensureProtectedAdministrator,
    runTelegramAlerts: runScheduledTelegramAlerts,
    archiveBotAlerts: archiveSentAlertDeliveries,
    administratorReconcileMs: administratorReconcileIntervalMs,
  });
  app.locals.agenda = agenda;
  const httpServer = app.listen(port, () => {
    console.log(`Backend listening on http://localhost:${port}`);
  });
  let shutdownPromise;
  const shutdown = () => {
    if (shutdownPromise) return shutdownPromise;
    shutdownPromise = (async () => {
      const serverClosed = new Promise((resolve) => httpServer.close(resolve));
      httpServer.closeIdleConnections?.();
      await serverClosed;
      await stopCustomerPortalTelegramBot();
      await agenda.stop();
      const connectionsToClose = [
        addressConnection.close(),
        appConnection.close(),
        settingsConnection.close(),
      ];
      if (dailyEntryMongoUri) connectionsToClose.push(dailyEntryConnection.close());
      await Promise.all(connectionsToClose);
    })();
    return shutdownPromise;
  };
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      shutdown().catch((error) => {
        console.error(`Backend shutdown after ${signal} failed:`, error.message);
        process.exitCode = 1;
      });
    });
  }
}

start().catch((error) => {
  console.error('Backend startup failed:', error);
  process.exitCode = 1;
});
