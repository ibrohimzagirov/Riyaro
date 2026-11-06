import {existsSync} from 'node:fs';
if(existsSync('.env.local'))process.loadEnvFile('.env.local');
process.env.NURTECH_DEMO_DATASET='marketplace-v1';
async function main(){
 const {setupDatabase,pool}=await import('../src/lib/db');
 try{await setupDatabase();console.log('Full synthetic demo is ready. Existing edits and accounts are preserved.');}
 catch(error){console.error('Demo setup failed:',error instanceof Error?error.message:'Unknown error');process.exitCode=1;}
 finally{await pool.end();}
}
void main();
