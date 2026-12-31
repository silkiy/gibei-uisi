import assert from 'node:assert/strict';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

/** Retain only this container's configuration, volumes and network aliases. */
export function loopbackContainerInput(inspect,projectId) {
  assert.match(projectId,/^restore-[a-f0-9]{8}$/,'Generated restore project required');
  assert.ok(inspect.Name.startsWith('/supabase_')&&inspect.Name.endsWith(`_${projectId}`),'Only this disposable stack may be rebound');
  assert.equal(inspect.HostConfig.AutoRemove,false,'Unexpected auto-removing container');
  const bindings=Object.fromEntries(Object.entries(inspect.HostConfig.PortBindings??{}).map(([port,entries])=>
    [port,entries.map((entry)=>({...entry,HostIp:'127.0.0.1'}))]));
  const endpoints=Object.fromEntries(Object.entries(inspect.NetworkSettings.Networks).map(([name,value])=>{
    assert.equal(name,`gibei-${projectId}`,'Unexpected network for disposable restore');
    return [name,{Aliases:value.Aliases??[],
      ...(value.IPAddress?{IPAMConfig:{IPv4Address:value.IPAddress}}:{})}];
  }));
  return {...inspect.Config,HostConfig:{...inspect.HostConfig,PortBindings:bindings},
    NetworkingConfig:{EndpointsConfig:endpoints}};
}

/** CLI Docker runtime publishes on all interfaces; constrain it BEFORE real data. */
export async function bindRestoreStackToLoopback({projectId,env,directory}) {
  const context=spawnSync('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],{env,encoding:'utf8'});
  assert.equal(context.status,0,'Docker context unavailable');
  const endpoint=context.stdout.trim();
  assert.ok(endpoint.startsWith('npipe://')||endpoint.startsWith('unix://'),'Unsupported local Docker endpoint');
  const socketPath=endpoint.startsWith('npipe://')
    ? endpoint.replace(/^npipe:\/\//,'').replaceAll('/','\\')
    : endpoint.replace(/^unix:\/\//,'');
  async function request(method,path,body) {
    return new Promise((ok,bad)=>{
      const data=body?JSON.stringify(body):undefined;
      const req=http.request({socketPath,path,method,
        headers:data?{'content-type':'application/json','content-length':Buffer.byteLength(data)}:{}},(response)=>{
        let result='';
        response.on('data',(chunk)=>{result+=chunk;});
        response.on('end',()=>{
          if(response.statusCode<200||response.statusCode>=300) {
            writeFileSync(join(directory,'docker-loopback-error-private.log'),result,{mode:0o600});
            bad(new Error(`Local Docker operation failed (${response.statusCode}); private diagnostic retained`));return;
          }
          try{ok(result?JSON.parse(result):null);}catch{bad(new Error('Invalid local Docker response'));}
        });
      });
      req.setTimeout(30000,()=>req.destroy(new Error('Local Docker operation timed out')));
      req.on('error',()=>bad(new Error('Local Docker socket operation failed')));
      req.end(data);
    });
  }
  for(const service of ['db','kong']) {
    const name=`supabase_${service}_${projectId}`;
    const inspected=await request('GET',`/containers/${name}/json`);
    const input=loopbackContainerInput(inspected,projectId);
    await request('POST',`/containers/${name}/stop?t=20`);
    let kongFiles;
    if(service==='kong') {
      // CLI copies certificates/config into the writable container layer, not
      // a mounted volume. Keep their tar metadata; never print private keys.
      const copied=spawnSync('docker',['cp','-a',`${name}:/home/kong`,'-'],
        {env,timeout:15000,maxBuffer:16*1024*1024});
      assert.equal(copied.status,0,'Cannot preserve generated local Kong files');
      kongFiles=copied.stdout;
      writeFileSync(join(directory,'kong-state-private.tar'),kongFiles,{mode:0o600});
    }
    await request('DELETE',`/containers/${name}`); // No volume deletion; only newly generated containers.
    await request('POST',`/containers/create?name=${name}`,input);
    if(kongFiles) {
      const restored=spawnSync('docker',['cp','-a','-',`${name}:/home`],
        {env,input:kongFiles,timeout:15000,maxBuffer:1024*1024});
      assert.equal(restored.status,0,'Cannot restore generated local Kong files');
      unlinkSync(join(directory,'kong-state-private.tar'));
    }
    await request('POST',`/containers/${name}/start`);
    const bound=await request('GET',`/containers/${name}/json`);
    const published=Object.values(bound.NetworkSettings.Ports??{}).flat().filter(Boolean);
    assert.ok(published.length>0&&published.every((port)=>port.HostIp==='127.0.0.1'),
      'Private restore ports must be loopback-only');
    if(service==='db') {
      const deadline=Date.now()+60000;let ready=false;
      while(Date.now()<deadline) {
        ready=spawnSync('docker',['exec',name,'pg_isready','-U','postgres'],{env,encoding:'utf8',timeout:5000}).status===0;
        if(ready)break;
        await new Promise((ok)=>setTimeout(ok,250));
      }
      assert.ok(ready,'Loopback-bound disposable database did not become ready');
    }
  }
}
