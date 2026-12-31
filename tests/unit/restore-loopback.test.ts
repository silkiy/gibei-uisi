import assert from 'node:assert/strict';
import test from 'node:test';
import { loopbackContainerInput } from '../../scripts/lib/local-loopback.mjs';

const project='restore-1234abcd';
function fixture(){return{Name:`/supabase_db_${project}`,Config:{Image:'fixture',Env:['LOCAL_ONLY=fixture']},
  HostConfig:{AutoRemove:false,Binds:['owned:/data'],PortBindings:{'5432/tcp':[{HostIp:'0.0.0.0',HostPort:'55922'}]}},
  NetworkSettings:{Networks:{[`gibei-${project}`]:{Aliases:['db','0123456789ab'],IPAddress:'172.20.0.2'}}}};}
test('private restore rebind preserves config/volumes while publishing only on loopback',()=>{
  const original=fixture();const input=loopbackContainerInput(original,project);
  assert.equal(input.HostConfig.PortBindings['5432/tcp'][0].HostIp,'127.0.0.1');
  assert.deepEqual(input.HostConfig.Binds,['owned:/data']);
  assert.deepEqual(input.Env,['LOCAL_ONLY=fixture']);
  assert.deepEqual(input.NetworkingConfig.EndpointsConfig[`gibei-${project}`].Aliases,['db','0123456789ab']);
  assert.equal(input.NetworkingConfig.EndpointsConfig[`gibei-${project}`].IPAMConfig.IPv4Address,'172.20.0.2');
  assert.equal(original.HostConfig.PortBindings['5432/tcp'][0].HostIp,'0.0.0.0');
});
test('private restore refuses containers/networks outside its newly generated project',()=>{
  const other=fixture();other.Name='/supabase_db_existing';
  assert.throws(()=>loopbackContainerInput(other,project),/Only this disposable/);
  assert.throws(()=>loopbackContainerInput(fixture(),'existing'),/Generated restore/);
  const unexpected=fixture();
  Object.assign(unexpected.NetworkSettings,{Networks:{unrelated:{Aliases:['db']}}});
  assert.throws(()=>loopbackContainerInput(unexpected,project),/Unexpected network/);
});
