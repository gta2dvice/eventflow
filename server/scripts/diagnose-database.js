import { Resolver } from 'node:dns/promises';
import { existsSync } from 'node:fs';
import mongoose from 'mongoose';
import { databaseConnectionOptions, databaseModels } from '../src/config/database.js';
import { loadMongoUri, serverEnvPath, mongoUriSource } from '../src/config/env.js';
import { formatMongoError } from '../src/utils/mongoDiagnostics.js';

async function checkSrv(host) {
  const resolver = new Resolver({ timeout: 2500, tries: 2 });
  const [srv, txt] = await Promise.allSettled([
    resolver.resolveSrv('_mongodb._tcp.' + host),
    resolver.resolveTxt(host),
  ]);
  if (srv.status === 'rejected') {
    throw Object.assign(srv.reason, { syscall: 'querySrv' });
  }
  console.log(`DNS SRV lookup passed (${srv.value.length} records).`);
  if (txt.status === 'rejected' && !['ENODATA', 'ENOTFOUND'].includes(txt.reason.code)) {
    throw Object.assign(txt.reason, { syscall: 'queryTxt' });
  }
  console.log(txt.status === 'fulfilled' ? 'DNS TXT lookup passed.' : 'No optional DNS TXT record was found.');
}

async function diagnose() {
  let client;
  let stage = 'Environment and URI parsing';
  try {
    console.log(`server/.env: ${existsSync(serverEnvPath) ? 'found' : 'missing'}`);
    console.log(`MONGODB_URI source: ${mongoUriSource}`);
    client = new mongoose.mongo.MongoClient(loadMongoUri(), databaseConnectionOptions);
    const { srvHost, serverSelectionTimeoutMS, connectTimeoutMS } = client.options;
    console.log(`MongoDB driver accepted the ${srvHost ? 'SRV' : 'standard'} URI format.`);
    console.log(`Timeouts: server selection ${serverSelectionTimeoutMS} ms, individual TCP connection ${connectTimeoutMS} ms.`);

    if (srvHost) {
      stage = 'DNS SRV/TXT resolution';
      await checkSrv(srvHost);
    }

    stage = 'Driver connection (network, TLS and authentication)';
    await client.connect();
    console.log('Driver connection passed.');
    const db = client.db();

    stage = 'Database ping';
    await db.command({ ping: 1 });
    console.log('Database ping passed.');

    for (const model of databaseModels) {
      stage = `Read permission for ${model.modelName}`;
      await db.collection(model.collection.name).findOne({}, { projection: { _id: 1 }, maxTimeMS: 5000 });
    }
    console.log('Read access passed for all EventFlow collections.');
    console.log('For collection and index initialization, run npm run dev:server.');
  } catch (error) {
    console.error(`Failed at: ${stage}`);
    for (const detail of formatMongoError(error)) console.error(detail);
    process.exitCode = 1;
  } finally {
    if (client) await client.close().catch(() => console.error('The diagnostic could not close the database client.'));
  }
}

await diagnose();
