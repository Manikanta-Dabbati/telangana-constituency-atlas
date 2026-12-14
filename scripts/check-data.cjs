const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
let total=0,labels=0;
for(const name of fs.readdirSync('dist/data').filter(n=>n.endsWith('.js'))){
 const context={};vm.createContext(context);
 vm.runInContext(fs.readFileSync(path.join('dist/data',name),'utf8'),context);
 const visit=o=>{if(!o||typeof o!=='object')return;for(const [k,v] of Object.entries(o)){if(typeof v==='string'&&/[\u0C00-\u0C7F]/.test(v))labels++;if(k==='features'&&Array.isArray(v)){total+=v.length;const ids=v.map(f=>f.id).filter(v=>v!==undefined);assert.equal(new Set(ids).size,ids.length,name+' duplicate feature ids')}visit(v)}};
 visit(context);
}
assert(total>100,'Expected substantial geometry');assert(labels>100,'Expected Telugu labels');
assert(fs.readFileSync('README.md','utf8').includes('hypothetical'));
console.log('Checked packaged data, feature IDs and Telugu labels',total,labels);
