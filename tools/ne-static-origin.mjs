/** Read-only loopback origin; TLS is terminated at the existing reverse proxy. */
import {createServer} from 'node:http';import {resolve} from 'node:path';import {readlink} from 'node:fs/promises';
import {audit} from './ne-static-cohort.mjs';import {staticHandler} from './ne-static-handler.mjs';
const [storeArg,portArg,alias]=process.argv.slice(2),p=Number(portArg);if(!storeArg||!Number.isInteger(p)||p<1||p>65535)throw Error('STORE PORT [FROZEN_PRE_CUTOVER_TREE]');
const store=resolve(storeArg),current=await readlink(resolve(store,'current'));if(!/^editions\/[a-f0-9]{64}$/.test(current))throw Error('No sealed active edition');
await audit(store,current.slice(9));createServer(staticHandler({store,legacyAliases:alias?resolve(alias):undefined})).listen(p,'127.0.0.1');
